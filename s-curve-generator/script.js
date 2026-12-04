/* S-Curve Generator: the page.

   The set-up (mode, value type, unit, period and the rest) lives in form
   fields, which the mini cache (Persist) saves by id. The tables live in D,
   saved in the cache's extra slot:
     { v, simple: { rows: [{ p, a }], items: [{ name, w }], grid: [{ p: [], a: [] }] },
       detailed: { rows: [{ wbs, name, lvl, start, finish, ms, phase, plan, aStart, aFinish, prog, actv }],
                   readings: [{ date, pct }] } }
   Every value is kept as typed (a string), so a half-typed figure is never
   rewritten under the reader's cursor. Each edit goes: D changes, the engine
   (SCurve.compute) works the curve out, and the answer, the chart and the
   table are drawn from that. The input table is redrawn only when its shape
   changes (a row added, the mode or value type switched).               */
(function () {
  'use strict';
  var SC = window.SCurve, PS = window.PSched, IM = window.SCImport, QS = window.SCPresets;
  var $ = function (id) { return document.getElementById(id); };
  var NS = 's-curve-generator';
  var MAX_ROWS = 1000, MAX_ITEMS = 30;

  var D = null, R = null, chart = null, persist = null;
  var lastReport = null;

  function blank() { return { v: 1, simple: { rows: [], items: [], grid: [] }, detailed: { rows: [], readings: [] } }; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function cssVar(n) { return getComputedStyle(document.body).getPropertyValue(n).trim(); }
  function str(v, max) { return v == null ? '' : String(v).slice(0, max || 60); }

  /* ── Reading the tables from anywhere (cache, file, link): never throws ── */
  function clean(o) {
    var d = blank();
    if (!o || typeof o !== 'object') return d;
    var s = o.simple && typeof o.simple === 'object' ? o.simple : {}, t = o.detailed && typeof o.detailed === 'object' ? o.detailed : {};
    d.simple.rows = (Array.isArray(s.rows) ? s.rows : []).slice(0, MAX_ROWS).map(function (r) { r = r || {}; return { p: str(r.p, 24), a: str(r.a, 24) }; });
    d.simple.items = (Array.isArray(s.items) ? s.items : []).slice(0, MAX_ITEMS).map(function (r) { r = r || {}; return { name: str(r.name, 60), w: str(r.w, 24) }; });
    var ni = d.simple.items.length;
    d.simple.grid = (Array.isArray(s.grid) ? s.grid : []).slice(0, MAX_ROWS).map(function (g) {
      g = g || {};
      var p = Array.isArray(g.p) ? g.p : [], a = Array.isArray(g.a) ? g.a : [], out = { p: [], a: [] };
      for (var j = 0; j < ni; j++) { out.p.push(str(p[j], 24)); out.a.push(str(a[j], 24)); }
      return out;
    });
    d.detailed.rows = (Array.isArray(t.rows) ? t.rows : []).slice(0, MAX_ROWS).map(function (r) {
      r = r || {};
      var x = { wbs: str(r.wbs, 24), name: str(r.name, 120) };
      if (r.phase) { x.phase = true; x.lvl = Math.max(0, Math.min(12, Math.floor(+r.lvl || 0))); return x; }
      ['start', 'finish', 'aStart', 'aFinish'].forEach(function (k) { x[k] = str(r[k], 24); });
      ['plan', 'prog', 'actv'].forEach(function (k) { x[k] = str(r[k], 24); });
      x.ms = !!r.ms;
      x.lvl = Math.max(0, Math.min(12, Math.floor(+r.lvl || 0)));
      return x;
    });
    d.detailed.readings = (Array.isArray(t.readings) ? t.readings : []).slice(0, MAX_ROWS).map(function (r) { r = r || {}; return { date: str(r.date, 24), pct: str(r.pct, 24) }; });
    return d;
  }

  /* ── The set-up fields ── */
  function val(id) { var el = $(id); return el ? el.value : ''; }
  function mode() { return val('mode') === 'detailed' ? 'detailed' : 'simple'; }
  function vtype() { var v = val('vtype'); return SC.TYPES.indexOf(v) >= 0 ? v : 'nominal'; }
  function period() { var p = val('period'); return mode() === 'detailed' && p === 'number' ? 'week' : (SC.PERIODS.indexOf(p) >= 0 ? p : 'week'); }
  function state() {
    return { mode: mode(), vtype: vtype(), period: period(), firstPeriod: val('firstPeriod').trim(), entry: val('entry'),
      statusDate: val('statusDate').trim(), spread: val('spread'), data: D };
  }
  // The unit Planned and Actual are both measured in.
  var PREFIX = { '$': 1, '€': 1, '£': 1, '¥': 1, 'Rp': 1, '₹': 1, 'RM': 1 };
  function unit() {
    if (vtype() !== 'nominal') return { sym: '%', pre: false, pct: true };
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

  /* ══ The set-up: what shows for each mode and value type ══════════════ */
  var VTYPE_TIP = {
    nominal: '<strong>Nominal value:</strong> an amount in the unit you pick, such as cost in dollars or hours of work, for Planned and Actual alike.',
    weighted: '<strong>Weighted task % (task % × weight):</strong> each task or work item\'s percent complete times its weight, added up to the project\'s percent complete.',
    overall: '<strong>Overall %:</strong> the whole project\'s percent complete, entered directly, as a progress report gives it.'
  };
  var SPREAD_TIP = {
    even: '<strong>Even:</strong> every day of a task gets the same share of its planned value.',
    front: '<strong>Front-loaded:</strong> most of a task\'s value early in its dates, falling to nothing at its finish.',
    back: '<strong>Back-loaded:</strong> little at a task\'s start, most of its value near its finish.',
    bell: '<strong>Bell (S):</strong> slow, then fast, then slow, so each task is an S of its own (3x² − 2x³ of the time gone).'
  };
  function syncUI() {
    var m = mode(), vt = vtype(), num = val('period') === 'number';
    $('unitField').hidden = vt !== 'nominal';
    $('unitOther').hidden = val('unit') !== 'other';
    $('firstField').hidden = m !== 'simple' || num;
    $('entryField').hidden = m !== 'simple';
    $('statusField').hidden = m !== 'detailed';
    $('spreadField').hidden = m !== 'detailed';
    var opt = $('period').querySelector('option[value="number"]');
    if (opt) opt.disabled = m === 'detailed';
    if (m === 'detailed' && num) $('period').value = 'week';
    $('vtypeTip').setAttribute('data-tip', VTYPE_TIP[vt]);
    $('spreadTip').setAttribute('data-tip', SPREAD_TIP[val('spread')] || SPREAD_TIP.even);
    $('importTools').hidden = m !== 'detailed';
    document.body.classList.toggle('sc-detailed', m === 'detailed');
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
  function renderData() {
    syncUI();
    var m = mode(), vt = vtype(), u = unit();
    $('itemsBlock').hidden = !(m === 'simple' && vt === 'weighted');
    $('readingsBlock').hidden = !(m === 'detailed' && vt === 'overall');
    var cum = val('entry') === 'cumulative';
    $('sheetTitle').hidden = !(m === 'simple' && vt === 'weighted');
    if (m === 'simple') {
      $('dataTitle').textContent = 'Planned and actual by period';
      $('addRowBtn').textContent = '+ Add period';
      $('dataNote').textContent = vt === 'weighted'
        ? 'Give each work item a weight, then its planned and actual percent complete ' + (cum ? 'to the end of each period.' : 'in each period.')
        : 'One row a period. Leave Actual blank for periods not reported yet.';
      if (vt === 'weighted') renderGrid(cum); else renderSimple(u, cum);
    } else {
      $('dataTitle').textContent = 'Work breakdown (WBS)';
      $('addRowBtn').textContent = '+ Add task';
      $('dataNote').innerHTML = 'One row a task with its planned Start and Finish. Import the Excel file the <a href="../project-scheduler/">Project Scheduler</a> downloads to fill it in.';
      renderDetailed(u, vt);
      if (vt === 'overall') renderReadings();
    }
    SharedIcon.hydrate($('dataShell'));
    SharedDate.hydrate($('dataShell'));
    countRows();
    fitHead();
  }
  // How much the table holds, beside it and in the enlarged view.
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function countRows() {
    var m = mode(), vt = vtype(), t;
    if (m === 'simple') t = vt === 'weighted' ? plural(D.simple.items.length, 'work item') + ', ' + plural(D.simple.grid.length, 'period') : plural(D.simple.rows.length, 'period');
    else {
      var ph = D.detailed.rows.filter(function (r) { return r.phase; }).length, tk = D.detailed.rows.length - ph;
      t = plural(tk, 'task') + (ph ? ' in ' + plural(ph, 'phase') : '') + (vt === 'overall' ? ', ' + plural(D.detailed.readings.length, 'reading') : '');
    }
    $('gridCount').textContent = $('gridModalCount').textContent = t;
    var n = val('projName').trim();
    $('gridModalTitle').textContent = $('dataTitle').textContent + (n ? ': ' + n : '');
  }
  // The weighted grid's second heading row sticks just under the first.
  function fitHead() {
    var r = $('sheetHead').rows[0], h = r ? r.offsetHeight : 0;
    if (h > 0) $('sheet').style.setProperty('--head1', h + 'px');
  }
  function renderSimple(u, cum) {
    var unitText = (u.pct ? '%' : u.sym) + (cum ? ', cumulative' : '');
    $('sheetHead').innerHTML = '<tr><th class="c-num" scope="col">#</th>' + th('Period', '', 'c-per') + th('Planned', unitText, 'c-val') + th('Actual', unitText, 'c-val') +
      '<th class="c-del" scope="col"><span class="sr-only">Delete</span></th></tr>';
    var rows = D.simple.rows, per = periodsForInput(rows.length);
    $('sheetBody').innerHTML = rows.map(function (r, i) {
      return '<tr data-k="' + i + '"><td class="c-num">' + (i + 1) + '</td><td class="c-per">' + perCell(per[i]) + '</td>' +
        '<td class="c-val">' + cellIn('p', i, r.p, { num: 1, label: 'Planned, ' + per[i].label }) + '</td>' +
        '<td class="c-val">' + cellIn('a', i, r.a, { num: 1, label: 'Actual, ' + per[i].label }) + '</td>' +
        '<td class="c-del">' + del('Delete ' + per[i].label, 'data-del="' + i + '"') + '</td></tr>';
    }).join('');
  }
  function renderGrid(cum) {
    var items = D.simple.items, W = items.reduce(function (s, it) { var w = SC.num(it.w); return s + (w > 0 ? w : 0); }, 0);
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
    $('sheetHead').innerHTML = h1 + h2 + '</tr>';
    var per = periodsForInput(D.simple.grid.length);
    $('sheetBody').innerHTML = D.simple.grid.map(function (g, i) {
      var cells = items.map(function (it, j) {
        var nm = it.name || 'item ' + (j + 1);
        return '<td class="c-val">' + cellIn('gp', i, g.p[j], { num: 1, c: j, label: nm + ' planned, ' + per[i].label }) + '</td>' +
          '<td class="c-val">' + cellIn('ga', i, g.a[j], { num: 1, c: j, label: nm + ' actual, ' + per[i].label }) + '</td>';
      }).join('');
      return '<tr data-k="' + i + '"><td class="c-num">' + (i + 1) + '</td><td class="c-per">' + perCell(per[i]) + '</td>' + cells +
        '<td class="c-del">' + del('Delete ' + per[i].label, 'data-del="' + i + '"') + '</td></tr>';
    }).join('');
  }
  function lvlOf(r) { return /^\d+(\.\d+)*$/.test(r.wbs || '') ? r.wbs.split('.').length - 1 : (r.lvl || 0); }
  function renderDetailed(u, vt) {
    var planHead = vt === 'nominal' ? th('Planned value', u.sym, 'c-val', 'This task\'s budget or planned amount, spread over its dates. A Project Scheduler import fills it with the task\'s cost: its Money amounts, and its Man and Machine at their unit prices.')
      : vt === 'weighted' ? th('Weight', '', 'c-val', 'The task\'s share of the project. Any numbers will do, such as cost or hours: they are scaled to add to 100%.') : '';
    var progHead = vt === 'nominal' ? th('Actual value', u.sym + ', to date', 'c-val', 'The value of work done on this task up to the status date, in the same unit as Planned value.')
      : vt === 'weighted' ? th('Complete', '%', 'c-val', 'Percent complete at the status date. A task with an Actual finish and no figure counts as 100%.') : '';
    var actHead = vt === 'overall' ? '' : th('Actual start', '', 'c-date', 'When work began. Leave it blank to use the planned Start.') + th('Actual finish', '', 'c-date', 'Leave it blank while the task is still running: its progress is then spread up to the status date.');
    $('sheetHead').innerHTML = '<tr><th class="c-num" scope="col">#</th>' + th('WBS', '', 'c-wbs', 'Work breakdown structure code: 1 is a phase, 1.1 a task under it.') + th('Task name', '', 'c-name') +
      th('Start', '', 'c-date') + th('Finish', '', 'c-date') + planHead + actHead + progHead + '<th class="c-del" scope="col"><span class="sr-only">Delete</span></th></tr>';
    $('sheetBody').innerHTML = D.detailed.rows.map(function (r, i) {
      var lv = lvlOf(r), nm = r.name || 'task ' + (i + 1);
      var head = '<td class="c-num">' + (i + 1) + '</td><td class="c-wbs">' + cellIn('wbs', i, r.wbs, { label: 'WBS of ' + nm }) + '</td>' +
        '<td class="c-name"><div class="name-cell" style="--lvl:' + lv + '">' + cellIn('name', i, r.name, { label: 'Task name, row ' + (i + 1), ph: r.phase ? 'Phase' : 'Task' }) + '</div></td>';
      if (r.phase) {
        var span = 2 + (planHead ? 1 : 0) + (actHead ? 2 : 0) + (progHead ? 1 : 0);
        return '<tr class="is-phase" data-k="' + i + '">' + head + '<td class="c-phase" colspan="' + span + '"><span class="ro">Phase: its tasks are the rows under it</span></td>' +
          '<td class="c-del">' + del('Delete ' + nm, 'data-del="' + i + '"') + '</td></tr>';
      }
      return '<tr data-k="' + i + '">' + head +
        '<td class="c-date">' + cellIn('start', i, r.start, { date: 1, label: 'Start of ' + nm, ph: 'Start' }) + '</td>' +
        '<td class="c-date">' + cellIn('finish', i, r.finish, { date: 1, label: 'Finish of ' + nm, ph: 'Finish' }) + '</td>' +
        (planHead ? '<td class="c-val">' + cellIn('plan', i, r.plan, { num: 1, label: (vt === 'nominal' ? 'Planned value of ' : 'Weight of ') + nm }) + '</td>' : '') +
        (actHead ? '<td class="c-date">' + cellIn('aStart', i, r.aStart, { date: 1, label: 'Actual start of ' + nm, ph: aStartHint(r) }) + '</td><td class="c-date">' + cellIn('aFinish', i, r.aFinish, { date: 1, label: 'Actual finish of ' + nm, ph: 'Running' }) + '</td>' : '') +
        (progHead ? '<td class="c-val">' + cellIn(vt === 'nominal' ? 'actv' : 'prog', i, vt === 'nominal' ? r.actv : r.prog, { num: 1, label: (vt === 'nominal' ? 'Actual value of ' : 'Percent complete of ') + nm }) + '</td>' : '') +
        '<td class="c-del">' + del('Delete ' + nm, 'data-del="' + i + '"') + '</td></tr>';
    }).join('');
  }
  var DATE_HINT = { start: 'Start', finish: 'Finish', aStart: 'As planned', aFinish: 'Running', date: 'Date' };
  // A blank Actual start reads as the planned Start: say so in the cell.
  function aStartHint(r) { var s = PS.parseDate(r.start); return s == null ? 'As planned' : PS.fmt(s); }
  function renderReadings() {
    $('readBody').innerHTML = D.detailed.readings.map(function (r, i) {
      return '<tr data-k="' + i + '"><td class="c-num">' + (i + 1) + '</td><td class="c-date">' + cellIn('date', i, r.date, { date: 1, label: 'Date of reading ' + (i + 1), ph: 'Date' }) + '</td>' +
        '<td class="c-val">' + cellIn('pct', i, r.pct, { num: 1, label: 'Overall complete, reading ' + (i + 1) }) + '</td>' +
        '<td class="c-del">' + del('Delete reading ' + (i + 1), 'data-delread="' + i + '"') + '</td></tr>';
    }).join('');
  }

  /* An edit in a cell: into D, then the curve again. */
  function onCell(e) {
    var el = e.target;
    if (!el.classList || !el.classList.contains('cell')) return;
    var f = el.getAttribute('data-f'), r = +el.getAttribute('data-r'), c = el.getAttribute('data-c'), v = el.value;
    var host = el.closest('tbody');
    // A day picked in a cell that held text no date could be read from: the cell's own hint comes back.
    if (el.classList.contains('is-bad')) { el.classList.remove('is-bad'); SharedDate.hint(el, DATE_HINT[f] || ''); }
    if (!host) return;
    if (host.id === 'itemsBody') {
      var it = D.simple.items[r]; if (!it) return;
      it[f] = v;
      if (f === 'name') { var h = document.querySelector('[data-item-head="' + r + '"]'); if (h) h.textContent = v || 'Item ' + (r + 1); }
      if (f === 'w') shares();
    } else if (host.id === 'readBody') {
      var rd = D.detailed.readings[r]; if (rd) rd[f] = v;
    } else if (mode() === 'simple') {
      if (vtype() === 'weighted') { var g = D.simple.grid[r]; if (g) g[f === 'gp' ? 'p' : 'a'][+c] = v; }
      else { var sr = D.simple.rows[r]; if (sr) sr[f] = v; }
    } else {
      var dr = D.detailed.rows[r]; if (!dr) return;
      dr[f] = v;
      if (f === 'wbs') { dr.lvl = lvlOf(dr); var nc = el.closest('tr').querySelector('.name-cell'); if (nc) nc.style.setProperty('--lvl', dr.lvl); }
      if (f === 'start' || f === 'finish') dr.ms = false;
      if (f === 'start') SharedDate.hint(el.closest('tr').querySelector('.cell[data-f="aStart"]'), aStartHint(dr));
    }
    refresh();
  }
  function shares() {
    var items = D.simple.items, W = items.reduce(function (s, it) { var w = SC.num(it.w); return s + (w > 0 ? w : 0); }, 0);
    items.forEach(function (it, j) {
      var el = document.querySelector('[data-share="' + j + '"]'), w = SC.num(it.w);
      if (el) el.textContent = W > 0 && w > 0 ? nf(w / W * 100, 1) : '—';
    });
  }
  function onDelete(e) {
    var b = e.target.closest('button.row-del');
    if (!b) return;
    if (b.hasAttribute('data-delitem')) {
      var j = +b.getAttribute('data-delitem');
      D.simple.items.splice(j, 1);
      D.simple.grid.forEach(function (g) { g.p.splice(j, 1); g.a.splice(j, 1); });
    } else if (b.hasAttribute('data-delread')) D.detailed.readings.splice(+b.getAttribute('data-delread'), 1);
    else {
      var i = +b.getAttribute('data-del');
      if (mode() === 'simple') (vtype() === 'weighted' ? D.simple.grid : D.simple.rows).splice(i, 1);
      else D.detailed.rows.splice(i, 1);
    }
    changed();
  }
  function nextWbs() {
    var rows = D.detailed.rows, top = 0;
    rows.forEach(function (r) { var m = /^(\d+)/.exec(r.wbs || ''); if (m) top = Math.max(top, +m[1]); });
    var last = rows[rows.length - 1];
    if (last && /^\d+(\.\d+)+$/.test(last.wbs || '')) { var p = last.wbs.split('.'); p[p.length - 1] = String(+p[p.length - 1] + 1); return p.join('.'); }
    if (last && last.phase && /^\d+$/.test(last.wbs || '')) return last.wbs + '.1';
    return String(top + 1);
  }
  function addRow() {
    if (mode() === 'simple') {
      if (vtype() === 'weighted') {
        if (D.simple.grid.length >= MAX_ROWS) return;
        var n = D.simple.items.length, g = { p: [], a: [] };
        for (var j = 0; j < n; j++) { g.p.push(''); g.a.push(''); }
        D.simple.grid.push(g);
      } else if (D.simple.rows.length < MAX_ROWS) D.simple.rows.push({ p: '', a: '' });
    } else if (D.detailed.rows.length < MAX_ROWS) {
      var w = nextWbs(), prev = D.detailed.rows[D.detailed.rows.length - 1];
      var start = '';
      if (prev && !prev.phase) { var f = PS.parseDate(prev.finish); if (f != null) start = PS.iso(f + 1); }
      D.detailed.rows.push({ wbs: w, name: '', lvl: w.split('.').length - 1, start: start, finish: '', ms: false, plan: '', aStart: '', aFinish: '', prog: '', actv: '' });
    }
    changed();
    var rows = $('sheetBody').querySelectorAll('tr');
    var last = rows[rows.length - 1], inp = last && last.querySelector(mode() === 'simple' ? '.cell.num' : '.cell[data-f="name"]');
    if (inp) inp.focus();
  }
  function addItem() {
    if (D.simple.items.length >= MAX_ITEMS) return;
    D.simple.items.push({ name: '', w: '' });
    D.simple.grid.forEach(function (g) { g.p.push(''); g.a.push(''); });
    changed();
    var c = $('itemsBody').querySelectorAll('.cell[data-f="name"]');
    if (c.length) c[c.length - 1].focus();
  }
  function addReading() {
    if (D.detailed.readings.length >= MAX_ROWS) return;
    D.detailed.readings.push({ date: val('statusDate').trim(), pct: '' });
    changed();
    var c = $('readBody').querySelectorAll('.cell[data-f="date"]');
    if (c.length) c[c.length - 1].focus();
  }
  // The shape changed: redraw the input table, save, and the curve again.
  function changed() {
    renderData();
    if (persist) persist.schedule();
    refresh();
  }

  /* ══ The answer ═══════════════════════════════════════════════════════ */
  function refresh() {
    R = SC.compute(state());
    renderVerdict();
    renderKpis();
    renderChecks();
    renderTable();
    renderAssumptions();
    drawChart();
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
        body: 'Pick a Quick Start, ' + (mode() === 'detailed' ? 'import a Project Scheduler file, ' : '') + 'or type into the table above.' });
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
    $('checks').hidden = !shown.length;
    $('checkList').innerHTML = shown.map(function (p) { return '<li class="ck-' + p.level + '">' + esc(p.msg) + '</li>'; }).join('') +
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
  function chartTitle() { var n = val('projName').trim(); return n ? 'S-curve: ' + n : 'S-curve: planned vs actual'; }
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
    var n = val('projName').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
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
    var lines = [q('S-Curve Generator, tool.adjiebrotots.com/s-curve-generator') + (val('projName').trim() ? ',' + q(val('projName').trim()) : ''), ''];
    lines.push(['Period', 'Planned (' + uu + ')', 'Actual (' + uu + ')', 'Cumulative planned (' + uu + ')', 'Cumulative actual (' + uu + ')', 'Variance (' + (u.pct ? 'percentage points' : uu) + ')'].map(q).join(','));
    R.rows.forEach(function (r) { lines.push([q(r.label), num(r.plan), num(r.act), num(r.cumPlan), num(r.cumAct), num(r.variance)].join(',')); });
    downloadBlob(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' }), fileBase() + '.csv');
  }

  /* ══ The Project Scheduler import ═════════════════════════════════════ */
  function showReport(kind, title, lines) {
    var el = $('fileReport');
    if (!kind) { el.hidden = true; el.innerHTML = ''; lastReport = null; return; }
    lastReport = { kind: kind, title: title };
    el.className = 'file-report ' + kind;
    el.innerHTML = '<div class="fr-head"><strong>' + esc(title) + '</strong>' + SharedIcon.button('close', 'Close this note', 'fr-close') + '</div>' +
      (lines && lines.length ? '<ul>' + lines.slice(0, 14).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + (lines.length > 14 ? '<li>And ' + (lines.length - 14) + ' more.</li>' : '') + '</ul>' : '');
    el.hidden = false;
  }
  function importFile(file) {
    if (!file) return;
    showReport('info', 'Reading ' + file.name + '…');
    IM.read(file).then(function (out) {
      D.detailed.rows = out.rows;
      if (out.name) $('projName').value = out.name;
      clearActive();
      changed();
      var r = out.report, lines = r.errors.concat(r.warns, r.notes);
      if (out.ownColumns && out.ownColumns.length) lines.push('Progress read from: ' + out.ownColumns.join(', ') + '.');
      showReport(r.errors.length ? 'warn' : 'ok', 'Imported ' + file.name + ': ' + out.tasks + ' task' + (out.tasks === 1 ? '' : 's') + (out.phases ? ' in ' + out.phases + ' phase' + (out.phases === 1 ? '' : 's') : '') + '.', lines);
    }).catch(function (e) {
      var v = e && e.validation;
      var lines = v ? ['Missing: ' + v.missing.join(', ') + '.'].concat(v.unknown.length ? ['Not in the template: ' + v.unknown.join(', ') + '.'] : [], ['Found: ' + (v.found.join(', ') || 'no headings') + '.'])
        : [];
      showReport('bad', v ? 'Nothing was imported from ' + file.name + '. ' + e.message.replace(/ Missing column[\s\S]*$/, '') : 'Nothing was imported from ' + file.name + '. ' + (e && e.message ? e.message : e), lines);
    });
  }
  function downloadTemplate() {
    var F = window.PSFile;
    F.writeXlsx(F.template()).then(function (b) { downloadBlob(b, 'project-schedule-template.xlsx'); });
  }

  /* ══ The control card's tabs, and the tables enlarged ══════════════════ */
  function showTab(name) {
    document.querySelectorAll('.ctrl-tab').forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-tab') === name); });
    document.querySelectorAll('.ctrl-panel').forEach(function (p) { p.classList.toggle('active', p.id === 'tab-' + name); });
    fitHead();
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

  /* ══ Quick Starts and Clear ═══════════════════════════════════════════ */
  function clearActive() { document.querySelectorAll('.quick-start-btn.active').forEach(function (b) { b.classList.remove('active'); }); }
  function setField(id, v) { var el = $(id); if (!el) return; if (el.type === 'checkbox') el.checked = !!v; else el.value = v; }
  function loadPreset(key) {
    var b = QS.build(key);
    if (!b) return;
    Object.keys(b.fields).forEach(function (k) { setField(k, b.fields[k]); });
    D = clean(b.data);
    clearActive();
    var btn = document.querySelector('.quick-start-btn[data-preset="' + key + '"]');
    if (btn) btn.classList.add('active');
    showReport(null);
    changed();
  }
  function clearTable() {
    var what = mode() === 'simple' ? (vtype() === 'weighted' ? 'the work items and periods' : 'the periods') : (vtype() === 'overall' ? 'the tasks and readings' : 'the tasks');
    if (!window.confirm('Clear ' + what + '? Save the scenario first if you want to keep it.')) return;
    if (mode() === 'simple') { if (vtype() === 'weighted') { D.simple.items = [{ name: '', w: '' }]; D.simple.grid = [{ p: [''], a: [''] }]; } else D.simple.rows = [{ p: '', a: '' }]; }
    else { D.detailed.rows = []; D.detailed.readings = []; }
    clearActive();
    showReport(null);
    changed();
  }

  /* ══ Wiring ═══════════════════════════════════════════════════════════ */
  function wire() {
    [['mode', 'Input mode'], ['vtype', 'Value type'], ['entry', 'Values entered as']].forEach(function (p) {
      // The value type's button says it in words; the cross in Task % × weight is kept for its tip and the list.
      SharedSeg.fromSelect($(p[0]), { labelOf: function (o) { return o.value === 'weighted' ? 'Weighted task %' : o.textContent; }, ariaLabel: p[1], className: 'sc-seg' });
    });
    ['mode', 'vtype', 'unit', 'period', 'entry', 'spread'].forEach(function (id) { $(id).addEventListener('change', function () { clearActive(); changed(); }); });
    ['unitOther', 'firstPeriod', 'statusDate'].forEach(function (id) {
      $(id).addEventListener('input', function () { clearActive(); if (id === 'firstPeriod' || id === 'unitOther') renderData(); refresh(); });
    });
    $('projName').addEventListener('input', function () { $('chartTitle').textContent = chartTitle(); countRows(); });
    $('showBars').addEventListener('change', drawChart);
    ['sheetBody', 'itemsBody', 'readBody'].forEach(function (id) {
      $(id).addEventListener('input', function (e) { clearActive(); onCell(e); });
      $(id).addEventListener('click', onDelete);
      $(id).addEventListener('focusout', function (e) { var t = e.target; if (t.classList && t.classList.contains('num')) { var g = groupNum(t.value); if (g !== t.value) t.value = g; } });
    });
    // The two tabs of the control card.
    document.querySelectorAll('.ctrl-tab').forEach(function (tab) {
      tab.addEventListener('click', function () { showTab(tab.getAttribute('data-tab')); });
    });
    $('gridExpandBtn').addEventListener('click', openGrid);
    $('gridCloseBtn').addEventListener('click', closeGrid);
    $('gridDoneBtn').addEventListener('click', closeGrid);
    $('gridModal').addEventListener('click', function (e) { if (e.target === $('gridModal')) closeGrid(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('gridModal').hidden) { e.preventDefault(); closeGrid(); } });
    $('addRowBtn').addEventListener('click', addRow);
    $('addItemBtn').addEventListener('click', addItem);
    $('addReadBtn').addEventListener('click', addReading);
    $('clearBtn').addEventListener('click', clearTable);
    document.querySelectorAll('.quick-start-btn[data-preset]').forEach(function (b) { b.addEventListener('click', function () { loadPreset(b.getAttribute('data-preset')); }); });
    $('importBtn').addEventListener('click', function () { $('fileInput').click(); });
    $('fileInput').addEventListener('change', function () { var f = this.files && this.files[0]; this.value = ''; importFile(f); });
    $('templateBtn').addEventListener('click', downloadTemplate);
    $('fileReport').addEventListener('click', function (e) { if (e.target.closest('.fr-close')) showReport(null); });
    // A file dropped on the table, in Detailed mode.
    $('dataCard').addEventListener('dragover', function (e) { if (mode() === 'detailed') { e.preventDefault(); this.classList.add('is-drop'); } });
    $('dataCard').addEventListener('dragleave', function () { this.classList.remove('is-drop'); });
    $('dataCard').addEventListener('drop', function (e) {
      this.classList.remove('is-drop');
      if (mode() !== 'detailed') return;
      e.preventDefault();
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) importFile(f);
    });
    $('svgBtn').addEventListener('click', chartSvg);
    $('pngBtn').addEventListener('click', exportPng);
    $('copyBtn').addEventListener('click', function () { var b = this; SharedShare.copyImage(function () { return chartPng(); }, b); });
    $('resetZoomBtn').addEventListener('click', function () { if (chart) chart.resetZoom(); });
    $('csvBtn').addEventListener('click', exportCsv);
    $('chartCanvas').addEventListener('mouseleave', function () { $('hoverBox').textContent = 'Hover the chart to read each period.'; });
    new MutationObserver(function () { if (R) drawChart(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  function init() {
    wire();
    var first = QS.build('building');
    Object.keys(first.fields).forEach(function (k) { setField(k, first.fields[k]); });
    D = clean(first.data);
    document.querySelector('.quick-start-btn[data-preset="building"]').classList.add('active');
    persist = Persist.init(NS, {
      extra: { save: function () { return D; }, restore: function (o) { D = clean(o); clearActive(); } },
      onRestore: function () { showReport(null); renderData(); refresh(); }
    });
    if (window.SharedScenario) SharedScenario.mount('.quick-start-row', { tool: NS, persist: persist });
    SharedFold.attach($('tableCard'), { key: NS + '-table', bodies: ['.table-wrap'], open: true });
    renderData();
    refresh();
  }
  init();

  // For the audit and the tour.
  window.SCApp = {
    data: function () { return D; }, result: function () { return R; }, state: state, preset: loadPreset,
    load: function (d) { D = clean(d); changed(); }, importFile: importFile, chartPng: chartPng, tab: showTab, enlarge: openGrid, shrink: closeGrid
  };
})();
