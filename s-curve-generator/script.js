/* S-Curve Generator: the S-curve view.

   The page is the shared project workspace (../project-kit/workspace.js):
   the project card, the toolbar and the Table of the Gantt Chart Maker and
   the Network Diagram Maker, on the same project, in the same project
   schedule template. This file adds the S-curve to it (window.PS_PAGE, which
   the workspace reads when it starts) and the answer under it: how much,
   cumulatively, over time.

   The curve's own fields (From, Measure, Unit, Planned spread, Status date,
   and for Periods: Period, First period starts, Values entered as) are form
   fields, saved by id in the workspace's mini cache (Persist, namespace
   s-curve-generator, as before the redesign). The tables this view keeps
   besides the project live in SD, saved beside it in the cache's extra slot:
     { v: 2, project, name, simple: { rows: [{ p, a }], items: [{ name, w }], grid: [{ p: [], a: [] }] },
       readings: [{ date, pct }] }
   State saved before the redesign ({ v: 1, simple, detailed: { rows, readings } },
   the name in the field projName) still opens: its WBS rows become the project
   (SCPresets.rowsToProject), its name the project's or the periods' name,
   and a Detailed mode's period becomes the toolbar's Scale.

   From Schedule (the field mode, value detailed), the curve reads the project
   as SCImport.fromProject turns it into rows: each task's scheduled dates, its
   cost as its planned value (its days when nothing has a cost), its % complete
   of that as the value of the work done, and its Actual start and Actual
   finish. From Periods (simple), it reads the period tables, as before.
   Each change goes: the engine (SCurve.compute) works the curve out, and the
   answer, the chart and the table are drawn from that.                    */
