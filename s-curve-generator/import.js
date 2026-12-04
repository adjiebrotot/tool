/* S-Curve Generator: a project, from the shared project schedule template, as the curve's rows.

   Nothing about the Project Scheduler's file is written here. The sheet to
   read, its heading row, the headings and the columns a schedule needs all
   come from ../project-kit/template.js (PSTemplate), and the rows are
   read and scheduled by the Project Scheduler's own reader and engine
   (PSFile.fromWorkbook, PSched.schedule). So a file the Project Scheduler
   downloads opens here as it is, and a change to its template reaches this
   page with no change to this file.

   A sheet that does not hold the template's required columns is refused
   with a message naming each missing column and each heading the template
   does not know. Columns of this tool's own (Planned value or Weight, Actual
   start, Actual finish, Actual value) may sit beside the template's, so a
   schedule with progress typed into it opens in one go. % complete is the
   template's own column, which the Project Scheduler writes and reads too.

   Each task comes in with its scheduled start and finish and its % complete,
   as the Project Scheduler works them out. Its planned value is its cost, as
   the Project Scheduler works it out (PSched.schedule): its Money amounts
   (Budget[5000]) plus each Man or Machine amount a day times its days times
   that resource's Unit price, when the file has any cost; otherwise a weight
   is its length in days. Phases come in as headings. Loaded as window.SCImport, or
   in Node through module.exports.                                          */
