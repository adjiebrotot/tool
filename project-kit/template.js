/* The project schedule template, defined once.

   One template for every tool that shows a project: the Gantt Chart Maker,
   the Project Schedule Network Diagram Maker and the S-Curve Generator. Each
   writes and reads its workbook from here and from nowhere else
   (project-kit/fileio.js writes the workbook and reads it back).

   So a change made here (a heading renamed, a spelling it should also accept,
   the columns in another order, a column added or made required) reaches all
   three tools at once, with no change to any.

   The workbook holds the same two tables as the tools' Table: the Plan and
   the Actuals, row for row, then the Resources, the Holidays and the
   Project's own fields.

   A sheet:  { name, aliases, headerRow, columns }
     name       the sheet's name in the workbook
     aliases    other sheet names read as this one (lower case)
     headerRow  the row the headings sit on, counted from 1
     columns    in the order they are written, each
       key       what the tools call it
       heading   what the workbook says
       match     every heading read as this column (lower case, spaces single)
       width     its width in Excel
       kind      in: typed by the reader; calc: a calculated result shown;
                 help: hidden working behind a calc column
       mirror    written as a formula that shows the Plan's cell on the same
                 row (the Actuals' WBS and Task name), so the two sheets
                 always hold the same rows
       write     false for a column that is read but never written
       required  true when a schedule cannot be rebuilt without it

   A heading carrying "(calculated)" is the workbook's own working: it is
   known, never read as input. Loaded as window.PSTemplate, or in Node
   through module.exports.                                                 */
