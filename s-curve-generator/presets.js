/* S-Curve Generator: the Quick Start examples.

   Each sets the set-up fields (by their ids) and the table, and opens from
   the page's defaults, never from what is on screen. The last one is the
   Project Scheduler's own house build, read through the same path an
   imported file takes (SCImport.fromProject), so it changes with it.
   Loaded as window.SCPresets, or in Node through module.exports.          */
(function (global) {
  'use strict';
  var req = typeof require === 'function' ? require : null;
  function I() { return global.SCImport || (req ? req('./import.js') : null); }
  function Q() { return global.PSPresets || (req ? req('../project-scheduler/presets.js') : null); }

  var DEFAULTS = { projName: '', mode: 'simple', vtype: 'nominal', unit: '$', unitOther: '', period: 'week', firstPeriod: '',
    entry: 'period', statusDate: '', spread: 'even' };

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

  var LIST = {
    building: function () {
      return {
        fields: { projName: 'Warehouse build', mode: 'simple', vtype: 'nominal', unit: '$', period: 'month', firstPeriod: '2027-01-01', entry: 'period' },
        simple: { rows: rows(
          [60000, 110000, 180000, 250000, 300000, 320000, 310000, 280000, 220000, 160000, 100000, 60000],
          [45000, 95000, 150000, 230000, 270000, 300000, 290000]) }
      };
    },
    software: function () {
      var _ = null;
      return {
        fields: { projName: 'Mobile app release', mode: 'simple', vtype: 'weighted', period: 'week', firstPeriod: '2027-02-01', entry: 'period' },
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
        fields: { projName: 'Substation upgrade', mode: 'simple', vtype: 'overall', period: 'week', firstPeriod: '2027-03-01', entry: 'cumulative' },
        simple: { rows: rows([2, 5, 9, 14, 20, 27, 35, 44, 53, 62, 70, 78, 85, 91, 96, 100], [1, 4, 8, 12, 17, 23, 30, 37, 45]) }
      };
    },
    fitout: function () {
      return {
        fields: { projName: 'Office fit-out, level 3', mode: 'detailed', vtype: 'nominal', unit: '$', period: 'week', statusDate: '2027-04-23', spread: 'bell' },
        detailed: { rows: [
          phase('1', 'Design'),
          task('1.1', 'Survey and brief', '2027-03-01', '2027-03-12', '18000', '2027-03-01', '2027-03-12', '18000'),
          task('1.2', 'Layout and approvals', '2027-03-15', '2027-03-26', '24000', '2027-03-15', '2027-03-31', '26000'),
          phase('2', 'Build'),
          task('2.1', 'Strip-out', '2027-03-29', '2027-04-09', '30000', '2027-04-01', '2027-04-14', '31000'),
          task('2.2', 'Partitions and ceilings', '2027-04-12', '2027-05-07', '120000', '2027-04-15', '', '38000'),
          task('2.3', 'Electrical and data', '2027-04-19', '2027-05-14', '85000', '2027-04-22', '', '9000'),
          task('2.4', 'Mechanical (HVAC)', '2027-04-26', '2027-05-21', '95000'),
          phase('3', 'Finish'),
          task('3.1', 'Flooring and painting', '2027-05-17', '2027-06-04', '60000'),
          task('3.2', 'Furniture and fit', '2027-06-07', '2027-06-18', '75000'),
          task('3.3', 'Handover', '2027-06-21', '2027-06-21', '0')
        ], readings: [] }
      };
    },
    // The Project Scheduler's house build, with progress to 10 May 2027.
    house: function () {
      var q = Q(), im = I();
      if (!q || !im) return null;
      var p = q.build('house'), out = im.fromProject(p);
      var done = {
        '1.1': ['2027-03-01', '2027-03-16', '100'], '1.2': ['2027-03-17', '2027-04-09', '100'], '1.3': ['2027-04-09', '2027-04-09', '100'],
        '2.1': ['2027-04-12', '2027-04-14', '100'], '2.2': ['2027-04-15', '2027-04-26', '100'], '2.3': ['2027-04-27', '2027-04-28', '100'],
        '3.1': ['2027-05-05', '', '40']
      };
      out.rows.forEach(function (r) {
        var d = done[r.wbs];
        if (!d || r.phase) return;
        r.aStart = d[0]; r.aFinish = d[1]; r.prog = d[2];
      });
      return {
        fields: { projName: p.name, mode: 'detailed', vtype: 'weighted', period: 'week', statusDate: '2027-05-10', spread: 'even' },
        detailed: { rows: out.rows, readings: [] }
      };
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
    return { fields: fields, data: { v: 1, simple: { rows: (o.simple && o.simple.rows) || [], items: (o.simple && o.simple.items) || [], grid: (o.simple && o.simple.grid) || [] },
      detailed: { rows: (o.detailed && o.detailed.rows) || [], readings: (o.detailed && o.detailed.readings) || [] } } };
  }
  // A preset as the engine takes it.
  function state(key) {
    var b = build(key);
    if (!b) return null;
    var s = {};
    Object.keys(b.fields).forEach(function (k) { s[k] = b.fields[k]; });
    s.data = b.data;
    return s;
  }

  var api = { DEFAULTS: DEFAULTS, keys: Object.keys(LIST), build: build, state: state };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.SCPresets = api;
})(typeof window !== 'undefined' ? window : globalThis);
