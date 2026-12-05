/* S-Curve Generator: the S-curve view.

   The page is the shared project workspace (../project-kit/workspace.js):
   the project card, the toolbar and the Table of the Gantt Chart Maker and
   the Project Schedule Network Diagram Maker, on the same project, in the same project
   schedule template. This file adds the S-curve to it (window.PS_PAGE, which
   the workspace reads when it starts) and the answer under it: how much,
   cumulatively, over time.

   The curve's own fields (Measure, Unit, Planned spread, Status date) are
   form fields, saved by id in the workspace's mini cache (Persist, namespace
   s-curve-generator, as before the redesign); the project is saved beside
   them in the cache's extra slot: { v: 2, project }.

   The Table is the curve's only input: it reads the project as
   SCImport.fromProject turns it into rows, each task's scheduled dates, its
   cost as its planned value (its days when nothing has a cost), its %
   complete of that as the value of the work done, and its Actual start and
   Actual finish. Each change goes: the engine (SCurve.compute) works the
   curve out, and the answer, the chart and the table are drawn from that.

   Older state still opens (migrate, in onRestore): figures once typed in by
   period (From Periods, { simple: { rows, items, grid } }) become tasks in
   the Table that draw the same curve (SCPresets.periodsToProject); Overall %
   from progress readings becomes Overall % from the Table; and state from
   before the redesign ({ v: 1, simple, detailed: { rows, readings } }) has
   its WBS rows as the project (SCPresets.rowsToProject).                  */