(function () {
  'use strict';
  var SC = window.SCurve, PS = window.PSched, IM = window.SCImport, QS = window.SCPresets;
  var $ = function (id) { return document.getElementById(id); };
  var MAX_ROWS = 1000, MAX_ITEMS = 30;
  var SD = blankSD(), R = null, chart = null, app = null, v1 = null;
  var plan = { rows: [], planFrom: 'money' };

  function blankSD() { return { name: '', simple: { rows: [], items: [], grid: [] }, readings: [] }; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function cssVar(n) { return getComputedStyle(document.body).getPropertyValue(n).trim(); }
  function str(v, max) { return v == null ? '' : String(v).slice(0, max || 60); }

  /* ── Reading this view's tables from anywhere (cache, file, link): never throws ── */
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
  function mode() { return val('mode') === 'simple' ? 'simple' : 'detailed'; }
  function vtype() { var v = val('vtype'); return SC.TYPES.indexOf(v) >= 0 ? v : 'nominal'; }
  // From Schedule, the periods are the toolbar's Scale; from Periods, the Period field's.
  function scale() { var s = val('scaleSel'); return s === 'day' || s === 'month' ? s : 'week'; }
  function period() { if (mode() === 'detailed') return scale(); var p = val('period'); return SC.PERIODS.indexOf(p) >= 0 ? p : 'week'; }
  function name() { return (mode() === 'simple' ? SD.name : '') || (app ? app.project().name || '' : ''); }
  function state() {
    return { mode: mode(), vtype: vtype(), period: period(), firstPeriod: val('firstPeriod').trim(), entry: val('entry'),
      statusDate: val('statusDate').trim(), spread: val('spread'), data: { v: 1, simple: SD.simple, detailed: { rows: plan.rows, readings: SD.readings } } };
  }
  // The unit Planned and Actual are both measured in.
  var PREFIX = { '$': 1, '€': 1, '£': 1, '¥': 1, 'Rp': 1, '₹': 1, 'RM': 1 };
  function unit() {
    if (vtype() !== 'nominal') return { sym: '%', pre: false, pct: true };
    if (mode() === 'detailed' && plan.planFrom === 'days') return { sym: 'task-days', pre: false, pct: false };
    var u = val('unit');
    if (u === 'other') { var o = val('unitOther').trim(); return { sym: o || 'units', pre: false, pct: false }; }
    return { sym: u || '$', pre: !!PREFIX[u], pct: false };
  }

  /* ── Numbers on the page ── */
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


  /* ══ The input tables ═════════════════════════════════════════════════ */
  function del(label, attrs) { return SharedIcon.button('trash', label, 'row-del', attrs); }
  /* A date cell is a date picker (SharedDate dresses it): its value is
     YYYY-MM-DD and it shows 4 Jan 2027. A value kept from before that no
     date can be read from is shown as it was typed, in the cell's hint, and
     marked to fix; the table keeps it until the reader picks a day. */
  function cellIn(f, r, v, opts) {
    opts = opts || {};
    var shown = v, ph = opts.ph, bad = false;
    if (opts.date) {
      shown = SharedDate.parse(v);
      if (v && !shown) { ph = v; bad = true; }
    } else if (opts.num) shown = groupNum(v);
    return '<input class="cell' + (opts.num ? ' num' : '') + (opts.date ? ' date' : '') + (bad ? ' is-bad' : '') + '" type="' + (opts.date ? 'date' : 'text') + '" data-f="' + f + '" data-r="' + r + '"' +
      (opts.c != null ? ' data-c="' + opts.c + '"' : '') + (opts.num ? ' inputmode="decimal"' : '') + ' value="' + esc(shown) + '"' +
      (ph ? ' placeholder="' + esc(ph) + '"' : '') + ' aria-label="' + esc(opts.label || f) + '" autocomplete="off" spellcheck="false">';
  }
  // A plain figure as typed (60000, 1234.5) shown with its thousands (60,000).
  // The table keeps what was typed; both read as the same number.
  function groupNum(v) {
    var t = String(v == null ? '' : v).trim(), m = /^(-?)(\d+)(\.\d+)?$/.exec(t);
    if (!m || m[2].length < 4) return v == null ? '' : v;
    return m[1] + m[2].replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (m[3] || '');
  }
  // A period's name over its dates ("Week 1" over "4 to 10 Jan 2027").
  function perCell(p) {
    var i = p.label.indexOf(', ');
    return i < 0 ? '<span class="per"><b>' + esc(p.label) + '</b></span>' : '<span class="per"><b>' + esc(p.label.slice(0, i)) + '</b><span>' + esc(p.label.slice(i + 2)) + '</span></span>';
  }
  function th(text, unitText, cls, tip) {
    return '<th class="' + (cls || '') + '" scope="col">' + (tip ? '<span class="tip-wrap">' + text + ' <span class="tip-icon" data-tip="' + esc(tip) + '">?</span></span>' : text) +
      (unitText ? ' <span class="th-unit">' + esc(unitText) + '</span>' : '') + '</th>';
  }
  function periodsForInput(n) {
    var k = period(), first = k === 'number' ? null : PS.parseDate(val('firstPeriod').trim());
    if (k === 'month' && first != null) { var p = PS.ymd(first); first = PS.dayOf(p.y, p.m, 1); }
    return SC.makePeriods(k, first, n);
  }

  // How much the table holds, beside it and in the enlarged view.
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  // The weighted grid's second heading row sticks just under the first.
  function fitHead() {
    var r = $('perHead').rows[0], h = r ? r.offsetHeight : 0;
    if (h > 0) $('perSheet').style.setProperty('--head1', h + 'px');
  }
  function renderSimple(u, cum) {
    var unitText = (u.pct ? '%' : u.sym) + (cum ? ', cumulative' : '');
    $('perHead').innerHTML = '<tr><th class="c-num" scope="col">#</th>' + th('Period', '', 'c-per') + th('Planned', unitText, 'c-val') + th('Actual', unitText, 'c-val') +
      '<th class="c-del" scope="col"><span class="sr-only">Delete</span></th></tr>';
    var rows = SD.simple.rows, per = periodsForInput(rows.length);
    $('perBody').innerHTML = rows.map(function (r, i) {
      return '<tr data-k="' + i + '"><td class="c-num">' + (i + 1) + '</td><td class="c-per">' + perCell(per[i]) + '</td>' +
        '<td class="c-val">' + cellIn('p', i, r.p, { num: 1, label: 'Planned, ' + per[i].label }) + '</td>' +
        '<td class="c-val">' + cellIn('a', i, r.a, { num: 1, label: 'Actual, ' + per[i].label }) + '</td>' +
        '<td class="c-del">' + del('Delete ' + per[i].label, 'data-del="' + i + '"') + '</td></tr>';
    }).join('');
  }
  function renderGrid(cum) {
    var items = SD.simple.items, W = items.reduce(function (s, it) { var w = SC.num(it.w); return s + (w > 0 ? w : 0); }, 0);
    $('itemsBody').innerHTML = items.map(function (it, j) {
      var w = SC.num(it.w);
      return '<tr data-k="' + j + '"><td class="c-num">' + (j + 1) + '</td><td class="c-iname">' + cellIn('name', j, it.name, { label: 'Work item ' + (j + 1), ph: 'Item ' + (j + 1) }) + '</td>' +
        '<td class="c-val">' + cellIn('w', j, it.w, { num: 1, label: 'Weight of ' + (it.name || 'item ' + (j + 1)) }) + '</td>' +
        '<td class="c-val"><span class="ro num" data-share="' + j + '">' + (W > 0 && w > 0 ? nf(w / W * 100, 1) : '—') + '</span></td>' +
        '<td class="c-del">' + del('Delete ' + (it.name || 'item ' + (j + 1)), 'data-delitem="' + j + '"') + '</td></tr>';
    }).join('');
    var h1 = '<tr><th class="c-num" scope="col" rowspan="2">#</th>' + th('Period', '', 'c-per" rowspan="2');
    var h2 = '<tr>';
    items.forEach(function (it, j) {
      h1 += '<th class="c-item" scope="colgroup" colspan="2" data-item-head="' + j + '">' + esc(it.name || 'Item ' + (j + 1)) + '</th>';
      h2 += th('Planned', '%' + (cum ? ', cumulative' : ''), 'c-val c-sub') + th('Actual', '%' + (cum ? ', cumulative' : ''), 'c-val c-sub');
    });
    h1 += '<th class="c-del" scope="col" rowspan="2"><span class="sr-only">Delete</span></th></tr>';
    $('perHead').innerHTML = h1 + h2 + '</tr>';
    var per = periodsForInput(SD.simple.grid.length);
    $('perBody').innerHTML = SD.simple.grid.map(function (g, i) {
      var cells = items.map(function (it, j) {
        var nm = it.name || 'item ' + (j + 1);
        return '<td class="c-val">' + cellIn('gp', i, g.p[j], { num: 1, c: j, label: nm + ' planned, ' + per[i].label }) + '</td>' +
          '<td class="c-val">' + cellIn('ga', i, g.a[j], { num: 1, c: j, label: nm + ' actual, ' + per[i].label }) + '</td>';
      }).join('');
      return '<tr data-k="' + i + '"><td class="c-num">' + (i + 1) + '</td><td class="c-per">' + perCell(per[i]) + '</td>' + cells +
        '<td class="c-del">' + del('Delete ' + per[i].label, 'data-del="' + i + '"') + '</td></tr>';
    }).join('');
  }

  function renderReadings() {
    $('readBody').innerHTML = SD.readings.map(function (r, i) {
      return '<tr data-k="' + i + '"><td class="c-num">' + (i + 1) + '</td><td class="c-date">' + cellIn('date', i, r.date, { date: 1, label: 'Date of reading ' + (i + 1), ph: 'Date' }) + '</td>' +
        '<td class="c-val">' + cellIn('pct', i, r.pct, { num: 1, label: 'Overall complete, reading ' + (i + 1) }) + '</td>' +
        '<td class="c-del">' + del('Delete reading ' + (i + 1), 'data-delread="' + i + '"') + '</td></tr>';
    }).join('');
  }


  function shares() {
    var items = SD.simple.items, W = items.reduce(function (s, it) { var w = SC.num(it.w); return s + (w > 0 ? w : 0); }, 0);
    items.forEach(function (it, j) {
      var el = document.querySelector('[data-share="' + j + '"]'), w = SC.num(it.w);
      if (el) el.textContent = W > 0 && w > 0 ? nf(w / W * 100, 1) : '—';
    });
  }

  function asOfText(cap) {
    if (!R || R.lastAct < 0) return '';
    var t;
    if (R.mode === 'detailed' && R.asOf != null) t = 'at the status date, ' + PS.fmt(R.asOf);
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
      SharedVerdict.set('verdict', { tone: '', title: mode() === 'simple' ? 'Add a period with a planned value to draw the S-curve.' : 'Add a task with a Start and a Finish to draw the S-curve.',
        body: 'Pick a Quick Start, ' + (mode() === 'detailed' ? 'type the tasks into the Table, ' : '') + 'or type into the table above.' });
      return;
    }
    if (R.total <= 0) {
      SharedVerdict.set('verdict', { tone: '', title: 'The plan has nothing in it yet.', body: 'Enter planned values to draw the planned S-curve.' });
      return;
    }
    if (R.lastAct < 0) {
      var fin = R.planFinishIdx != null ? R.rows[R.planFinishIdx] : R.rows[R.rows.length - 1];
      SharedVerdict.set('verdict', { tone: '', title: 'The plan reaches <span class="v-num">' + fmtV(R.total, u) + '</span> by ' + esc(fin.label) + '.',
        body: 'Enter actual values' + (mode() === 'detailed' && vtype() !== 'overall' ? ' (an actual start and progress) and a status date' : '') + ' to compare progress with the plan.' });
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
    var el = $('assumptions'), u = unit(), m = mode(), vt = vtype(), items = [];
    if (!R.rows.length) { el.innerHTML = '<li>Enter a plan to see what the curve rests on.</li>'; return; }
    if (vt !== 'overall' && m === 'detailed') items.push(plan.planFrom === 'days'
      ? '<strong>Nothing in the project has a cost, so each task is weighted by its days</strong> (task-days). A Money amount on a task, or a Unit price on Man and Machine, plans it by cost instead.'
      : '<strong>A task\'s planned value is its cost</strong>, as the Table weighs it: its Money amounts, plus each Man or Machine amount a day times its days times the Unit price.');
    if (vt !== 'overall' && m === 'detailed') items.push('<strong>A task\'s actual is its % complete of its planned value</strong>: the value of the work done, spread from its Actual start (else its planned start) to its Actual finish, or to the status date while it runs. A task with an Actual finish and no % complete counts as done.');
    if (vt === 'nominal') items.push('<strong>Planned and actual are both amounts in ' + esc(u.sym) + '</strong>, so the two lines measure the same thing. Plot work done against work planned, or spend against budget, not one against the other.');
    else if (vt === 'weighted') {
      if (m === 'simple') {
        var its = (R.items || []).filter(function (it) { return it.w > 0; });
        items.push('<strong>Progress is each work item\'s percent complete times its weight</strong>, the weights scaled to 100%: ' +
          its.map(function (it) { return esc(it.name) + ' ' + nf(it.w / R.weightTotal * 100, 1) + '%'; }).join(', ') + '.');
      } else items.push('<strong>Progress is each task\'s percent complete times its weight</strong>, the ' + nf(R.rawTotal || 0, dpOf(R.rawTotal || 0)) + ' of weights scaled to 100%.');
    } else if (m === 'simple') items.push('<strong>Overall percent complete is entered directly</strong> for Planned and Actual alike.');
    else items.push('<strong>The planned line weights every task by its length</strong>, ' + nf(R.rawTotal || 0, 0) + ' task-days in all, so a milestone adds nothing. Actual is the ' + R.readings + ' reading' + (R.readings === 1 ? '' : 's') + ' you entered, joined by straight lines from 0%.');
    if (m === 'simple') {
      items.push(val('entry') === 'cumulative' ? '<strong>Values are running totals.</strong> Each period\'s own value is the step from the period before.'
        : '<strong>Values are what each period adds</strong>, summed into the running totals.');
      if (R.lastAct >= 0 && R.lastAct < R.rows.length - 1) items.push('<strong>The actual line stops at ' + esc(R.rows[R.lastAct].label) + '</strong>, the last period with an actual entered. Later periods are not reported yet, not zero.');
    } else {
      var spreadWord = { even: 'evenly', front: 'front-loaded', back: 'back-loaded', bell: 'as a bell (S) curve' }[R.profile] || 'evenly';
      items.push('<strong>Planned work is spread ' + spreadWord + ' over each task\'s calendar days</strong>, Start to Finish inclusive, weekends included.');
      if (vt !== 'overall') items.push('<strong>Actual work is spread evenly</strong> from each task\'s actual start, or its planned start when none is given, to its actual finish, or the status date while it runs.');
      if (R.asOf != null && R.lastAct >= 0) {
        items.push('<strong>Progress is counted to the end of ' + PS.fmt(R.asOf) + '.</strong>');
        var row = R.rows[R.lastAct];
        if (row && row.end != null && row.end !== R.asOf) items.push('<strong>The table counts to the end of each period</strong>, so its ' + esc(row.label.replace(/,.*$/, '')) + ' row runs past the status date. The cards and the answer count to the status date itself.');
      }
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


  /* ⤢ lifts the tables (with their add buttons, readings and checks) into a
     full-screen view and puts them back on close. It is the same element, so
     an edit there is the same edit, and every way out (Done, the close
     button, Esc, the backdrop) keeps it. */
  var gridReturn = null;
  function openGrid() {
    countRows();
    $('gridModalBody').appendChild($('dataShell'));
    $('gridModal').hidden = false;
    document.body.classList.add('grid-modal-open');
    gridReturn = document.activeElement;
    fitHead();
    $('gridCloseBtn').focus();
  }
  function closeGrid() {
    if ($('gridModal').hidden) return;
    $('dataCard').appendChild($('dataShell'));
    $('gridModal').hidden = true;
    document.body.classList.remove('grid-modal-open');
    fitHead();
    if (gridReturn && gridReturn.focus) gridReturn.focus();
    gridReturn = null;
  }


  /* ══ The fields: what shows for each source and measure ════════════════ */
  var VTYPE_TIP = {
    nominal: '<strong>Value:</strong> an amount in one unit for Planned and Actual alike. From Schedule it is each task\'s cost, and the value of the work done is its % complete of that cost.',
    weighted: '<strong>Task % × weight:</strong> each task or work item\'s percent complete times its weight, added up to the project\'s percent complete. From Schedule a task weighs its cost, or its days when nothing has a cost, as the Table\'s Weight column shows.',
    overall: '<strong>Overall %:</strong> the whole project\'s percent complete, reported directly. From Schedule the plan weighs each task by its days, and you add the readings below.'
  };
  var SPREAD_TIP = {
    even: '<strong>Even:</strong> every day of a task gets the same share of its planned value.',
    front: '<strong>Front-loaded:</strong> most of a task\'s value early in its dates, falling to nothing at its finish.',
    back: '<strong>Back-loaded:</strong> little at a task\'s start, most of its value near its finish.',
    bell: '<strong>Bell (S):</strong> slow, then fast, then slow, so each task is an S of its own (3x² − 2x³ of the time gone).'
  };
  function syncUI() {
    var m = mode(), vt = vtype(), num = val('period') === 'number', sched = m === 'detailed';
    $('unitField').hidden = vt !== 'nominal' || (sched && plan.planFrom === 'days');
    $('unitOther').hidden = val('unit') !== 'other';
    $('periodField').hidden = sched;
    $('firstField').hidden = sched || num;
    $('entryField').hidden = sched;
    $('statusField').hidden = !sched;
    $('spreadField').hidden = !sched;
    $('vtypeTip').setAttribute('data-tip', VTYPE_TIP[vt]);
    $('spreadTip').setAttribute('data-tip', SPREAD_TIP[val('spread')] || SPREAD_TIP.even);
    document.body.classList.toggle('sc-detailed', sched);
  }

  /* ══ This view's own tables: periods typed in, or readings of the overall % ══ */
  function renderData() {
    syncUI();
    var m = mode(), vt = vtype(), u = unit(), cum = val('entry') === 'cumulative';
    var show = m === 'simple' || vt === 'overall';
    $('dataCard').hidden = !show;
    if (!show) return;
    $('itemsBlock').hidden = !(m === 'simple' && vt === 'weighted');
    $('perBlock').hidden = m !== 'simple';
    $('readingsBlock').hidden = !(m === 'detailed' && vt === 'overall');
    $('sheetTitle').hidden = !(m === 'simple' && vt === 'weighted');
    $('perName').hidden = m !== 'simple';
    if (document.activeElement !== $('perName')) $('perName').value = SD.name || '';
    if (m === 'simple') {
      $('dataTitle').textContent = 'Planned and actual by period';
      $('dataNote').textContent = (vt === 'weighted'
        ? 'Give each work item a weight, then its planned and actual percent complete ' + (cum ? 'to the end of each period.' : 'in each period.')
        : 'One row a period. Leave Actual blank for periods not reported yet.') + ' The Table is not read: choose From Schedule to draw the curve from the project.';
      if (vt === 'weighted') renderGrid(cum); else renderSimple(u, cum);
    } else {
      $('dataTitle').textContent = 'Overall progress readings';
      $('dataNote').textContent = 'The planned line comes from the schedule in the Table. The actual line joins the overall percent complete reported on each date below.';
      renderReadings();
    }
    SharedIcon.hydrate($('dataShell'));
    SharedDate.hydrate($('dataShell'));
    countRows();
    fitHead();
  }
  function countRows() {
    var m = mode(), vt = vtype(), t;
    if (m === 'simple') t = vt === 'weighted' ? plural(SD.simple.items.length, 'work item') + ', ' + plural(SD.simple.grid.length, 'period') : plural(SD.simple.rows.length, 'period');
    else t = plural(SD.readings.length, 'reading');
    $('gridCount').textContent = $('gridModalCount').textContent = t;
    var n = name();
    $('gridModalTitle').textContent = $('dataTitle').textContent + (n ? ': ' + n : '');
  }
  var DATE_HINT = { date: 'Date' };
  /* An edit in a cell: into SD, then the curve again. */
  function onCell(e) {
    var el = e.target;
    if (!el.classList || !el.classList.contains('cell')) return;
    var f = el.getAttribute('data-f'), r = +el.getAttribute('data-r'), c = el.getAttribute('data-c'), v = el.value;
    var host = el.closest('tbody');
    // A day picked in a cell that held text no date could be read from: the cell's own hint comes back.
    if (el.classList.contains('is-bad')) { el.classList.remove('is-bad'); SharedDate.hint(el, DATE_HINT[f] || ''); }
    if (!host) return;
    if (host.id === 'itemsBody') {
      var it = SD.simple.items[r]; if (!it) return;
      it[f] = v;
      if (f === 'name') { var h = document.querySelector('[data-item-head="' + r + '"]'); if (h) h.textContent = v || 'Item ' + (r + 1); }
      if (f === 'w') shares();
    } else if (host.id === 'readBody') {
      var rd = SD.readings[r]; if (rd) rd[f] = v;
    } else if (vtype() === 'weighted') { var g = SD.simple.grid[r]; if (g) g[f === 'gp' ? 'p' : 'a'][+c] = v; }
    else { var sr = SD.simple.rows[r]; if (sr) sr[f] = v; }
    recompute();
  }
  function onDelete(e) {
    var b = e.target.closest('button.row-del');
    if (!b) return;
    if (b.hasAttribute('data-delitem')) {
      var j = +b.getAttribute('data-delitem');
      SD.simple.items.splice(j, 1);
      SD.simple.grid.forEach(function (g) { g.p.splice(j, 1); g.a.splice(j, 1); });
    } else if (b.hasAttribute('data-delread')) SD.readings.splice(+b.getAttribute('data-delread'), 1);
    else (vtype() === 'weighted' ? SD.simple.grid : SD.simple.rows).splice(+b.getAttribute('data-del'), 1);
    changed();
  }
  function addRow() {
    if (vtype() === 'weighted') {
      if (SD.simple.grid.length >= MAX_ROWS) return;
      var n = SD.simple.items.length, g = { p: [], a: [] };
      for (var j = 0; j < n; j++) { g.p.push(''); g.a.push(''); }
      SD.simple.grid.push(g);
    } else if (SD.simple.rows.length < MAX_ROWS) SD.simple.rows.push({ p: '', a: '' });
    changed();
    var rows = $('perBody').querySelectorAll('tr'), last = rows[rows.length - 1], inp = last && last.querySelector('.cell.num');
    if (inp) inp.focus();
  }
  function addItem() {
    if (SD.simple.items.length >= MAX_ITEMS) return;
    SD.simple.items.push({ name: '', w: '' });
    SD.simple.grid.forEach(function (g) { g.p.push(''); g.a.push(''); });
    changed();
    var c = $('itemsBody').querySelectorAll('.cell[data-f="name"]');
    if (c.length) c[c.length - 1].focus();
  }
  function addReading() {
    if (SD.readings.length >= MAX_ROWS) return;
    SD.readings.push({ date: val('statusDate').trim(), pct: '' });
    changed();
    var c = $('readBody').querySelectorAll('.cell[data-f="date"]');
    if (c.length) c[c.length - 1].focus();
  }
  function clearTable() {
    var what = mode() === 'simple' ? (vtype() === 'weighted' ? 'the work items and periods' : 'the periods') : 'the readings';
    if (!window.confirm('Clear ' + what + '? The project in the Table stays as it is.')) return;
    if (mode() === 'simple') { if (vtype() === 'weighted') { SD.simple.items = [{ name: '', w: '' }]; SD.simple.grid = [{ p: [''], a: [''] }]; } else SD.simple.rows = [{ p: '', a: '' }]; }
    else SD.readings = [];
    clearActive();
    changed();
  }
  // The shape changed: redraw the input tables, save, and the curve again.
  function changed() {
    renderData();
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
    SD = cleanSD({ name: b.name, simple: b.simple, readings: b.readings });
    if (b.project) app.load(b.project);
    clearActive();
    var btn = document.querySelector('.quick-start-btn[data-sc="' + key + '"]');
    if (btn) btn.classList.add('active');
    renderData();
    app.setView('scurve');
    recompute();
    save();
  }

  /* ══ Wiring ═══════════════════════════════════════════════════════════ */
  function wire() {
    [['mode', 'From'], ['vtype', 'Measure'], ['entry', 'Values entered as']].forEach(function (p) {
      // The measure's button says it in words; the cross in Task % × weight is kept for its tip and the list.
      SharedSeg.fromSelect($(p[0]), { labelOf: function (o) { return o.value === 'weighted' ? 'Weighted task %' : o.textContent; }, ariaLabel: p[1], className: 'sc-seg' });
    });
    ['mode', 'vtype', 'unit', 'period', 'entry', 'spread'].forEach(function (id) { $(id).addEventListener('change', function () { if (!app) return; clearActive(); changed(); }); });
    ['unitOther', 'firstPeriod', 'statusDate'].forEach(function (id) {
      $(id).addEventListener('input', function () { if (!app) return; clearActive(); if (id === 'firstPeriod' || id === 'unitOther') renderData(); recompute(); });
    });
    $('perName').addEventListener('input', function () { SD.name = this.value.slice(0, 80); $('chartTitle').textContent = chartTitle(); countRows(); save(); });
    $('showBars').addEventListener('change', function () { if (app) drawChart(); });
    ['perBody', 'itemsBody', 'readBody'].forEach(function (id) {
      $(id).addEventListener('input', function (e) { clearActive(); onCell(e); });
      $(id).addEventListener('click', onDelete);
      $(id).addEventListener('focusout', function (e) { var t = e.target; if (t.classList && t.classList.contains('num')) { var g = groupNum(t.value); if (g !== t.value) t.value = g; } });
    });
    $('gridExpandBtn').addEventListener('click', openGrid);
    $('gridCloseBtn').addEventListener('click', closeGrid);
    $('gridDoneBtn').addEventListener('click', closeGrid);
    $('gridModal').addEventListener('click', function (e) { if (e.target === $('gridModal')) closeGrid(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('gridModal').hidden) { e.preventDefault(); closeGrid(); } });
    $('addPerBtn').addEventListener('click', addRow);
    $('addItemBtn').addEventListener('click', addItem);
    $('addReadBtn').addEventListener('click', addReading);
    $('scClearBtn').addEventListener('click', clearTable);
    document.querySelectorAll('.quick-start-btn[data-sc]').forEach(function (b) { b.addEventListener('click', function () { loadPreset(b.getAttribute('data-sc')); }); });
    $('svgBtn').addEventListener('click', chartSvg);
    $('pngBtn').addEventListener('click', exportPng);
    $('copyBtn').addEventListener('click', function () { var b = this; SharedShare.copyImage(function () { return chartPng(); }, b); });
    $('resetZoomBtn').addEventListener('click', function () { if (chart) chart.resetZoom(); });
    $('csvBtn').addEventListener('click', exportCsv);
    $('chartCanvas').addEventListener('mouseleave', function () { $('hoverBox').textContent = 'Hover the chart to read each period.'; });
    new MutationObserver(function () { if (R && app && app.view() === 'scurve') drawChart(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  /* ══ An AI assistant's link (#load, shared.js SharedAgent) ═════════════
     The project comes in the workspace's own keys (tasks, resources, json),
     written into this page's saved extra, whose project sits inside it
     (agentBox). The curve's fields are form fields. The periods typed in
     (From Periods) and the readings of the overall % (From Schedule,
     Measure Overall %) come in three list keys of this page's own, each
     replacing its table whole; name names the periods as well. */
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
    if (!Array.isArray(extra.readings)) extra.readings = [];
    extra.v = 2;
    return extra.simple;
  }
  function agentMeasure(api) { var v = api.field('vtype'); return SC.TYPES.indexOf(v) >= 0 ? v : vtype(); }
  // periods=<planned>:<actual>;... (Weighted task %: each side one figure per work item, separated by ,).
  function agentPeriods(raw, extra, api) {
    var list = agentParts(raw), sd = agentSD(extra), w = agentMeasure(api) === 'weighted';
    if (list.length > MAX_ROWS) { api.error('periods: only the first ' + MAX_ROWS + ' were used'); list = list.slice(0, MAX_ROWS); }
    if (w) {
      // Each period's figures are kept as given; the work items (items=, before or after) say how many count.
      sd.grid = list.map(function (row) {
        var two = row.split(':'), p = (two[0] || '').split(','), a = (two[1] || '').split(',');
        return { p: p.slice(0, MAX_ITEMS).map(function (v) { return agentCell(v, 'periods', api); }), a: a.slice(0, MAX_ITEMS).map(function (v) { return agentCell(v, 'periods', api); }) };
      });
      return { value: plural(sd.grid.length, 'period') + ', each a figure per work item' };
    }
    sd.rows = list.map(function (row) { var two = row.split(':'); return { p: agentCell(two[0], 'periods', api), a: agentCell(two[1], 'periods', api) }; });
    var rep = sd.rows.filter(function (r) { return r.a !== ''; }).length;
    return { value: plural(sd.rows.length, 'period') + ', ' + rep + ' with an actual' };
  }
  // items=<name>:<weight>;... the work items of Weighted task %, each period's figures then follow them in order.
  function agentItems(raw, extra, api) {
    var list = agentParts(raw), sd = agentSD(extra);
    if (list.length > MAX_ITEMS) { api.error('items: only the first ' + MAX_ITEMS + ' were used'); list = list.slice(0, MAX_ITEMS); }
    sd.items = list.map(function (row) { var i = row.lastIndexOf(':'); return i < 0 ? { name: row.slice(0, 60), w: '' } : { name: row.slice(0, i).trim().slice(0, 60), w: agentCell(row.slice(i + 1), 'items', api) }; });
    return { value: sd.items.map(function (it) { return it.name + (it.w ? ' ' + it.w : ''); }).join(', ') || '(none)' };
  }
  // readings=<YYYY-MM-DD>:<overall %>;... for Measure Overall % from a schedule.
  function agentReadings(raw, extra, api) {
    var list = agentParts(raw);
    agentSD(extra);
    if (list.length > MAX_ROWS) list = list.slice(0, MAX_ROWS);
    extra.readings = [];
    list.forEach(function (row) {
      var i = row.indexOf(':'), d = PS.parseDate(i < 0 ? row : row.slice(0, i));
      if (d == null) { api.error('readings: "' + row.slice(0, 30) + '" has no date. Write it as 2027-04-02:25'); return; }
      extra.readings.push({ date: PS.iso(d), pct: agentCell(i < 0 ? '' : row.slice(i + 1), 'readings', api) });
    });
    return { value: plural(extra.readings.length, 'reading') };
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
    extraSave: function (P) { return { v: 2, project: P, name: SD.name, simple: SD.simple, readings: SD.readings }; },
    extraRestore: function (o) {
      v1 = null;
      if (!o || typeof o !== 'object') return null;
      if (o.v === 2 || o.project) { SD = cleanSD(o); return o.project && Array.isArray(o.project.rows) ? o.project : null; }
      if (o.simple || o.detailed) {
        // Saved before the redesign: its WBS rows are the project now.
        var d = o.detailed && typeof o.detailed === 'object' ? o.detailed : {};
        SD = cleanSD({ simple: o.simple, readings: d.readings });
        v1 = { rows: Array.isArray(d.rows) ? d.rows : [] };
        return v1.rows.length ? QS.rowsToProject('', v1.rows, vtype()) : null;
      }
      return Array.isArray(o.rows) ? o : null;
    },
    onRestore: function (saved, api) {
      app = api;
      var f = saved.__fields || saved || {};
      if (v1) {
        var nm = String(f['v:projName'] || '').slice(0, 80);
        SD.name = nm;
        if (v1.rows.length) api.project().name = nm;
        var per = f['v:period'];
        if (f['v:mode'] === 'detailed' && /^(day|week|month)$/.test(per) && $('scaleSel').value !== per) {
          // Announced once the workspace has taken the restored project in, so its Scale switch follows.
          $('scaleSel').value = per;
          setTimeout(function () { $('scaleSel').dispatchEvent(new Event('change', { bubbles: true })); }, 0);
        }
        v1 = null;
      }
      clearActive();
      renderData();
    },
    agentBox: function (extra) {
      if (!extra.project || typeof extra.project !== 'object' || Array.isArray(extra.project)) { extra.v = 2; extra.project = {}; }
      return extra.project;
    },
    agentName: function (extra, nm) { extra.name = nm; },
    agentCompact: { periods: agentPeriods, items: agentItems, readings: agentReadings },
    agentPreset: agentPreset,
    agentDescribe: function (key) {
      var d = { periods: ['Periods', 'perBody'], items: ['Work items', 'itemsBody'], readings: ['Overall progress readings', 'readBody'] }[key];
      return d ? { label: d[0], el: $(d[1]) } : null;
    },
    onReady: function (api) {
      app = api;
      if (window.SharedScenario) SharedScenario.mount('.quick-start-row', { tool: 's-curve-generator', persist: api.persist() });
      renderData();
      recompute();
    }
  };
  wire();
  applyFields(FIRST.fields);
  SD = cleanSD({ name: FIRST.name, simple: FIRST.simple, readings: FIRST.readings });
  var b0 = document.querySelector('.quick-start-btn[data-sc="fitout"]');
  if (b0) b0.classList.add('active');
  renderData();

  // For the audit and the tour.
  window.SCApp = {
    data: function () { return SD; }, result: function () { return R; }, state: state, preset: loadPreset,
    load: function (d) { SD = cleanSD(d); changed(); }, chartPng: chartPng, enlarge: openGrid, shrink: closeGrid
  };
})();
