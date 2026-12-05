/* S-Curve Generator: the Quick Start examples.

   Each sets the curve's own fields (by their ids) and the project (a project
   in the shared project schedule template, the one the Gantt Chart Maker and
   the Project Schedule Network Diagram Maker draw). The three examples once typed in by
   period keep their figures and become tasks (periodsToProject). They open
   from the page's defaults, never from what is on screen. Keys are kept from
   before the redesign, since saved state names them.

   rowsToProject() also turns the WBS rows of the old Detailed mode into a
   project, which is how state saved before the redesign opens (script.js).
   Loaded as window.SCPresets, or in Node through module.exports.          */
(function (global) {
  'use strict';
  var req = typeof require === 'function' ? require : null;
  function I() { return global.SCImport || (req ? req('./import.js') : null); }
  function Q() { return global.PSPresets || (req ? req('../project-kit/presets.js') : null); }
  function E() { return global.PSched || (req ? req('../project-kit/engine.js') : null); }
  function C() { return global.SCurve || (req ? req('./sc-engine.js') : null); }

  var DEFAULTS = { vtype: 'nominal', unit: '$', unitOther: '', statusDate: '', spread: 'even', scaleSel: 'week' };

  function rows(p, a) { return p.map(function (v, i) { return { p: v == null ? '' : String(v), a: a[i] == null ? '' : String(a[i]) }; }); }
  // A weighted grid: plan[item][period] and act[item][period], per period.
  function grid(n, plan, act) {
    var out = [];
    for (var r = 0; r < n; r++) out.push({ p: plan.map(function (it) { return it[r] == null ? '' : String(it[r]); }), a: act.map(function (it) { return it[r] == null ? '' : String(it[r]); }) });
    return out;
  }
  function task(wbs, name, start, finish, plan, aStart, aFinish, actv, prog) {
    return { wbs: wbs, name: name, lvl: wbs.split('.').length - 1, start: start, finish: finish, ms: start === finish && plan === '0',
      plan: plan, aStart: aStart || '', aFinish: aFinish || '', prog: prog || '', actv: actv || '' };
  }
  function phase(wbs, name) { return { wbs: wbs, name: name, phase: true, lvl: 0 }; }

  /* WBS rows ({ wbs, name, lvl, start, finish, ms, phase, plan, aStart, aFinish,
     prog, actv }, every value a string as typed) as a project. Each task keeps
     its dates; its planned value becomes an amount of one Money resource
     (Budget, or Weight when the values were weights), so the engine costs it
     at exactly that; its progress becomes its % complete: prog as it is, or
     an actual value as a share of its planned value. */
  function rowsToProject(name, list, vtype) {
    var PS = E(), num = function (v) { var n = v == null || String(v).trim() === '' ? null : PS.parseAmount(String(v).replace(/%$/, '')); return n == null || isNaN(n) ? null : n; };
    var id = 1, p = { v: 2, name: String(name || '').slice(0, 80), start: '', rows: [], links: [], res: [], nextId: 1 };
    var anyPlan = vtype !== 'overall' && list.some(function (r) { return r && !r.phase && num(r.plan) > 0; });
    var res = anyPlan ? { id: id++, name: vtype === 'weighted' ? 'Weight' : 'Budget', type: 'money', cap: null, from: '', to: '' } : null;
    if (res) p.res.push(res);
    (list || []).forEach(function (r) {
      if (!r) return;
      var lvl = Math.max(0, Math.min(12, Math.floor(+r.lvl || 0)));
      var row = { id: id++, lvl: lvl, name: String(r.name || '').slice(0, 120), start: '', finish: '', deadline: '', dur: null, ms: false, asg: [], col: false };
      if (!r.phase) {
        var s = r.start ? PS.parseDate(r.start) : null, f = r.finish ? PS.parseDate(r.finish) : null;
        if (s == null) s = f; if (f == null) f = s;
        if (s != null && f != null && f < s) { var t = s; s = f; f = t; }
        if (s != null) row.start = PS.iso(s);
        if (r.ms || (s != null && s === f && num(r.plan) === 0)) { row.ms = true; row.dur = 0; row.finish = row.start; }
        else if (f != null) row.finish = PS.iso(f);
        var plan = num(r.plan);
        if (res && plan > 0) row.asg.push({ r: res.id, q: plan });
        var pct = num(r.prog), actv = num(r.actv);
        if (vtype === 'nominal' && actv != null && plan > 0) pct = actv / plan * 100;
        if (vtype === 'overall') pct = null;
        if (pct != null) row.pct = Math.round(Math.max(0, Math.min(100, pct)) * 100) / 100;
        var as = r.aStart ? PS.parseDate(r.aStart) : null, af = r.aFinish ? PS.parseDate(r.aFinish) : null;
        if (as != null) row.aStart = PS.iso(as);
        if (af != null) row.aFinish = PS.iso(af);
      }
      p.rows.push(row);
    });
    // A row with rows indented under it is a phase: the outline gives it no dates of its own.
    p.nextId = id;
    return p;
  }

  /* Periods typed in, as a project (the Table is the curve's only input now).
     Before, a curve could also be typed period by period: a planned and an
     actual figure a period (simple.rows), or work items with weights and a
     percent of each a period (simple.items, simple.grid). State saved that
     way (the cache, a file, a Share or AI link) opens as tasks in the Table
     that draw the same curve at the end of every period:
       - each period's planned value is one task over that period's dates,
         costed at that value (a Money resource: Budget for amounts, Weight
         for percent), so whatever the spread it lands in that period;
       - the work done is the plan's value taken in order: where a period's
         actual runs into the next task, the task is split there, and each
         piece done is 100% complete with the dates of the period it was done
         in. A piece not done yet is left at 0;
       - work items each become a phase of their own, weighted by their
         share of the weights.
     o: { period, firstPeriod, entry, measure ('nominal' or '%') }. The status
     date is the end of the last period with an actual, as the actual line
     stopped there. Numbered periods become weeks from this week's Monday.  */
  function periodsToProject(name, simple, o) {
    var PS = E(), SC = C();
    o = o || {}; simple = simple || {};
    var kind = SC.PERIODS.indexOf(o.period) >= 0 ? o.period : 'week';
    var first = kind === 'number' ? null : PS.parseDate(String(o.firstPeriod || ''));
    if (kind === 'number') kind = 'week';
    if (first == null) { var t = PS.today(); first = t - ((PS.ymd(t).w + 6) % 7); }
    if (kind === 'month') { var f = PS.ymd(first); first = PS.dayOf(f.y, f.m, 1); }
    var cum = o.entry === 'cumulative', pct = o.measure !== 'nominal';
    var num = function (v) { var n = SC.num(v); return n == null || !isFinite(n) ? null : n; };
    var rows = Array.isArray(simple.rows) ? simple.rows : [], items = Array.isArray(simple.items) ? simple.items : [], grid = Array.isArray(simple.grid) ? simple.grid : [];
    var streams = [], n;
    if (items.length && grid.length) {
      var W = items.reduce(function (s, it) { var w = num(it && it.w); return s + (w > 0 ? w : 0); }, 0);
      n = grid.length;
      items.forEach(function (it, j) {
        var w = num(it && it.w);
        if (!(w > 0) || !(W > 0)) return;
        streams.push({ name: String(it.name || 'Item ' + (j + 1)).slice(0, 120), k: w / W,
          p: grid.map(function (g) { return g && g.p ? g.p[j] : null; }), a: grid.map(function (g) { return g && g.a ? g.a[j] : null; }) });
      });
      pct = true;
    } else {
      n = rows.length;
      streams.push({ name: '', k: 1, p: rows.map(function (r) { return r && r.p; }), a: rows.map(function (r) { return r && r.a; }) });
    }
    n = Math.min(n, 1000);
    var per = SC.makePeriods(kind, first, n), lastAct = -1, EPS = 1e-9;
    var id = 1, res = { id: id++, name: pct ? 'Weight' : 'Budget', type: 'money', cap: null, from: '', to: '' };
    var p = { v: 2, name: String(name || '').slice(0, 80), start: PS.iso(first), rows: [], links: [], res: [res], nextId: 1 };
    var nice = function (v) { return Math.round(v * 1e6) / 1e6; };
    streams.forEach(function (s) {
      // Running totals, never falling back.
      var rp = 0, ra = 0, P = [], A = [], last = -1;
      for (var i = 0; i < n; i++) {
        var pv = num(s.p[i]), av = num(s.a[i]);
        if (pv != null) rp = Math.max(rp, cum ? pv : rp + pv);
        if (av != null) { ra = Math.max(ra, cum ? av : ra + av); last = i; if (i > lastAct) lastAct = i; }
        P.push(rp * s.k); A.push(ra * s.k);
      }
      var total = n ? P[n - 1] : 0, done = last >= 0 ? A[last] : 0;
      // The plan's value cut where a period's plan ends and where a period's work done ends.
      var cuts = [0].concat(P, A.slice(0, last + 1).filter(function (v) { return v < total; })).sort(function (a, b) { return a - b; });
      var segs = [];
      for (var c = 1; c < cuts.length; c++) {
        var lo = cuts[c - 1], hi = cuts[c];
        if (hi - lo <= EPS) continue;
        var pi = 0, ak = -1;
        while (pi < n - 1 && P[pi] < hi - EPS) pi++;
        if (hi <= done + EPS) { ak = 0; while (ak < last && A[ak] < hi - EPS) ak++; }
        segs.push({ i: pi, k: ak, v: hi - lo });
      }
      if (!segs.length) return;
      if (s.name) p.rows.push({ id: id++, lvl: 0, name: s.name, start: '', finish: '', deadline: '', dur: null, ms: false, asg: [], col: false });
      var many = {};
      segs.forEach(function (g) { many[g.i] = (many[g.i] || 0) + 1; });
      var lab = function (q) { return q.label.replace(/,.*$/, ''); };
      segs.forEach(function (g) {
        var q = per[g.i], nm = lab(q);
        // A period's plan in pieces: each named for when its work was done.
        if (many[g.i] > 1) nm += g.k >= 0 ? ' (done in ' + lab(per[g.k]) + ')' : ' (to do)';
        var row = { id: id++, lvl: s.name ? 1 : 0, name: nm, start: PS.iso(q.start), finish: PS.iso(q.end), deadline: '', dur: null, ms: false,
          asg: [{ r: res.id, q: nice(g.v) }], col: false };
        if (g.k >= 0) { row.pct = 100; row.aStart = PS.iso(per[g.k].start); row.aFinish = PS.iso(per[g.k].end); }
        p.rows.push(row);
      });
    });
    p.nextId = id;
    return { project: p, statusDate: lastAct >= 0 ? PS.iso(per[lastAct].end) : '', scale: kind, vtype: pct ? 'weighted' : 'nominal' };
  }

  var LIST = {
    building: function () {
      return {
        fields: { mode: 'simple', vtype: 'nominal', unit: '$', period: 'month', firstPeriod: '2027-01-01', entry: 'period' },
        name: 'Warehouse build',
        simple: { rows: rows(
          [60000, 110000, 180000, 250000, 300000, 320000, 310000, 280000, 220000, 160000, 100000, 60000],
          [45000, 95000, 150000, 230000, 270000, 300000, 290000]) }
      };
    },
    software: function () {
      var _ = null;
      return {
        fields: { mode: 'simple', vtype: 'weighted', period: 'week', firstPeriod: '2027-02-01', entry: 'period' },
        name: 'Mobile app release',
        simple: {
          items: [{ name: 'Design', w: '15' }, { name: 'Backend', w: '35' }, { name: 'Frontend', w: '30' }, { name: 'Testing', w: '20' }],
          grid: grid(10, [
            [40, 40, 20],
            [_, 10, 15, 15, 15, 15, 15, 15],
            [_, _, _, 10, 15, 15, 20, 20, 20],
            [_, _, _, _, _, _, 10, 20, 30, 40]
          ], [
            [30, 40, 30, 0, 0, 0],
            [0, 5, 10, 15, 15, 20],
            [0, 0, 0, 5, 10, 15],
            [0, 0, 0, 0, 0, 0]
          ])
        }
      };
    },
    report: function () {
      return {
        fields: { mode: 'simple', vtype: 'overall', period: 'week', firstPeriod: '2027-03-01', entry: 'cumulative' },
        name: 'Substation upgrade',
        simple: { rows: rows([2, 5, 9, 14, 20, 27, 35, 44, 53, 62, 70, 78, 85, 91, 96, 100], [1, 4, 8, 12, 17, 23, 30, 37, 45]) }
      };
    },
    // A schedule with a budget a task and its progress to a status date.
    fitout: function () {
      return {
        fields: { mode: 'detailed', vtype: 'nominal', unit: '$', scaleSel: 'week', statusDate: '2027-04-23', spread: 'bell' },
        project: rowsToProject('Office fit-out, level 3', [
          phase('1', 'Design'),
          task('1.1', 'Survey and brief', '2027-03-01', '2027-03-12', '18000', '2027-03-01', '2027-03-12', '', '100'),
          task('1.2', 'Layout and approvals', '2027-03-15', '2027-03-26', '24000', '2027-03-15', '2027-03-31', '', '100'),
          phase('2', 'Build'),
          task('2.1', 'Strip-out', '2027-03-29', '2027-04-09', '30000', '2027-04-01', '2027-04-14', '', '100'),
          task('2.2', 'Partitions and ceilings', '2027-04-12', '2027-05-07', '120000', '2027-04-15', '', '', '30'),
          task('2.3', 'Electrical and data', '2027-04-19', '2027-05-14', '85000', '2027-04-22', '', '', '10'),
          task('2.4', 'Mechanical (HVAC)', '2027-04-26', '2027-05-21', '95000'),
          phase('3', 'Finish'),
          task('3.1', 'Flooring and painting', '2027-05-17', '2027-06-04', '60000'),
          task('3.2', 'Furniture and fit', '2027-06-07', '2027-06-18', '75000'),
          task('3.3', 'Handover', '2027-06-21', '2027-06-21', '0')
        ], 'nominal')
      };
    },
    // The house build the Gantt Chart Maker opens with, with progress to 10 May 2027.
    house: function () {
      var q = Q();
      if (!q) return null;
      var p = q.build('house'), PS = E(), ol = PS.outline(p.rows);
      var done = {
        '1.1': ['2027-03-01', '2027-03-16', 100], '1.2': ['2027-03-17', '2027-04-09', 100], '1.3': ['2027-04-09', '2027-04-09', 100],
        '2.1': ['2027-04-12', '2027-04-14', 100], '2.2': ['2027-04-15', '2027-04-26', 100], '2.3': ['2027-04-27', '2027-04-28', 100],
        '3.1': ['2027-05-05', '', 40]
      };
      p.rows.forEach(function (r, i) {
        var d = done[ol.code[i]];
        if (!d) return;
        r.aStart = d[0]; if (d[1]) r.aFinish = d[1]; r.pct = d[2];
      });
      return { fields: { mode: 'detailed', vtype: 'weighted', scaleSel: 'week', statusDate: '2027-05-10', spread: 'even' }, project: p };
    }
  };

  // The curve's fields the page still has: the Periods ones (mode, period, firstPeriod, entry) only shape a conversion.
  var KEEP = ['vtype', 'unit', 'unitOther', 'statusDate', 'spread', 'scaleSel'];
  function build(key) {
    var f = LIST[key];
    if (!f) return null;
    var o = f();
    if (!o) return null;
    var fields = {}, project = o.project || null;
    Object.keys(DEFAULTS).forEach(function (k) { fields[k] = DEFAULTS[k]; });
    Object.keys(o.fields).forEach(function (k) { if (KEEP.indexOf(k) >= 0) fields[k] = o.fields[k]; });
    // An example typed in by period, as before, opens as its tasks in the Table.
    if (!project && o.simple) {
      var cv = periodsToProject(o.name, o.simple, { period: o.fields.period, firstPeriod: o.fields.firstPeriod, entry: o.fields.entry,
        measure: o.fields.vtype === 'nominal' ? 'nominal' : '%' });
      project = cv.project;
      fields.vtype = cv.vtype; fields.scaleSel = cv.scale; fields.statusDate = cv.statusDate;
    }
    return { fields: fields, name: o.name || (project && project.name) || '', project: project };
  }
  // A preset as the engine takes it (the audit's way in), through the same path the page takes (SCImport.fromProject).
  function state(key) {
    var b = build(key);
    if (!b) return null;
    var s = { mode: 'detailed' };
    Object.keys(b.fields).forEach(function (k) { s[k] = b.fields[k]; });
    s.period = s.scaleSel;
    s.data = { v: 1, simple: { rows: [], items: [], grid: [] }, detailed: { rows: I().fromProject(b.project).rows, readings: [] } };
    return s;
  }

  // An example typed in by period, as its figures were (the audit checks its Table draws the same curve).
  function periodState(key) {
    var f = LIST[key], o = f && f();
    if (!o || !o.simple) return null;
    var s = { mode: 'simple' };
    Object.keys(o.fields).forEach(function (k) { s[k] = o.fields[k]; });
    s.data = { v: 1, simple: o.simple, detailed: { rows: [], readings: [] } };
    return s;
  }

  var api = { DEFAULTS: DEFAULTS, keys: Object.keys(LIST), build: build, state: state, periodState: periodState, rowsToProject: rowsToProject, periodsToProject: periodsToProject };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.SCPresets = api;
})(typeof window !== 'undefined' ? window : globalThis);