(function (global) {
  'use strict';
  var CALC = /\(calculated\)/;
  var WBS = /^(wbs|wbs code|wbs no\.?|code|outline( number)?|task id|id)$/;
  var NAME = /^(task|task name|name|activity|activity name|description|task description)$/;

  var SHEETS = {
    plan: {
      name: 'Plan', aliases: ['activities', 'tasks', 'schedule', 'baseline'], headerRow: 1,
      columns: [
        { key: 'wbs', heading: 'WBS', width: 8, kind: 'in', required: true, match: WBS },
        { key: 'name', heading: 'Task name', width: 34, kind: 'in', required: true, match: NAME },
        // The heading follows the project's Days counted (a formula): days, or working days.
        { key: 'dur', heading: 'Duration (days)', width: 11, kind: 'in', required: true,
          match: /^(duration|duration \((working |business |calendar )?days\)|duration (working |business |calendar )?days|days|working days|business days|length|duration \(d\))$/ },
        { key: 'ms', heading: 'Milestone', width: 10, kind: 'in',
          match: /^(milestone|milestones?|milestone\/deliverable|deliverable|is milestone|milestone \(yes\/no\))$/ },
        { key: 'deadline', heading: 'Deadline', width: 13, kind: 'in',
          match: /^(deadline|deadline date|due|due date|due by|target|target date|target finish|target finish date)$/ },
        { key: 'pred', heading: 'Predecessors', width: 18, kind: 'in',
          match: /^(predecessors?|depends on|after|preceded by)$/ },
        { key: 'succ', heading: 'Successors', width: 18, kind: 'in',
          match: /^(successors?|followed by|before)$/ },
        { key: 'res', heading: 'Resources', width: 24, kind: 'in',
          match: /^(resources?|resource names?|assigned|assigned to|planned resources)$/ },
        { key: 'sStart', heading: 'Scheduled start (calculated)', width: 14, kind: 'calc' },
        { key: 'sFinish', heading: 'Scheduled finish (calculated)', width: 14, kind: 'calc' },
        { key: 'tf', heading: 'Total float (calculated)', width: 11, kind: 'calc' },
        { key: 'cost', heading: 'Cost (calculated)', width: 13, kind: 'calc' },
        { key: 'wt', heading: 'Weight, % (calculated)', width: 11, kind: 'calc' },
        { key: 'crit', heading: 'Critical (calculated)', width: 10, kind: 'calc' },
        { key: 'late', heading: 'Days late (calculated)', width: 10, kind: 'calc' },
        { key: 'isMs', heading: 'Is a milestone (calculated)', width: 11, kind: 'help' },
        { key: 'dU', heading: 'Duration used (calculated)', width: 11, kind: 'help' },
        { key: 'es', heading: 'Early start, working day (calculated)', width: 11, kind: 'help' },
        { key: 'ef', heading: 'Early finish, working day after (calculated)', width: 11, kind: 'help' },
        { key: 'endT', heading: 'Latest finish-side link (calculated)', width: 11, kind: 'help' },
        { key: 'endSide', heading: 'Milestone at the end of the day (calculated)', width: 11, kind: 'help' },
        { key: 'cap', heading: 'Deadline, working day (calculated)', width: 11, kind: 'help' },
        { key: 'lf', heading: 'Late finish, working day after (calculated)', width: 11, kind: 'help' },
        { key: 'ls', heading: 'Late start, working day (calculated)', width: 11, kind: 'help' },
        { key: 'leaf', heading: 'Is a task (calculated)', width: 9, kind: 'help' },
        { key: 'level', heading: 'Level', kind: 'in', write: false, match: /^(level|outline level|indent)$/ }
      ]
    },
    actuals: {
      name: 'Actuals', aliases: ['actual', 'progress', 'update', 'status'], headerRow: 1,
      columns: [
        { key: 'wbs', heading: 'WBS', width: 8, kind: 'in', mirror: true, match: WBS },
        { key: 'name', heading: 'Task name', width: 34, kind: 'in', mirror: true, match: NAME },
        { key: 'sStart', heading: 'Scheduled start (calculated)', width: 14, kind: 'calc' },
        { key: 'aStart', heading: 'Actual start', width: 13, kind: 'in',
          match: /^(actual start|actual start date|started|started on)$/ },
        { key: 'sFinish', heading: 'Scheduled finish (calculated)', width: 14, kind: 'calc' },
        { key: 'aFinish', heading: 'Actual finish', width: 13, kind: 'in',
          match: /^(actual finish|actual finish date|actual end|actual end date|finished|finished on|completed on)$/ },
        // Typed on a task; on a phase the workbook works it out from the tasks under it.
        { key: 'pct', heading: '% complete', width: 11, kind: 'in',
          match: /^(% complete|percent complete|percentage complete|% done|complete %|progress|progress %|progress \(%\)|actual %|actual progress|% progress)$/ },
        { key: 'pres', heading: 'Planned resources (calculated)', width: 22, kind: 'calc' },
        { key: 'ares', heading: 'Actual resources', width: 24, kind: 'in',
          match: /^(actual resources?|resources? used|actual use|used)$/ },
        { key: 'bac', heading: 'BAC (calculated)', width: 12, kind: 'calc' },
        { key: 'pv', heading: 'PV (calculated)', width: 12, kind: 'calc' },
        { key: 'ev', heading: 'EV (calculated)', width: 12, kind: 'calc' },
        { key: 'ac', heading: 'AC (calculated)', width: 12, kind: 'calc' },
        { key: 'etc', heading: 'ETC (calculated)', width: 12, kind: 'calc' },
        { key: 'eac', heading: 'EAC (calculated)', width: 12, kind: 'calc' },
        { key: 'vari', heading: 'Finish variance (calculated)', width: 14, kind: 'calc' },
        { key: 'stx', heading: 'Status (calculated)', width: 12, kind: 'calc' },
        { key: 'flags', heading: 'Needs a look (calculated)', width: 40, kind: 'calc' },
        { key: 'st', heading: 'State code (calculated)', width: 8, kind: 'help' },
        { key: 'p', heading: '% complete used (calculated)', width: 9, kind: 'help' },
        { key: 'should', heading: 'Could start, working day (calculated)', width: 11, kind: 'help' },
        { key: 'shEnd', heading: 'Could start at the end of the day (calculated)', width: 11, kind: 'help' },
        { key: 'sES', heading: 'Scheduled start, working day (calculated)', width: 11, kind: 'help' },
        { key: 'sEnd', heading: 'Scheduled at the end of the day (calculated)', width: 11, kind: 'help' },
        { key: 'sEF', heading: 'Scheduled finish, working day after (calculated)', width: 11, kind: 'help' },
        { key: 'as', heading: 'Actual start used (calculated)', width: 12, kind: 'help' },
        { key: 'af', heading: 'Actual finish used (calculated)', width: 12, kind: 'help' },
        { key: 'uES', heading: 'Now starts, working day (calculated)', width: 11, kind: 'help' },
        { key: 'uEF', heading: 'Now finishes, working day after (calculated)', width: 11, kind: 'help' },
        { key: 'uEnd', heading: 'Now at the end of the day (calculated)', width: 11, kind: 'help' },
        { key: 'ranW', heading: 'Working days run (calculated)', width: 11, kind: 'help' },
        { key: 'lateU', heading: 'Days past the deadline now (calculated)', width: 11, kind: 'help' },
        { key: 'fstd', heading: 'Forecast finish (calculated)', width: 12, kind: 'help' },
        { key: 'dS', heading: 'Start moved, days (calculated)', width: 9, kind: 'help' },
        { key: 'dF', heading: 'Finish moved, days (calculated)', width: 9, kind: 'help' },
        { key: 'has', heading: 'Has an actual (calculated)', width: 9, kind: 'help' }
      ]
    },
    resources: {
      name: 'Resources', aliases: [], headerRow: 1,
      columns: [
        { key: 'name', heading: 'Resource', width: 24, kind: 'in', required: true, match: /^(resource|resource name|resources|name)$/ },
        { key: 'type', heading: 'Type', width: 11, kind: 'in', match: /^(type|resource type|kind)$/ },
        { key: 'cap', heading: 'Capacity', width: 12, kind: 'in', match: /^(capacity|max|maximum|limit|budget|available|max units)$/ },
        { key: 'price', heading: 'Unit price', width: 12, kind: 'in',
          match: /^(unit price|price|unit rate|rate|unit cost|cost per unit|price per unit|hourly rate|daily rate|day rate|rate per hour|rate per day)$/ },
        { key: 'from', heading: 'Available from', width: 15, kind: 'in', match: /^(available from|from|availability start|start|available start)$/ },
        { key: 'to', heading: 'Available to', width: 15, kind: 'in', match: /^(available to|to|until|availability end|end|available end|available until)$/ }
      ]
    },
    holidays: {
      name: 'Holidays', aliases: ['public holidays', 'days off', 'calendar'], headerRow: 1,
      columns: [
        { key: 'date', heading: 'Date', width: 14, kind: 'in', required: true, match: /^(date|holiday date|day|day off)$/ },
        { key: 'name', heading: 'Holiday', width: 34, kind: 'in', match: /^(holiday|name|holiday name|description|occasion)$/ },
        { key: 'on', heading: 'Falls on (calculated)', width: 12, kind: 'calc' },
        { key: 'lieu', heading: 'Day off in lieu (calculated)', width: 16, kind: 'calc' },
        { key: 'off', heading: 'Days off, for the formulas (calculated)', width: 12, kind: 'help' },
        { key: 'srt', heading: 'Holidays in date order, for the formulas (calculated)', width: 12, kind: 'help' },
        { key: 'srtLieu', heading: 'Their days in lieu, for the formulas (calculated)', width: 12, kind: 'help' }
      ]
    },
    project: {
      name: 'Project', aliases: [],
      // Label in column A, value in column B, from row 1.
      fields: [
        { key: 'name', label: 'Project name', match: /^(project name|project)$/ },
        { key: 'start', label: 'Project start', match: /^(project start|start)$/ },
        { key: 'status', label: 'Status date', match: /^(status date|data date|as of|report date)$/ },
        { key: 'mode', label: 'Days counted', match: /^(days counted|days|calendar)$/ },
        { key: 'fri', label: 'Friday off', match: /^(friday off|friday)$/ },
        { key: 'sat', label: 'Saturday off', match: /^(saturday off|saturday)$/ },
        { key: 'sun', label: 'Sunday off', match: /^(sunday off|sunday)$/ },
        { key: 'lieu', label: 'Enforce in-lieu holiday', match: /^(enforce in-lieu holiday|in-lieu holiday|in lieu|enforce in lieu holiday)$/ },
        { key: 'weightBy', label: 'Weight by', match: /^(weight by|weighted by|weights?)$/ },
        { key: 'etcBy', label: 'Forecast ETC at', match: /^(forecast etc at|etc at|forecast method|forecast by|eac method)$/ },
        { key: 'cur', label: 'Currency', match: /^(currency|currency symbol|money symbol)$/ }
      ]
    },
    notes: { name: 'How to use', aliases: [] }
  };
  var ORDER = ['plan', 'actuals', 'resources', 'holidays', 'project', 'notes'];
  // What a task row may carry, read from one table (an AI link's task list, a single sheet): the
  // Plan's typed columns, then the Actuals' (the WBS and Task name once).
  var TASK_COLS = SHEETS.plan.columns.filter(function (c) { return c.kind === 'in'; })
    .concat(SHEETS.actuals.columns.filter(function (c) { return c.kind === 'in' && !c.mirror; }));

  function norm(h) { return String(h == null ? '' : h).toLowerCase().replace(/\s+/g, ' ').replace(/[_*]/g, '').trim(); }
  function sheet(which) { return which === 'tasks' ? { name: 'Plan', columns: TASK_COLS, headerRow: 1 } : SHEETS[which] || null; }
  // The columns that are written, in order.
  function written(which) { return sheet(which).columns.filter(function (c) { return c.write !== false; }); }
  function column(which, key) {
    var cs = sheet(which).columns;
    for (var i = 0; i < cs.length; i++) if (cs[i].key === key) return cs[i];
    return null;
  }
  function heading(which, key) { var c = column(which, key); return c ? c.heading : key; }
  // Spreadsheet column letters: 0 is A, 26 is AA.
  function colName(j) {
    var s = '';
    for (j = j + 1; j > 0; j = Math.floor((j - 1) / 26)) s = String.fromCharCode(65 + (j - 1) % 26) + s;
    return s;
  }
  // Which column each heading in a row is: input columns by key, calculated ones apart, the rest unknown.
  function mapHead(row, which) {
    var cols = sheet(which).columns, map = {}, calc = {}, unknown = [], found = [];
    (row || []).forEach(function (h, j) {
      var n = norm(h);
      if (!n) return;
      found.push(String(h).trim());
      if (CALC.test(n)) {
        for (var k = 0; k < cols.length; k++) if (cols[k].kind !== 'in' && norm(cols[k].heading) === n) { calc[cols[k].key] = j; return; }
        calc['?' + j] = j;
        return;
      }
      for (var i = 0; i < cols.length; i++) {
        var c = cols[i];
        if (c.kind === 'in' && c.match && map[c.key] == null && c.match.test(n)) { map[c.key] = j; return; }
      }
      unknown.push(String(h).trim());
    });
    return { map: map, calc: calc, unknown: unknown, found: found };
  }
  /* A heading row held to the template: every required column there, by any
     spelling the template accepts. Returns { ok, map, missing, unknown, found,
     message }, where missing lists the headings the template writes. */
  function validate(row, which) {
    var m = mapHead(row, which), s = sheet(which);
    var missing = s.columns.filter(function (c) { return c.required && m.map[c.key] == null; }).map(function (c) { return c.heading; });
    var msg = '';
    if (missing.length) {
      msg = 'This ' + s.name + ' sheet does not match the project schedule template. Missing column' + (missing.length > 1 ? 's' : '') + ': ' +
        missing.join(', ') + '.';
      if (m.unknown.length) msg += ' Not in the template: ' + m.unknown.join(', ') + '.';
      msg += ' Expected headings on row ' + s.headerRow + ': ' + written(which).filter(function (c) { return c.kind === 'in'; }).map(function (c) { return c.heading; }).join(', ') + '.';
    }
    return { ok: !missing.length, map: m.map, calc: m.calc, missing: missing, unknown: m.unknown, found: m.found, message: msg };
  }
  // The sheet a workbook holds for this part, by name or alias, else null.
  function findSheet(names, which) {
    var s = sheet(which), want = [norm(s.name)].concat(s.aliases || []);
    for (var i = 0; i < want.length; i++) for (var j = 0; j < names.length; j++) if (norm(names[j]) === want[i]) return names[j];
    return null;
  }
  // The heading row of a sheet read as rows of cells: the template's row, or
  // failing that the first of the top ten rows that holds every required column.
  function headerIndex(rows, which) {
    var at = (sheet(which).headerRow || 1) - 1;
    if (rows[at] && validate(rows[at], which).ok) return at;
    for (var i = 0; i < Math.min(10, rows.length); i++) if (validate(rows[i], which).ok) return i;
    return at;
  }

  var api = { version: 3, SHEETS: SHEETS, ORDER: ORDER, CALC: CALC, norm: norm, sheet: sheet, written: written, column: column,
    heading: heading, colName: colName, mapHead: mapHead, validate: validate, findSheet: findSheet, headerIndex: headerIndex };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.PSTemplate = api;
})(typeof window !== 'undefined' ? window : globalThis);