(function () {
  'use strict';
  var SC = window.SCurve, PS = window.PSched, IM = window.SCImport, QS = window.SCPresets;
  var $ = function (id) { return document.getElementById(id); };
  var MAX_ROWS = 1000, MAX_ITEMS = 30;
  // old: what saved state held beyond the project (periods typed in, v1's WBS rows), until onRestore has turned it into the project.
  var R = null, chart = null, app = null, v1 = null, old = null;
  var plan = { rows: [], planFrom: 'money' };

  function blankSD() { return { name: '', simple: { rows: [], items: [], grid: [] }, readings: [] }; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function cssVar(n) { return getComputedStyle(document.body).getPropertyValue(n).trim(); }
  function str(v, max) { return v == null ? '' : String(v).slice(0, max || 60); }

  /* ── Reading the periods kept from before (cache, file, link): never throws ── */
  function cleanSD(o) {
    var d = blankSD();
    if (!o || typeof o !== 'object') return d;
    d.name = str(o.name, 80);
    var s = o.simple && typeof o.simple === 'object' ? o.simple : {};
    d.simple.rows = (Array.isArray(s.rows) ? s.rows : []).slice(0, MAX_ROWS).map(function (r) { r = r || {}; return { p: str(r.p, 24), a: str(r.a, 24) }; });
    d.simple.items = (Array.isArray(s.items) ? s.items : []).slice(0, MAX_ITEMS).map(function (r) { r = r || {}; return { name: str(r.name, 60), w: str(r.w, 24) }; });
    var ni = d.simple.items.length;
    d.simple.grid = (Array.isArray(s.grid) ? s.grid : []).slice(0, MAX_ROWS).map(function (g) {
      g = g || {};
      var p = Array.isArray(g.p) ? g.p : [], a = Array.isArray(g.a) ? g.a : [], out = { p: [], a: [] };
      for (var j = 0; j < ni; j++) { out.p.push(str(p[j], 24)); out.a.push(str(a[j], 24)); }
      return out;
    });
    d.readings = (Array.isArray(o.readings) ? o.readings : []).slice(0, MAX_ROWS).map(function (r) { r = r || {}; return { date: str(r.date, 24), pct: str(r.pct, 24) }; });
    return d;
  }

  /* ── The curve's fields ── */
  function val(id) { var el = $(id); return el ? el.value : ''; }
  // Value, or Overall % (the engine's weighted: each task's % complete by its Weight).
  function vtype() { return val('vtype') === 'weighted' ? 'weighted' : 'nominal'; }
  // The periods are the toolbar's Scale.
  function scale() { var s = val('scaleSel'); return s === 'day' || s === 'month' ? s : 'week'; }
  function period() { return scale(); }
  function name() { return app ? app.project().name || '' : ''; }
  function state() {
    return { mode: 'detailed', vtype: vtype(), period: period(), statusDate: val('statusDate').trim(), spread: val('spread'),
      data: { v: 1, simple: blankSD().simple, detailed: { rows: plan.rows, readings: [] } } };
  }
  // The unit Planned and Actual are both measured in.
  var PREFIX = { '$': 1, '€': 1, '£': 1, '¥': 1, 'Rp': 1, '₹': 1, 'RM': 1 };
  function unit() {
    if (vtype() !== 'nominal') return { sym: '%', pre: false, pct: true };
    if (plan.planFrom === 'days') return { sym: 'task-days', pre: false, pct: false };
    var u = val('unit');
    if (u === 'other') { var o = val('unitOther').trim(); return { sym: o || 'units', pre: false, pct: false }; }
    return { sym: u || '$', pre: !!PREFIX[u], pct: false };
  }

  /* ── Numbers on the page ── */
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function th(text, unitText, cls, tip) {
    return '<th class="' + (cls || '') + '" scope="col">' + (tip ? '<span class="tip-wrap">' + text + ' <span class="tip-icon" data-tip="' + esc(tip) + '">?</span></span>' : text) +
      (unitText ? ' <span class="th-unit">' + esc(unitText) + '</span>' : '') + '</th>';
  }
  function nf(v, dp) { return Number(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }); }
  function dpOf(v) { var a = Math.abs(v); return a >= 100 || Math.abs(a - Math.round(a)) < 1e-9 ? 0 : 2; }
  function fmtV(v, u) {
    u = u || unit();
    if (v == null || !isFinite(v)) return '—';
    if (u.pct) return nf(v, 1) + '%';
    var neg = v < -1e-9 ? '−' : '', a = Math.abs(v);
    return u.pre ? neg + u.sym + nf(a, dpOf(a)) : neg + nf(a, dpOf(a)) + ' ' + u.sym;
  }
  // A variance, signed: +$12,000, −3.2 pts.
  function fmtVar(v, u) {
    u = u || unit();
    if (v == null || !isFinite(v)) return '—';
    var sign = v > 1e-9 ? '+' : v < -1e-9 ? '−' : '', a = Math.abs(v);
    if (u.pct) return sign + nf(a, 1) + ' pts';
    return sign + (u.pre ? u.sym + nf(a, dpOf(a)) : nf(a, dpOf(a)) + ' ' + u.sym);
  }
  function compact(v, u) {
    u = u || unit();
    if (u.pct) return nf(v, 0) + '%';
    var a = Math.abs(v), s = a >= 1e9 ? nf(a / 1e9, a >= 1e10 ? 0 : 1) + 'b' : a >= 1e6 ? nf(a / 1e6, a >= 1e7 ? 0 : 1) + 'm' : a >= 1e4 ? nf(a / 1e3, 0) + 'k' : nf(a, a >= 100 ? 0 : 1);
    s = s.replace(/\.0(?=[kmb]?$)/, '');
    return (v < 0 ? '−' : '') + (u.pre ? u.sym + s : s + (u.sym.length <= 3 ? ' ' + u.sym : ''));
  }
  function periodWord(n) {
    var k = R ? R.period : period();
    var w = k === 'day' ? 'day' : k === 'week' ? 'week' : k === 'month' ? 'month' : 'period';
    return w + (Math.abs(n - 1) < 1e-9 ? '' : 's');
  }


  function asOfText(cap) {
    if (!R || R.lastAct < 0) return '';
    var t;
    if (R.asOf != null) t = 'at the status date, ' + PS.fmt(R.asOf);
    else {
      var row = R.rows[R.lastAct];
      t = 'at the end of ' + (R.period === 'day' ? row.label : R.period === 'week' ? row.label.replace(/,.*$/, '') + ' (' + PS.fmt(row.end) + ')' : row.label);
    }
    return cap ? t.charAt(0).toUpperCase() + t.slice(1) : t;
  }
  // Time variance in the period's own words.
  function timeText(abs) {
    if (!R) return '';
    var v, extra = '';
    if (R.timeVarDays != null) {
      var dd = R.timeVarDays, k = R.period, ad = Math.round(Math.abs(dd));
      // Under a period, in days: "1 day", not "0.1 weeks".
      if (k === 'day' || (k === 'week' && ad < 7) || (k === 'month' && ad < 28)) {
        if (abs) return ad + ' day' + (ad === 1 ? '' : 's');
        return (dd > 0.5 ? '+' : dd < -0.5 ? '−' : '') + ad + ' day' + (ad === 1 ? '' : 's');
      }
      v = k === 'week' ? dd / 7 : dd / 30.4375;
      extra = ' (' + ad + ' days)';
    } else if (R.timeVarPeriods != null) v = R.timeVarPeriods;
    else return '';
    var a = Math.abs(v), dp = a >= 10 ? 0 : 1;
    if (abs) return nf(a, dp) + ' ' + periodWord(+nf(a, dp)) + extra;
    return (v > 0.05 ? '+' : v < -0.05 ? '−' : '') + nf(a, dp) + ' ' + periodWord(+nf(a, dp));
  }
  function renderVerdict() {
    var u = unit();
    if (!R.rows.length) {
      SharedVerdict.set('verdict', { tone: '', title: 'Add a task with a Start and a Finish to draw the S-curve.',
        body: 'Pick a Quick Start, or type the tasks into the Table.' });
      return;
    }
    if (R.total <= 0) {
      SharedVerdict.set('verdict', { tone: '', title: 'The plan has nothing in it yet.', body: 'Give the tasks in the Table their dates to draw the planned S-curve.' });
      return;
    }
    if (R.lastAct < 0) {
      var fin = R.planFinishIdx != null ? R.rows[R.planFinishIdx] : R.rows[R.rows.length - 1];
      SharedVerdict.set('verdict', { tone: '', title: 'The plan reaches <span class="v-num">' + fmtV(R.total, u) + '</span> by ' + esc(fin.label) + '.',
        body: 'Enter % complete and an Actual start on the tasks in the Table, and a status date, to compare progress with the plan.' });
      return;
    }
    var v = R.varToDate, tol = u.pct ? 0.05 : Math.max(1e-9, Math.abs(R.planToDate) * 0.0005);
    var how = Math.abs(v) <= tol ? 'on plan' : (v < 0 ? 'behind' : 'ahead');
    var size = u.pct ? nf(Math.abs(v), 1) + ' percentage points' : fmtV(Math.abs(v), u) + (R.planToDate > 0 ? ' (' + nf(Math.abs(v) / R.planToDate * 100, 1) + '%)' : '');
    var title = asOfText(true) + ', actual ' + (u.pct ? 'progress ' : '') + 'is <span class="v-num">' + fmtV(R.actToDate, u) + '</span> against <span class="v-num">' + fmtV(R.planToDate, u) + '</span> planned' +
      (how === 'on plan' ? ', on plan.' : ': <span class="v-num">' + size + '</span> ' + how + '.');
    var body = [];
    var tt = timeText(true), tv = R.timeVarDays != null ? R.timeVarDays : R.timeVarPeriods;
    if (tt && how !== 'on plan' && Math.abs(tv) > 0.05) body.push('In time, that is about ' + tt + ' ' + (tv < 0 ? 'behind plan: the plan expected this much progress ' + tt.replace(/ \(.*\)$/, '') + ' earlier.' : 'ahead of plan: the plan expected this much progress ' + tt.replace(/ \(.*\)$/, '') + ' later.'));
    if (!u.pct) body.push('Work done is ' + nf(R.actToDate / R.total * 100, 1) + '% of the planned total of ' + fmtV(R.total, u) + '.');
    else if (Math.abs(R.total - 100) > 0.05) body.push('The plan adds up to ' + fmtV(R.total, u) + ', not 100%: check the planned values.');
    SharedVerdict.set('verdict', { tone: how === 'behind' ? 'warn' : 'good', title: title, body: body.join(' ') });
  }
  function setKpi(id, value, sub, cls) {
    $(id).textContent = value;
    $(id + 'Sub').innerHTML = sub || '';
    var card = $(id).closest('.metric');
    card.classList.remove('is-bad', 'is-good');
    if (cls) card.classList.add(cls);
  }
  function renderKpis() {
    var u = unit(), has = R.rows.length && R.lastAct >= 0;
    setKpi('mPlan', has ? fmtV(R.planToDate, u) : '–', has ? esc(asOfText(true)) : '');
    setKpi('mAct', has ? fmtV(R.actToDate, u) : '–', has && R.total > 0 ? nf(R.actToDate / R.total * 100, 1) + '% of the planned total' : '');
    setKpi('mVar', has ? fmtVar(R.varToDate, u) : '–', has ? (u.pct ? 'percentage points, ' + (R.varToDate < -0.05 ? 'behind plan' : R.varToDate > 0.05 ? 'ahead of plan' : 'on plan') : (R.planToDate > 0 ? fmtVar(R.varToDate / R.planToDate * 100, { pct: true }).replace(' pts', '%') + ' of planned to date' : '')) : '',
      has && R.varToDate < -1e-9 ? 'is-bad' : '');
    var tv = R.timeVarDays != null ? R.timeVarDays : R.timeVarPeriods;
    setKpi('mTime', has && tv != null ? timeText(false) : '–', has && tv != null ? (Math.abs(tv) < 0.05 ? 'on plan' : tv < 0 ? 'behind plan' : 'ahead of plan') +
      (R.timeVarDays != null && /weeks|months/.test(timeText(false)) ? ', ' + Math.round(Math.abs(R.timeVarDays)) + ' days' : '') : '', has && tv < -0.05 ? 'is-bad' : '');
    var fin = R.planFinishIdx != null ? R.rows[R.planFinishIdx] : null;
    if (u.pct) {
      $('mTotalLabel').textContent = 'Planned finish';
      setKpi('mTotal', fin ? fin.short : '–', fin ? esc(fin.label) : '');
    } else {
      $('mTotalLabel').textContent = 'Planned total';
      setKpi('mTotal', R.total > 0 ? fmtV(R.total, u) : '–', fin ? 'reached in ' + esc(fin.label.replace(/,.*$/, '')) : '');
    }
  }
  function renderChecks() {
    var list = R.problems.filter(function (p) { return p.level !== 'info' || R.rows.length; });
    var shown = list.slice(0, 12);
    $('scChecks').hidden = !shown.length;
    $('scCheckList').innerHTML = shown.map(function (p) { return '<li class="ck-' + p.level + '">' + esc(p.msg) + '</li>'; }).join('') +
      (list.length > shown.length ? '<li class="ck-info">And ' + (list.length - shown.length) + ' more.</li>' : '');
  }
  var COLS = ['Period', 'Planned', 'Actual', 'Cumulative planned', 'Cumulative actual', 'Variance'];
  function renderTable() {
    var u = unit(), uu = u.pct ? '%' : u.sym, vu = u.pct ? '% points' : u.sym;
    $('resultHead').innerHTML = '<tr>' + th('Period', '', 'r-per') + th('Planned', uu, 'r-num') + th('Actual', uu, 'r-num') + th('Cumulative planned', uu, 'r-num') +
      th('Cumulative actual', uu, 'r-num') + th('Variance', vu, 'r-num', 'Cumulative actual minus cumulative planned, at the end of each period.') + '</tr>';
    $('resultBody').innerHTML = R.rows.length ? R.rows.map(function (r) {
      var st = r.i === R.lastAct ? ' class="is-status"' : '';
      var vcls = r.variance != null && r.variance < -1e-9 ? ' neg' : '';
      return '<tr' + st + '><td class="r-per">' + esc(r.label) + '</td><td class="r-num">' + fmtV(r.plan, u) + '</td><td class="r-num">' + fmtV(r.act, u) + '</td>' +
        '<td class="r-num">' + fmtV(r.cumPlan, u) + '</td><td class="r-num">' + fmtV(r.cumAct, u) + '</td><td class="r-num' + vcls + '">' + fmtVar(r.variance, u) + '</td></tr>';
    }).join('') : '<tr><td class="r-empty" colspan="6">The table fills in once the plan has a period.</td></tr>';
  }
  function renderAssumptions() {
    var el = $('assumptions'), u = unit(), vt = vtype(), items = [];
    if (!R.rows.length) { el.innerHTML = '<li>Enter a plan to see what the curve rests on.</li>'; return; }
    items.push(plan.planFrom === 'days'
      ? '<strong>Nothing in the project has a cost, so each task is weighted by its days</strong> (task-days). A Money amount on a task, or a Unit price on Man and Machine, plans it by cost instead.'
      : '<strong>A task\'s planned value is its cost</strong>, as the Table weighs it: its Money amounts, plus each Man or Machine amount a day times its days times the Unit price.');
    items.push('<strong>A task\'s actual is its % complete of its planned value</strong>: the value of the work done, spread from its Actual start (else its planned start) to its Actual finish, or to the status date while it runs. A task with an Actual finish and no % complete counts as done.');
    if (vt === 'nominal') items.push('<strong>Planned and actual are both amounts in ' + esc(u.sym) + '</strong>, so the two lines measure the same thing. Plot work done against work planned, or spend against budget, not one against the other.');
    else items.push('<strong>Overall % is each task\'s % complete times its Weight</strong>, the ' + nf(R.rawTotal || 0, dpOf(R.rawTotal || 0)) + ' of weights scaled to 100%.');
    var spreadWord = { even: 'evenly', front: 'front-loaded', back: 'back-loaded', bell: 'as a bell (S) curve' }[R.profile] || 'evenly';
    items.push('<strong>Planned work is spread ' + spreadWord + ' over each task\'s calendar days</strong>, Start to Finish inclusive, weekends included.');
    items.push('<strong>Actual work is spread evenly</strong> from each task\'s actual start, or its planned start when none is given, to its actual finish, or the status date while it runs.');
    if (R.asOf != null && R.lastAct >= 0) {
      items.push('<strong>Progress is counted to the end of ' + PS.fmt(R.asOf) + '.</strong>');
      var row = R.rows[R.lastAct];
      if (row && row.end != null && row.end !== R.asOf) items.push('<strong>The table counts to the end of each period</strong>, so its ' + esc(row.label.replace(/,.*$/, '')) + ' row runs past the status date. The cards and the answer count to the status date itself.');
    }
    if (R.lastAct >= 0) items.push('<strong>Schedule variance in time is the earned schedule</strong>: the point at which the plan reached the actual to date, less the time gone, in ' + periodWord(2) + '.');
    el.innerHTML = items.map(function (t) { return '<li>' + t + '</li>'; }).join('');
  }


  /* ══ The chart ════════════════════════════════════════════════════════ */
  function chartTitle() { var n = name().trim(); return n ? 'S-curve: ' + n : 'S-curve: planned vs actual'; }
  function drawChart() {
    $('chartTitle').textContent = chartTitle();
    if (typeof Chart === 'undefined') { $('hoverBox').textContent = 'The chart library could not be loaded, so the chart is unavailable. The table below is still correct.'; return; }
    var u = unit(), rows = R.rows, labels = rows.map(function (r) { return r.short; });
    var grid = cssVar('--chart-grid'), muted = cssVar('--chart-text'), text = cssVar('--text');
    var cPlan = cssVar('--line-a'), cAct = cssVar('--gold');
    var bars = $('showBars').checked;
    var ds = [
      { label: 'Planned, cumulative', data: rows.map(function (r) { return r.cumPlan; }), borderColor: cPlan, backgroundColor: cPlan, borderWidth: 2.6, pointRadius: rows.length > 60 ? 0 : 2.5,
        pointHoverRadius: 5, tension: 0.25, yAxisID: 'y', order: 1 },
      { label: 'Actual, cumulative', data: rows.map(function (r) { return r.cumAct; }), borderColor: cAct, backgroundColor: cAct, borderWidth: 2.6, pointRadius: rows.length > 60 ? 0 : 3,
        pointHoverRadius: 5, tension: 0.25, yAxisID: 'y', order: 0, spanGaps: false }
    ];
    /* Each period is one bar: Planned is its outline, hollow, and Actual
       fills it from the bottom, so a bar half filled is half done. Both sit
       on the same slot (grouped: false); the fill is drawn first, the
       outline over it, so an actual above plan shows above the outline. */
    if (bars) {
      var w = rows.length > 40 ? 0.86 : 0.7;
      ds.push({ type: 'bar', label: 'Planned, per period', data: rows.map(function (r) { return r.plan; }), backgroundColor: 'transparent', borderColor: cPlan, borderWidth: rows.length > 80 ? 1 : 1.5,
        borderSkipped: false, yAxisID: 'y2', order: 2, grouped: false, barPercentage: w, categoryPercentage: 1, legendSpec: { type: 'bar', color: cPlan, outline: true, width: 1.5 } });
      ds.push({ type: 'bar', label: 'Actual, per period', data: rows.map(function (r) { return r.act; }), backgroundColor: cAct + '8C', borderColor: cAct, borderWidth: 0,
        yAxisID: 'y2', order: 3, grouped: false, barPercentage: w, categoryPercentage: 1 });
    }
    var yTitle = u.pct ? 'Cumulative progress (%)' : 'Cumulative value (' + u.sym + ')';
    var xTitle = { day: 'Day', week: 'Week', month: 'Month', number: 'Period' }[R.period] || 'Period';
    var full = rows.map(function (r) { return r.label; });
    var options = {
      responsive: true, maintainAspectRatio: false, animation: { duration: 250 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: SharedChartTip.options({
          backgroundColor: cssVar('--panel'), titleColor: text, bodyColor: muted, borderColor: grid, borderWidth: 1, padding: 10,
          filter: function (it) { return it.parsed.y != null && !isNaN(it.parsed.y); },
          callbacks: {
            title: function (items) { return items.length ? full[items[0].dataIndex] : ''; },
            label: function (ctx) { return '  ' + ctx.dataset.label + ': ' + fmtV(ctx.parsed.y, u); },
            afterBody: function (items) {
              if (!items.length) return;
              var r = rows[items[0].dataIndex];
              var line = r.label + '  |  Planned ' + fmtV(r.cumPlan, u) + '  |  Actual ' + fmtV(r.cumAct, u) + (r.variance != null ? '  |  Variance ' + fmtVar(r.variance, u) : '');
              $('hoverBox').textContent = line;
              return r.variance != null ? ['  Variance: ' + fmtVar(r.variance, u)] : [];
            }
          }
        }),
        zoom: SharedZoom.options(rows.length > 1 ? { min: 0, max: rows.length - 1, points: rows.length } : {}),
        sharedYFit: { auto: { axes: bars ? ['y', 'y2'] : ['y'], includeZero: true } }
      },
      scales: {
        x: { title: { display: true, text: xTitle, color: muted, font: { size: 11 } }, ticks: { color: muted, font: { size: 11 }, maxRotation: 0, autoSkip: true, maxTicksLimit: 14 }, grid: { color: grid } },
        y: { position: 'left', min: 0, title: { display: true, text: yTitle, color: muted, font: { size: 11 } }, ticks: { color: muted, font: { size: 11 }, callback: function (v) { return compact(v, u); } }, grid: { color: grid } }
      }
    };
    if (bars) options.scales.y2 = { position: 'right', min: 0, title: { display: true, text: u.pct ? 'Per period (%)' : 'Per period (' + u.sym + ')', color: muted, font: { size: 11 } },
      ticks: { color: muted, font: { size: 11 }, callback: function (v) { return compact(v, u); } }, grid: { drawOnChartArea: false } };
    if (chart) chart.destroy();
    chart = new Chart($('chartCanvas'), { type: 'line', data: { labels: labels, datasets: ds }, options: options, plugins: [SharedZoom.plugin] });
    renderLegend(ds);
  }
  function renderLegend(ds) {
    var el = $('chartLegend');
    el.innerHTML = '';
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
      el.appendChild(item);
    });
  }

  /* ── Exports: the chart with its title, key and credit, at the desktop size ── */
  function fileBase() {
    var n = name().trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
    return 's-curve' + (n ? '-' + n : '');
  }
  function subLine() {
    if (!R || R.lastAct < 0) return R && R.total > 0 ? 'Planned total ' + fmtV(R.total) : '';
    return asOfText(true) + ': actual ' + fmtV(R.actToDate) + ', planned ' + fmtV(R.planToDate) + ', variance ' + fmtVar(R.varToDate);
  }
  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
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
    ctx.fillStyle = cssVar('--text'); ctx.font = '700 26px "DM Sans", sans-serif';
    ctx.fillText(chartTitle(), pad, pad + 22);
    ctx.fillStyle = cssVar('--muted'); ctx.font = '400 15px "DM Sans", sans-serif';
    ctx.fillText(subLine(), pad, pad + 48);
    ctx.drawImage(src, pad, headH, plotW, plotH);
    if (items.length) {
      ctx.font = '500 15px "DM Sans", sans-serif'; ctx.textBaseline = 'middle';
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
    ctx.fillStyle = cssVar('--muted'); ctx.font = '400 13px "DM Sans", sans-serif';
    ctx.fillText('Made using tool.adjiebrotots.com/s-curve-generator', pad, outH - 14);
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
      t.setAttribute('x', x); t.setAttribute('y', y); t.setAttribute('font-family', '"DM Sans", sans-serif');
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
      mc.font = '500 11px "DM Sans", sans-serif';
      var widths = items.map(function (it) { return markW + gap + mc.measureText(it.label).width; });
      var totalW = widths.reduce(function (a, b) { return a + b; }, 0) + itemGap * (items.length - 1);
      var x = Math.max(pad, (W - totalW) / 2), cy = headH + plotH + legendH / 2;
      items.forEach(function (it, i) {
        svg.appendChild(SharedLegend.svgNode(it.swatch || { color: it.color }, x, cy, 1));
        x += markW + gap; text(it.label, x, cy, 11, 500, cssVar('--text'), 'middle');
        x += widths[i] - markW - gap + itemGap;
      });
    }
    text('Made using tool.adjiebrotots.com/s-curve-generator', pad, H - 10, 10, 400, cssVar('--muted'));
    var xml = '<?xml version="1.0" encoding="utf-8"?>\n' + new XMLSerializer().serializeToString(svg);
    downloadBlob(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }), fileBase() + '.svg');
  }
  function exportPng() { chartPng().toBlob(function (b) { downloadBlob(b, fileBase() + '.png'); }); }
  function exportCsv() {
    if (!R) return;
    var u = unit(), uu = u.pct ? '%' : u.sym, q = function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; };
    var num = function (v) { return v == null ? '' : String(Math.round(v * 1e6) / 1e6); };
    var lines = [q('S-Curve Generator, tool.adjiebrotots.com/s-curve-generator') + (name().trim() ? ',' + q(name().trim()) : ''), ''];
    lines.push(['Period', 'Planned (' + uu + ')', 'Actual (' + uu + ')', 'Cumulative planned (' + uu + ')', 'Cumulative actual (' + uu + ')', 'Variance (' + (u.pct ? 'percentage points' : uu) + ')'].map(q).join(','));
    R.rows.forEach(function (r) { lines.push([q(r.label), num(r.plan), num(r.act), num(r.cumPlan), num(r.cumAct), num(r.variance)].join(',')); });
    downloadBlob(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' }), fileBase() + '.csv');
  }


  /* ══ The fields: what shows for each source and measure ════════════════ */
  var VTYPE_TIP = {
    nominal: '<strong>Value:</strong> an amount in one unit for Planned and Actual alike: each task\'s cost, and the value of the work done its % complete of that cost.',
    weighted: '<strong>Overall %:</strong> the project\'s percent complete: each task\'s % complete times its Weight in the Table (its cost, or its days when nothing has a cost).'
  };
  var SPREAD_TIP = {
    even: '<strong>Even:</strong> every day of a task gets the same share of its planned value.',
    front: '<strong>Front-loaded:</strong> most of a task\'s value early in its dates, falling to nothing at its finish.',
    back: '<strong>Back-loaded:</strong> little at a task\'s start, most of its value near its finish.',
    bell: '<strong>Bell (S):</strong> slow, then fast, then slow, so each task is an S of its own (3x² − 2x³ of the time gone).'
  };
  function syncUI() {
    $('unitField').hidden = vtype() !== 'nominal' || plan.planFrom === 'days';
    $('unitOther').hidden = val('unit') !== 'other';
    $('vtypeTip').setAttribute('data-tip', VTYPE_TIP[vtype()]);
    $('spreadTip').setAttribute('data-tip', SPREAD_TIP[val('spread')] || SPREAD_TIP.even);
  }
  // A field changed: the curve again, and save.
  function changed() {
    syncUI();
    save();
    recompute();
  }
  function save() { if (app) app.save(); }

  /* ══ The answer ═══════════════════════════════════════════════════════ */
  function compute() {
    R = SC.compute(state());
    renderVerdict();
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

  /* ══ Quick Starts ═════════════════════════════════════════════════════ */
  function clearActive() { document.querySelectorAll('.quick-start-btn.active').forEach(function (b) { b.classList.remove('active'); }); }
  function applyFields(f) {
    Object.keys(f).forEach(function (k) {
      var el = $(k);
      if (!el) return;
      if (el.type === 'checkbox') el.checked = !!f[k]; else el.value = f[k];
      if (el.tagName === 'SELECT') el.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
  function loadPreset(key) {
    var b = QS.build(key);
    if (!b || !app) return;
    var busy = app;
    app = null;                    // one recompute at the end, not one a field
    applyFields(b.fields);
    app = busy;
    if (b.project) app.load(b.project);
    clearActive();
    var btn = document.querySelector('.quick-start-btn[data-sc="' + key + '"]');
    if (btn) btn.classList.add('active');
    syncUI();
    app.setView('scurve');
    recompute();
    save();
  }

  /* ══ Wiring ═══════════════════════════════════════════════════════════ */
  function wire() {
    // Overall reads "Overall %" on its button; the option's own text stays Overall, so a link's vtype=overall still finds it.
    SharedSeg.fromSelect($('vtype'), { labelOf: function (o) { return o.value === 'weighted' ? 'Overall %' : o.textContent; }, ariaLabel: 'Measure', className: 'sc-seg' });
    ['vtype', 'unit', 'spread'].forEach(function (id) { $(id).addEventListener('change', function () { if (!app) return; clearActive(); changed(); }); });
    ['unitOther', 'statusDate'].forEach(function (id) {
      $(id).addEventListener('input', function () { if (!app) return; clearActive(); recompute(); });
    });
    $('showBars').addEventListener('change', function () { if (app) drawChart(); });
    document.querySelectorAll('.quick-start-btn[data-sc]').forEach(function (b) { b.addEventListener('click', function () { loadPreset(b.getAttribute('data-sc')); }); });
    $('svgBtn').addEventListener('click', chartSvg);
    $('pngBtn').addEventListener('click', exportPng);
    $('copyBtn').addEventListener('click', function () { var b = this; SharedShare.copyImage(function () { return chartPng(); }, b); });
    $('resetZoomBtn').addEventListener('click', function () { if (chart) chart.resetZoom(); });
    $('csvBtn').addEventListener('click', exportCsv);
    $('chartCanvas').addEventListener('mouseleave', function () { $('hoverBox').textContent = 'Hover the chart to read each period.'; });
    new MutationObserver(function () { if (R && app && app.view() === 'scurve') drawChart(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  /* ══ Older state: the periods typed in, and Overall % from readings ════
     Set a field as a reader would, so its buttons and the toolbar follow. */
  function setField(id, v, later) {
    var el = $(id);
    if (!el || v == null) return;
    el.value = v;
    var fire = function () { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    if (later) setTimeout(fire, 0); else fire();
  }
  /* The fields saved state named (f: its __fields) and the legacy keys an AI
     link named (old.legacy): Overall % from readings is Overall % from the
     Table now, and figures typed in by period become tasks in the Table. */
  function migrate(f, api) {
    var lg = (old && old.legacy) || {};
    var raw = function (k) { return lg[k] != null ? String(lg[k]) : f['v:' + k] != null ? String(f['v:' + k]) : ''; };
    var vt = raw('vtype');
    if (vt === 'overall') setField('vtype', 'weighted');
    var sd = old && old.simple;
    if (!sd || raw('mode') !== 'simple' || !(sd.rows.length || (sd.items.length && sd.grid.length))) return;
    var cv = QS.periodsToProject(old.name || api.project().name || '', sd,
      { period: raw('period') || 'week', firstPeriod: raw('firstPeriod'), entry: raw('entry'), measure: !vt || vt === 'nominal' ? 'nominal' : '%' });
    api.load(cv.project, { quiet: true });
    setField('vtype', cv.vtype);
    setField('statusDate', cv.statusDate);
    // Announced once the workspace has taken the project in, so its Scale switch follows.
    if ($('scaleSel').value !== cv.scale) { $('scaleSel').value = cv.scale; setField('scaleSel', cv.scale, true); }
  }

  /* ══ An AI assistant's link (#load, shared.js SharedAgent) ═════════════
     The project comes in the workspace's own keys (tasks, resources, json),
     written into this page's saved extra, whose project sits inside it
     (agentBox). The curve's fields are form fields. A link written while
     figures could be typed in by period still opens: its periods, items and
     readings, and its mode, period, firstPeriod and entry, are read into the
     extra, and onRestore turns the periods into tasks (migrate). */
  function agentText(raw) {
    var t = String(raw == null ? '' : raw).replace(/\+/g, ' ');
    try { t = decodeURIComponent(t); } catch (e) { t = t.replace(/(?:%[0-9A-Fa-f]{2})+/g, function (m) { try { return decodeURIComponent(m); } catch (e2) { return m; } }); }
    return t.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  }
  function agentParts(raw) { var t = agentText(raw); return t ? t.split(';').map(function (x) { return x.trim(); }) : []; }
  function agentCell(v, what, api) {
    v = String(v == null ? '' : v).trim().replace(/%$/, '');
    if (v === '') return '';
    var n = SC.num(v);
    if (n == null || isNaN(n)) { api.error(what + ' "' + v.slice(0, 30) + '" is not a number, so it is left blank'); return ''; }
    return String(n);
  }
  function agentSD(extra) {
    if (!extra.simple || typeof extra.simple !== 'object') extra.simple = { rows: [], items: [], grid: [] };
    ['rows', 'items', 'grid'].forEach(function (k) { if (!Array.isArray(extra.simple[k])) extra.simple[k] = []; });
    if (!extra.legacy || typeof extra.legacy !== 'object') extra.legacy = {};
    extra.v = 2;
    return extra.simple;
  }
  var AS_TASKS = ', as tasks in the Table';
  // periods=<planned>:<actual>;... (work items: each side one figure per item, separated by ,).
  function agentPeriods(raw, extra, api) {
    var list = agentParts(raw), sd = agentSD(extra);
    if (list.length > MAX_ROWS) { api.error('periods: only the first ' + MAX_ROWS + ' were used'); list = list.slice(0, MAX_ROWS); }
    extra.legacy.mode = 'simple';
    if (list.some(function (row) { return row.indexOf(',') >= 0; })) {
      // Each period's figures are kept as given; the work items (items=, before or after) say how many count.
      sd.grid = list.map(function (row) {
        var two = row.split(':'), p = (two[0] || '').split(','), a = (two[1] || '').split(',');
        return { p: p.slice(0, MAX_ITEMS).map(function (v) { return agentCell(v, 'periods', api); }), a: a.slice(0, MAX_ITEMS).map(function (v) { return agentCell(v, 'periods', api); }) };
      });
      return { value: plural(sd.grid.length, 'period') + ', each a figure per work item' + AS_TASKS };
    }
    sd.rows = list.map(function (row) { var two = row.split(':'); return { p: agentCell(two[0], 'periods', api), a: agentCell(two[1], 'periods', api) }; });
    // A single work item's figures, given without commas, are its own grid.
    sd.grid = sd.rows.map(function (r) { return { p: [r.p], a: [r.a] }; });
    var rep = sd.rows.filter(function (r) { return r.a !== ''; }).length;
    return { value: plural(sd.rows.length, 'period') + ', ' + rep + ' with an actual' + AS_TASKS };
  }
  // items=<name>:<weight>;... the work items, each period's figures then follow them in order.
  function agentItems(raw, extra, api) {
    var list = agentParts(raw), sd = agentSD(extra);
    if (list.length > MAX_ITEMS) { api.error('items: only the first ' + MAX_ITEMS + ' were used'); list = list.slice(0, MAX_ITEMS); }
    extra.legacy.mode = 'simple';
    sd.items = list.map(function (row) { var i = row.lastIndexOf(':'); return i < 0 ? { name: row.slice(0, 60), w: '' } : { name: row.slice(0, i).trim().slice(0, 60), w: agentCell(row.slice(i + 1), 'items', api) }; });
    return { value: (sd.items.map(function (it) { return it.name + (it.w ? ' ' + it.w : ''); }).join(', ') || '(none)') + ', each a phase in the Table' };
  }
  // readings=<YYYY-MM-DD>:<overall %>;... Overall % comes from the Table now: read, and left aside.
  function agentReadings(raw, extra) {
    var n = agentParts(raw).length;
    agentSD(extra);
    return { value: plural(n, 'reading') + ' set aside: Overall % comes from % complete in the Table' };
  }
  // mode, period, firstPeriod and entry: once fields, now how the periods above are read.
  function agentLegacy(key) {
    return function (raw, extra) {
      agentSD(extra);
      var v = agentText(raw).slice(0, 24);
      extra.legacy[key] = v;
      return { value: v + ' (how the periods become tasks)' };
    };
  }
  function agentPreset(key) {
    var k = String(key || ''), low = k.toLowerCase(), hit = null;
    document.querySelectorAll('.quick-start-btn[data-sc]').forEach(function (b) { if (!hit && b.getAttribute('data-sc').toLowerCase() === low) hit = b; });
    if (!hit) return false;
    loadPreset(hit.getAttribute('data-sc'));
    return (hit.textContent || '').replace(/\s+/g, ' ').trim() || k;
  }

  /* ══ The page, for the shared workspace ═══════════════════════════════ */
  var FIRST = QS.build('fitout');
  window.PS_PAGE = {
    tool: 's-curve-generator', ns: 's-curve-generator', summary: false,
    // A first visit opens on the fit-out, as its fields below are set.
    firstProject: function () { return FIRST.project; },
    views: { scurve: { draw: function (P, S, api) { app = api; if (R) drawChart(); } } },
    // The project changed (or was opened): its rows again, then the answer.
    onRefresh: function (P, S, api) {
      app = api;
      var out = IM.fromProject(P);
      plan = { rows: out.rows, planFrom: out.planFrom };
      syncUI();
      compute();
    },
    extraSave: function (P) { return { v: 2, project: P }; },
    extraRestore: function (o) {
      v1 = null; old = null;
      if (!o || typeof o !== 'object') return null;
      if (o.v === 2 || o.project) {
        old = cleanSD(o);
        old.legacy = o.legacy && typeof o.legacy === 'object' ? o.legacy : {};
        return o.project && Array.isArray(o.project.rows) ? o.project : null;
      }
      if (o.simple || o.detailed) {
        // Saved before the redesign: its WBS rows are the project now.
        var d = o.detailed && typeof o.detailed === 'object' ? o.detailed : {};
        old = cleanSD({ simple: o.simple });
        old.legacy = {};
        v1 = { rows: Array.isArray(d.rows) ? d.rows : [] };
        return v1.rows.length ? QS.rowsToProject('', v1.rows, vtype()) : null;
      }
      return Array.isArray(o.rows) ? o : null;
    },
    onRestore: function (saved, api) {
      var f = saved.__fields || saved || {};
      app = null;                  // the fields set here, then one answer
      if (v1) {
        var nm = String(f['v:projName'] || '').slice(0, 80);
        if (old) old.name = old.name || nm;
        if (v1.rows.length) api.project().name = nm;
        var per = f['v:period'];
        if (f['v:mode'] === 'detailed' && /^(day|week|month)$/.test(per) && $('scaleSel').value !== per) { $('scaleSel').value = per; setField('scaleSel', per, true); }
        v1 = null;
      }
      try { migrate(f, api); } catch (e) { if (window.console) console.error(e); }
      old = null;
      app = api;
      clearActive();
      syncUI();
    },
    agentBox: function (extra) {
      if (!extra.project || typeof extra.project !== 'object' || Array.isArray(extra.project)) { extra.v = 2; extra.project = {}; }
      return extra.project;
    },
    agentName: function (extra, nm) { extra.name = nm; },
    agentCompact: { periods: agentPeriods, items: agentItems, readings: agentReadings,
      mode: agentLegacy('mode'), period: agentLegacy('period'), firstPeriod: agentLegacy('firstPeriod'), entry: agentLegacy('entry') },
    agentPreset: agentPreset,
    agentDescribe: function (key) {
      var d = { periods: 'Periods', items: 'Work items', readings: 'Overall progress readings', mode: 'From', period: 'Period', firstPeriod: 'First period starts', entry: 'Values entered as' }[key];
      return d ? { label: d, el: $('sheetBody') } : null;
    },
    onReady: function (api) {
      app = api;
      if (window.SharedScenario) SharedScenario.mount('.quick-start-row', { tool: 's-curve-generator', persist: api.persist() });
      syncUI();
      recompute();
    }
  };
  wire();
  applyFields(FIRST.fields);
  var b0 = document.querySelector('.quick-start-btn[data-sc="fitout"]');
  if (b0) b0.classList.add('active');

  // For the audit and the tour.
  window.SCApp = {
    data: function () { var d = blankSD(); d.name = name(); return d; }, result: function () { return R; }, state: state, preset: loadPreset, chartPng: chartPng
  };
})();
