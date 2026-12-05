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

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function cssVar(n) { return getComputedStyle(document.body).getPropertyValue(n).trim(); }

  /* ── The curve's fields ── */
  function val(id) { var el = $(id); return el ? el.value : ''; }
  // Cost, or % complete. The handles (vtype: nominal, weighted) are the field's from before.
  function measureAsked() { return val('vtype') === 'weighted' ? 'pct' : 'cost'; }
  function scale() { var s = val('scaleSel'); return s === 'day' || s === 'month' ? s : 'week'; }
  function name() { return app ? app.project().name || '' : ''; }
  var PREFIX = { '$': 1, '€': 1, '£': 1, '¥': 1, 'Rp': 1, '₹': 1, 'RM': 1, 'S$': 1, 'A$': 1 };
  function money() {
    var u = val('unit');
    if (u === 'other') { var o = val('unitOther').trim(); return { sym: o || '', pre: false, pct: false }; }
    return { sym: u || '$', pre: !!PREFIX[u], pct: false };
  }
  // The unit the curve is drawn in.
  function unit() { return R && R.measure === 'pct' ? { sym: '%', pre: false, pct: true } : money(); }

  /* ── Numbers on the page ── */
  function nf(v, dp) { return Number(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }); }
  function dpOf(v) { var a = Math.abs(v); return a >= 100 || Math.abs(a - Math.round(a)) < 1e-9 ? 0 : 2; }
  function fmtV(v, u) {
    u = u || unit();
    if (v == null || !isFinite(v)) return '–';
    if (u.pct) return nf(v, 1) + '%';
    var neg = v < -1e-9 ? '−' : '', a = Math.abs(v);
    if (!u.sym) return neg + nf(a, dpOf(a));
    return u.pre ? neg + u.sym + nf(a, dpOf(a)) : neg + nf(a, dpOf(a)) + ' ' + u.sym;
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
    return (v < 0 ? '−' : '') + (!u.sym ? s : u.pre ? u.sym + s : s + (u.sym.length <= 3 ? ' ' + u.sym : ''));
  }
  function days(n) { n = Math.abs(n); return n + (n === 1 ? ' day' : ' days'); }
  function wdays(n) { var S = app && app.schedule(); return days(n).replace('day', S && S.cal.biz ? 'working day' : 'day'); }

  /* ══ The answer ═══════════════════════════════════════════════════════ */
  function renderVerdict() {
    var S = app.schedule(), u = unit(), t = R.toDate;
    if (!S.acts.length) {
      SharedVerdict.set('verdict', { tone: '', title: 'Add a task with a Duration to draw the S-curve.', body: 'Pick a Quick Start, or type the tasks into the Table.' });
      return;
    }
    if (R.total <= 0) {
      SharedVerdict.set('verdict', { tone: '', title: 'The plan has nothing to measure yet.', body: 'Give the tasks a cost in the Resources, or a Duration, to draw the planned curve.' });
      return;
    }
    var sd = PS.fmt(S.status);
    if (!S.anyActual) {
      SharedVerdict.set('verdict', { tone: '', title: 'By the status date, ' + sd + ', the plan has <span class="v-num">' + fmtV(t.pv, u) + '</span> done' + (u.pct ? '' : ' (' + nf(R.pctPlan, 1) + '%)') + '.',
        body: 'Fill in the Actuals (the Table\'s Actuals side) with % complete and the Actual start and finish to see the work earned against it, and the forecast.' });
      return;
    }
    var gap = t.ev - t.pv, tol = u.pct ? 0.05 : Math.max(1e-9, R.total * 0.0005);
    var how = Math.abs(gap) <= tol ? 'on plan' : gap < 0 ? 'behind' : 'ahead';
    var title = 'By ' + sd + ', the work earned is <span class="v-num">' + fmtV(t.ev, u) + '</span> against <span class="v-num">' + fmtV(t.pv, u) + '</span> planned' +
      (how === 'on plan' ? ', on plan.' : ': <span class="v-num">' + fmtV(Math.abs(gap), u) + '</span> ' + how + '.');
    var body = [];
    var fv = S.upd.vari;
    body.push(fv > 0 ? 'The schedule now finishes on ' + PS.fmt(S.upd.finish - 1) + ', ' + wdays(fv) + ' later than planned.' :
      fv < 0 ? 'The schedule now finishes on ' + PS.fmt(S.upd.finish - 1) + ', ' + wdays(-fv) + ' earlier than planned.' : 'The schedule still finishes on ' + PS.fmt(S.upd.finish - 1) + ', as planned.');
    if (R.measure === 'cost') {
      var over = t.eac - t.bac;
      body.push('Spent so far ' + fmtV(t.ac, u) + (Math.abs(t.ac - t.ev) > tol ? ', ' + fmtV(Math.abs(t.ac - t.ev), u) + (t.ac > t.ev ? ' more' : ' less') + ' than the value earned' : '') +
        '; at completion ' + fmtV(t.eac, u) + (Math.abs(over) > tol ? ', ' + fmtV(Math.abs(over), u) + (over > 0 ? ' over' : ' under') + ' the ' + fmtV(t.bac, u) + ' budget.' : ', on budget.'));
    }
    var bad = how === 'behind' || fv > 0 || (R.measure === 'cost' && t.eac - t.bac > tol);
    SharedVerdict.set('verdict', { tone: bad ? 'warn' : 'good', title: title, body: body.join(' ') });
  }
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
      setKpi('mEtc', fmtV(E.etc, M), 'the work left, at its planned cost');
      var over = E.eac - E.bac;
      setKpi('mEac', fmtV(E.eac, M), 'against a budget (BAC) of ' + fmtV(E.bac, M) + (Math.abs(over) >= 0.5 ? ': ' + fmtVar(over, M) : ''), over >= 0.5 ? 'is-bad' : '');
    } else {
      setKpi('mAc', '–', 'Nothing has a cost: give the tasks resources with a cost');
      setKpi('mEtc', has ? fmtV(t.etc, u) : '–', has ? 'of the work left' : '');
      setKpi('mEac', '–', 'Needs costs in the Resources');
    }
    if (has) {
      var fv = S.upd.vari;
      setKpi('mFore', PS.fmt(S.upd.finish - 1), fv === 0 ? 'as planned' : wdays(fv) + (fv > 0 ? ' later' : ' earlier') + ' than the plan\'s ' + PS.fmt(S.finish - 1), fv > 0 ? 'is-bad' : '');
    } else setKpi('mFore', '–', '');
  }
  function renderChecks() {
    var list = R.notes.slice();
    var S = app.schedule();
    if (S.counts.flagged) list.push({ level: 'warn', msg: S.counts.flagged + ' task' + (S.counts.flagged === 1 ? ' needs' : 's need') + ' a look: see the flags on the Table\'s Actuals side.' });
    $('scChecks').hidden = !list.length;
    $('scCheckList').innerHTML = list.map(function (p) { return '<li class="ck-' + p.level + '">' + esc(p.msg) + '</li>'; }).join('');
  }
  function th(text, unitText, cls, tip) {
    return '<th class="' + (cls || '') + '" scope="col">' + (tip ? '<span class="tip-wrap">' + text + ' <span class="tip-icon" data-tip="' + esc(tip) + '">?</span></span>' : text) +
      (unitText ? ' <span class="th-unit">' + esc(unitText) + '</span>' : '') + '</th>';
  }
  function cols() {
    var u = unit(), uu = u.pct ? '%' : u.sym, c = [
      { k: 'pv', h: 'Planned', tip: 'Planned value (PV) in the period: what the plan does in it.' },
      { k: 'ev', h: 'Earned', tip: 'Earned value (EV) in the period: the planned value of the work really done in it, to the status date.' }
    ];
    if (R.measure === 'cost') c.push({ k: 'ac', h: 'Actual cost', tip: 'Actual cost (AC) in the period, from the Actual resources, to the status date.' });
    c.push({ k: 'cumPv', h: 'PV to date', tip: 'Planned value, cumulative, at the end of the period.' });
    c.push({ k: 'cumEv', h: 'EV to date', tip: 'Earned value, cumulative: at the end of the period, or at the status date in its period.' });
    if (R.measure === 'cost') c.push({ k: 'cumAc', h: 'AC to date', tip: 'Actual cost, cumulative: at the end of the period, or at the status date in its period.' });
    c.push({ k: 'cumFc', h: 'Forecast', tip: R.measure === 'cost' ? 'After the status date: actual cost to date plus the work left at its planned cost, cumulative, at the end of the period. It ends at the EAC.' : 'After the status date: the work done plus the work left as the updated schedule runs it, cumulative, at the end of the period. It ends at 100%.' });
    c.forEach(function (x) { x.u = uu; });
    return c;
  }
  function renderTable() {
    var u = unit(), C = cols();
    $('resultHead').innerHTML = '<tr>' + th('Period', '', 'r-per') + C.map(function (c) { return th(c.h, c.u, 'r-num', c.tip); }).join('') + '</tr>';
    $('resultBody').innerHTML = R.periods.length ? R.periods.map(function (r) {
      var st = r.isStatus ? ' class="is-status"' : '';
      return '<tr' + st + '><td class="r-per">' + esc(r.label) + (r.isStatus ? ' <span class="r-tag">status date</span>' : '') + '</td>' +
        C.map(function (c) { return '<td class="r-num">' + (r[c.k] == null ? '<span class="r-none">–</span>' : fmtV(r[c.k], u)) + '</td>'; }).join('') + '</tr>';
    }).join('') : '<tr><td class="r-empty" colspan="' + (C.length + 1) + '">The table fills in once the plan has a task.</td></tr>';
  }
  function renderAssumptions() {
    var el = $('assumptions'), S = app.schedule(), items = [];
    if (!S.acts.length) { el.innerHTML = '<li>Enter a plan to see what the curve rests on.</li>'; return; }
    items.push(R.measure === 'cost'
      ? '<strong>A task\'s budget is its cost</strong>: its Money amounts, plus each Man or Machine amount a day times its days times the unit price. The budgets add up to the budget at completion (BAC).'
      : '<strong>Percent complete weighs each task by its ' + (S.weightBy === 'cost' ? 'cost' : 'duration') + '</strong>, as the project\'s Weight by says' + (S.weightAsked === 'cost' && S.weightBy !== 'cost' ? ' (nothing has a cost, so by duration)' : '') + ', so the tasks add up to 100%.');
    items.push('<strong>Planned value is spread evenly over each task\'s planned ' + (S.cal.biz ? 'working days' : 'days') + '</strong>, from its Duration and its links, as the Plan works it out.');
    items.push('<strong>Earned value is a task\'s ' + (R.measure === 'cost' ? 'budget' : 'weight') + ' times its % complete</strong>, spread evenly from its Actual start to its Actual finish, or to the status date while it runs.');
    if (R.measure === 'cost') items.push('<strong>Actual cost comes from the Actual resources</strong>: a resource left blank there is taken as planned, Money in step with % complete and Man or Machine at its planned amount a day for the days it has run.');
    items.push('<strong>The forecast costs the work left as planned</strong> (ETC = BAC − EV) and spreads it over the dates the updated schedule gives it' + (R.measure === 'cost' ? ', so EAC = AC + ETC. No performance index scales it.' : '.'));
    items.push('<strong>Everything is counted to the end of the status date, ' + PS.fmt(S.status) + '</strong>' + (S.statusToday ? ' (today)' : '') + '. In the table, the status date\'s period counts earned value and actual cost to that day, and the plan to the period\'s end.');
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
      if (R.measure === 'cost' && R.total > 0) {
        var by = y.getPixelForValue(R.total);
        if (by >= a.top - 1 && by <= a.bottom) {
          ctx.strokeStyle = cssVar('--muted'); ctx.globalAlpha = 0.7; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
          ctx.beginPath(); ctx.moveTo(a.left, by); ctx.lineTo(a.right, by); ctx.stroke();
          ctx.setLineDash([]); ctx.globalAlpha = 1;
          ctx.fillStyle = cssVar('--muted'); ctx.font = '600 10.5px "DM Sans", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
          ctx.fillText('BAC ' + compact(R.total, unit()), a.left + 6, by - 3);
        }
      }
      if (R.statusIn) {
        var sx = x.getPixelForValue(R.dd);
        if (sx >= a.left - 1 && sx <= a.right + 1) {
          var acc = cssVar('--accent');
          ctx.strokeStyle = acc; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
          ctx.beginPath(); ctx.moveTo(sx, a.top + 18); ctx.lineTo(sx, a.bottom); ctx.stroke();
          ctx.setLineDash([]);
          var txt = 'Status ' + PS.fmt(R.status, true);
          ctx.font = '600 10.5px "DM Sans", sans-serif';
          var w = ctx.measureText(txt).width + 12, h = 17, px = Math.max(a.left, Math.min(a.right - w, sx - w / 2));
          ctx.fillStyle = acc;
          if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(px, a.top, w, h, 8); ctx.fill(); } else ctx.fillRect(px, a.top, w, h);
          ctx.fillStyle = cssVar('--text-inv') || '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(txt, px + w / 2, a.top + h / 2 + 0.5);
        }
      }
      ctx.restore();
    }
  };
  function drawChart() {
    $('chartTitle').textContent = chartTitle();
    if (typeof Chart === 'undefined') { $('hoverBox').textContent = 'The chart library could not be loaded, so the chart is unavailable. The table below is still correct.'; return; }
    var u = unit(), pts = R.points, cost = R.measure === 'cost';
    var grid = cssVar('--chart-grid'), muted = cssVar('--chart-text'), text = cssVar('--text');
    var cPv = cssVar('--line-a'), cEv = cssVar('--gold'), cAc = cssVar('--line-b');
    var few = pts.length <= 60;
    function line(label, key, color, extra) {
      var d = { label: label, data: pts.map(function (p) { return { x: p.x, y: p[key] }; }), borderColor: color, backgroundColor: color, borderWidth: 2.6,
        pointRadius: few ? 2.5 : 0, pointHoverRadius: 5, tension: 0, spanGaps: false, yAxisID: 'y', clip: 6 };
      Object.keys(extra || {}).forEach(function (k) { d[k] = extra[k]; });
      return d;
    }
    var ds = [line('Planned value (PV)', 'pv', cPv, { order: 3, group: 'Plan' }), line('Earned value (EV)', 'ev', cEv, { order: 1, group: 'Actuals' })];
    if (cost) ds.push(line('Actual cost (AC)', 'ac', cAc, { order: 2, group: 'Actuals' }));
    ds.push(line(cost ? 'Forecast (to EAC)' : 'Forecast', 'fc', cost ? cAc : cEv, { borderDash: [6, 4], borderWidth: 2.2, order: 4, group: 'Outlook' }));
    var xs = pts.map(function (p) { return p.x; }), x0 = xs[0], x1 = xs[xs.length - 1];
    var bounds = R.periods.map(function (r) { return r.from; }).concat([x1]);
    var options = {
      responsive: true, maintainAspectRatio: false, animation: { duration: 250 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: SharedChartTip.options({
          backgroundColor: cssVar('--panel'), titleColor: text, bodyColor: muted, borderColor: grid, borderWidth: 1, padding: 10,
          filter: function (it) { return it.parsed.y != null && !isNaN(it.parsed.y); },
          callbacks: {
            title: function (items) { return items.length ? pointTitle(pts[items[0].dataIndex]) : ''; },
            label: function (ctx) { return '  ' + ctx.dataset.label + ': ' + fmtV(ctx.parsed.y, u); },
            afterBody: function (items) {
              if (!items.length) return;
              var p = pts[items[0].dataIndex], bits = [pointTitle(p), 'PV ' + fmtV(p.pv, u)];
              if (p.ev != null) bits.push('EV ' + fmtV(p.ev, u));
              if (p.ac != null) bits.push('AC ' + fmtV(p.ac, u));
              if (p.fc != null && p.kind !== 'status') bits.push('Forecast ' + fmtV(p.fc, u));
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
    // Zoom is bounded by the data, and opens on all of it.
    delete options.scales.x.min; delete options.scales.x.max;
    if (chart) chart.destroy();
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
    return s + '. Forecast finish ' + PS.fmt(S.upd.finish - 1) + '.';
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
    lines.push([q('Period'), q('From'), q('To')].concat(C.map(function (c) { return q(c.h + ' (' + (u.pct ? '%' : u.sym || 'cost') + ')'); })).join(','));
    R.periods.forEach(function (r) { lines.push([q(r.label), q(PS.iso(r.from)), q(PS.iso(r.to - 1))].concat(C.map(function (c) { return num(r[c.k]); })).join(',')); });
    downloadBlob(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' }), fileBase() + '.csv');
  }

  /* ══ The fields ═══════════════════════════════════════════════════════ */
  var VTYPE_TIP = '<ul><li><strong>Cost:</strong> money, from the Resources: planned value, earned value and actual cost, and the forecast to the estimate at completion (EAC).</li>' +
    '<li><strong>% complete:</strong> the project\'s percent complete, each task weighed as Weight by (in the project card) says: planned, earned and the forecast to 100%.</li></ul>';
  function syncUI() {
    $('unitField').hidden = measureAsked() !== 'cost';
    $('unitOther').hidden = val('unit') !== 'other';
    $('vtypeTip').setAttribute('data-tip', VTYPE_TIP);
  }
  function save() { if (app) app.save(); }

  function compute() {
    var S = app.schedule();
    R = SC.build(S, { measure: measureAsked(), period: scale() });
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

  /* ══ Wiring ═══════════════════════════════════════════════════════════ */
  function wire() {
    SharedSeg.fromSelect($('vtype'), { labelOf: function (o) { return o.textContent; }, ariaLabel: 'Measure', className: 'sc-seg' });
    ['vtype', 'unit'].forEach(function (id) { $(id).addEventListener('change', function () { syncUI(); save(); recompute(); }); });
    $('unitOther').addEventListener('input', function () { recompute(); });
    $('scaleSel').addEventListener('change', function () { recompute(); });
    $('svgBtn').addEventListener('click', chartSvg);
    $('pngBtn').addEventListener('click', exportPng);
    $('copyBtn').addEventListener('click', function () { var b = this; SharedShare.copyImage(function () { return chartPng(); }, b); });
    $('resetZoomBtn').addEventListener('click', function () { if (chart) chart.resetZoom(); });
    $('csvBtn').addEventListener('click', exportCsv);
    $('chartCanvas').addEventListener('mouseleave', function () { $('hoverBox').textContent = 'Hover the chart to read each period.'; });
    new MutationObserver(function () { if (R && app && app.view() === 'scurve') drawChart(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  /* ══ The page, for the shared workspace ═══════════════════════════════ */
  window.PS_PAGE = {
    tool: 's-curve-generator', ns: 's-curve-generator', summary: false, preset: 'fitout',
    views: { scurve: { draw: function (P, S, api) { app = api; if (!R) compute(); drawChart(); } } },
    // The project changed (or was opened): the answer again.
    onRefresh: function (P, S, api) { app = api; syncUI(); compute(); },
    // State saved by the page before this version held the project inside { v: 2, project }.
    extraRestore: function (o) { return o && typeof o === 'object' && o.project && !Array.isArray(o.rows) ? o.project : o; },
    onRestore: function (saved, api) { app = api; syncUI(); },
    onReady: function (api) {
      app = api;
      if (window.SharedScenario) SharedScenario.mount('.quick-start-row', { tool: 's-curve-generator', persist: api.persist() });
      syncUI();
      recompute();
    }
  };
  wire();

  // For the audit and the tour.
  window.SCApp = { result: function () { return R; }, chartPng: chartPng, preset: function (k) { if (window.PSApp) window.PSApp.preset(k); } };
})();