(function (global) {
  'use strict';
  var req = typeof require === 'function' ? require : null;
  var T = global.PSTemplate || (req ? req('../project-kit/template.js') : null);
  var PS = global.PSched || (req ? req('../project-kit/engine.js') : null);
  var F = global.PSFile || (req ? req('../project-kit/fileio.js') : null);

  // This tool's own progress columns, which may sit beside the template's.
  // % complete is not one: it is the template's (key pct), read by the Project Scheduler's reader.
  var OWN = [
    ['plan', /^(planned value|planned cost|budget|budgeted cost|planned|weight|weighting|weight \(%\)|bobot)$/, 'Planned value or Weight'],
    ['aStart', /^(actual start|actual start date|started|started on)$/, 'Actual start'],
    ['aFinish', /^(actual finish|actual finish date|actual end|finished|finished on|completed on)$/, 'Actual finish'],
    ['actv', /^(actual value|actual cost|earned value|ev|actual amount)$/, 'Actual value']
  ];
  function blank(v) { return v == null || (typeof v === 'string' && !v.trim()); }
  function rowBlank(r) { return !r || r.every(blank); }

  function dateText(v) {
    if (blank(v)) return '';
    var d = typeof v === 'number' ? (v > 2000 && v < 120000 ? PS.fromExcelSerial(v) : null) : PS.parseDate(v instanceof Date ? v : String(v).trim(), { serial: true });
    return d == null ? String(v).trim() : PS.iso(d);
  }
  function numText(v) {
    if (blank(v)) return '';
    if (typeof v === 'number') return String(Math.round(v * 1e6) / 1e6);
    return String(v).trim();
  }

  /* A project as the three project tools hold it, as this tool's rows. Each
     task's cost is the engine's (x.cost): its Money amounts, and its Man and
     Machine at their unit prices, so a file weighs its tasks here exactly as
     the Project Scheduler weighs them in a phase's % complete. own[i].prog,
     when given, stands in for the task's own % complete. A task's Actual
     start and finish are its own (the template's columns) unless own[i] has
     them, and its actual value is its % complete of its planned value: the
     value of the work done, earned as it goes. */
  function fromProject(project, own) {
    var S = PS.schedule(project, { projectStart: project.start ? PS.parseDate(project.start) : null });
    var anyCost = S.rows.some(function (x) { return !x.isParent && x.cost > 0; });
    var ownPlan = !!(own && own.some(function (o) { return o && !blank(o.plan); }));
    var rows = S.rows.map(function (x, i) {
      var o = (own && own[i]) || {};
      if (x.isParent) return { wbs: x.code, name: x.name, phase: true, lvl: x.level };
      var s = PS.startShown(x), f = PS.finishShown(x);
      var plan = ownPlan ? numText(o.plan) : anyCost ? numText(x.cost || 0) : String(x.D > 0 ? x.D : 0);
      var prog = !blank(o.prog) ? numText(o.prog) : x.pctIn == null ? '' : numText(x.pctIn);
      var actv = !blank(o.actv) ? numText(o.actv) : prog === '' || plan === '' ? '' : numText(PS.parseAmount(plan) * (+prog) / 100);
      return { wbs: x.code, name: x.name, lvl: x.level, start: s == null ? '' : PS.iso(s), finish: f == null ? '' : PS.iso(f), ms: x.D === 0,
        plan: plan, aStart: !blank(o.aStart) ? dateText(o.aStart) : x.aStart == null ? '' : PS.iso(x.aStart),
        aFinish: !blank(o.aFinish) ? dateText(o.aFinish) : x.aFinish == null ? '' : PS.iso(x.aFinish), prog: prog, actv: actv };
    });
    var problems = S.problems.filter(function (p) { return p.level !== 'warn'; }).map(function (p) { return p.msg; });
    return { rows: rows, planFrom: ownPlan ? 'column' : anyCost ? 'money' : 'days', tasks: S.acts.length, phases: S.rows.length - S.acts.length,
      start: S.acts.length ? S.start : null, finish: S.acts.length ? S.finish - 1 : null, problems: problems };
  }

  /* A workbook read by SheetJS (X its library, wb the workbook). Returns
     { rows, name, report: { errors, warns, notes }, planFrom, tasks, phases },
     or throws an Error whose message says what does not match. */
  function fromWorkbook(X, wb, fileName) {
    var names = wb.SheetNames || [], act = T.sheet('activities');
    var actName = T.findSheet(names, 'activities');
    var ws = wb.Sheets[actName || names[0]];
    if (!ws) throw new Error('The workbook has no sheets.');
    var all = X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: true });
    var hi = T.headerIndex(all, 'activities'), head = all[hi] || [];
    var v = T.validate(head, 'activities');
    if (!v.ok) {
      var err = new Error((actName ? '' : 'There is no ' + act.name + ' sheet, so the first sheet, "' + names[0] + '", was read. ') + v.message);
      err.validation = v;
      throw err;
    }
    // This tool's own columns, from the same heading row.
    var map = {}, used = {};
    head.forEach(function (h, j) {
      var n = T.norm(h);
      for (var k = 0; k < OWN.length; k++) if (map[OWN[k][0]] == null && OWN[k][1].test(n)) { map[OWN[k][0]] = j; used[String(h).trim()] = 1; return; }
    });
    var own = [];
    for (var i = hi + 1; i < all.length; i++) {
      var r = all[i];
      if (rowBlank(r)) break;          // the table ends at its first blank row, as the Project Scheduler reads it
      var o = {};
      Object.keys(map).forEach(function (k) { o[k] = r[map[k]]; });
      own.push(o);
    }
    var read = F.fromWorkbook(X, wb, fileName);
    var out = fromProject(read.project, own);
    var report = read.report;
    // The Project Scheduler notes the columns it does not read; this tool reads its own.
    report.notes = report.notes.filter(function (m) { return !/^Columns? .* not read\.$/.test(m); });
    var unknown = v.unknown.filter(function (h) { return !used[h]; });
    if (unknown.length) report.notes.push('Not in the Project Scheduler template, so not read: ' + unknown.join(', ') + '.');
    out.problems.forEach(function (m) { report.errors.push(m); });
    if (out.planFrom === 'money') report.notes.push('Planned values are the cost of each task: its Money amounts, and its Man and Machine at their unit prices.');
    else if (out.planFrom === 'days') report.notes.push('The file has no Money resources, so each task\'s weight is its length in days.');
    out.name = read.project.name || '';
    out.report = report;
    out.ownColumns = Object.keys(map).map(function (k) { for (var q = 0; q < OWN.length; q++) if (OWN[q][0] === k) return OWN[q][2]; return k; });
    if (v.map.pct != null) out.ownColumns.push(T.heading('activities', 'pct'));
    return out;
  }

  // A File from the page.
  function read(file) {
    var name = file && file.name || '';
    if (!(/\.(xlsx|xlsm|xls)$/i.test(name) || /spreadsheetml|ms-excel/.test(file && file.type || ''))) {
      return Promise.reject(new Error('"' + name + '" is not an Excel workbook. Open the .xlsx file the Project Scheduler downloads.'));
    }
    return Promise.all([F.sheetLib(), file.arrayBuffer()]).then(function (a) {
      var wb = a[0].read(a[1], { type: 'array', cellDates: false });
      return fromWorkbook(a[0], wb, name);
    });
  }

  var api = { fromWorkbook: fromWorkbook, fromProject: fromProject, read: read, OWN: OWN };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.SCImport = api;
})(typeof window !== 'undefined' ? window : globalThis);
