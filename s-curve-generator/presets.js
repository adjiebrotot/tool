/* S-Curve Generator: the Quick Start examples.

   Each sets the curve's own fields (by their ids) and, by its Source, either
   the project (Schedule: a project in the shared project schedule template,
   the one the Gantt Chart Maker and the PM Network Diagram Maker draw) or the
   period tables (Periods). A Periods example leaves the project alone. They
   open from the page's defaults, never from what is on screen. Keys are kept
   from before the redesign, since saved state names them.

   rowsToProject() also turns the WBS rows of the old Detailed mode into a
   project, which is how state saved before the redesign opens (script.js).
   Loaded as window.SCPresets, or in Node through module.exports.          */
(function (global) {
  'use strict';
  var req = typeof require === 'function' ? require : null;
  function I() { return global.SCImport || (req ? req('./import.js') : null); }
  function Q() { return global.PSPresets || (req ? req('../project-kit/presets.js') : null); }
  function E() { return global.PSched || (req ? req('../project-kit/engine.js') : null); }

  var DEFAULTS = { mode: 'detailed', vtype: 'nominal', unit: '$', unitOther: '', period: 'week', firstPeriod: '',
    entry: 'period', statusDate: '', spread: 'even', scaleSel: 'week' };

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

  function build(key) {
    var f = LIST[key];
    if (!f) return null;
    var o = f();
    if (!o) return null;
    var fields = {};
    Object.keys(DEFAULTS).forEach(function (k) { fields[k] = DEFAULTS[k]; });
    Object.keys(o.fields).forEach(function (k) { fields[k] = o.fields[k]; });
    return { fields: fields, name: o.name || (o.project && o.project.name) || '', project: o.project || null,
      simple: { rows: (o.simple && o.simple.rows) || [], items: (o.simple && o.simple.items) || [], grid: (o.simple && o.simple.grid) || [] }, readings: [] };
  }
  // A preset as the engine takes it (the audit's way in): a schedule is read
  // through the same path the page takes (SCImport.fromProject).
  function state(key) {
    var b = build(key);
    if (!b) return null;
    var s = {};
    Object.keys(b.fields).forEach(function (k) { s[k] = b.fields[k]; });
    if (s.mode === 'detailed') s.period = s.scaleSel;
    s.data = { v: 1, simple: b.simple, detailed: { rows: b.project ? I().fromProject(b.project).rows : [], readings: b.readings } };
    return s;
  }

  var api = { DEFAULTS: DEFAULTS, keys: Object.keys(LIST), build: build, state: state, rowsToProject: rowsToProject };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.SCPresets = api;
})(typeof window !== 'undefined' ? window : globalThis);
