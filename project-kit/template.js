/* The project schedule template, defined once.

   One template for every tool that shows a project: the Gantt Chart Maker,
   the Project Schedule Network Diagram Maker and the S-Curve Generator. Each writes and reads
   its workbook, and lays out its task table, from here and from nowhere else
   (project-kit/fileio.js writes the workbook and reads it back).

   So a change made here (a heading renamed, a spelling it should also accept,
   the columns in another order, the headings on another row, a column added
   or made required) reaches all three tools at once, with no change to any.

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
       write     false for a column that is read but never written
       required  true when a schedule cannot be rebuilt without it
       group     the heading the tools' tables put a typed column under: task,
                 actual, plan, links or resources. The tables and the workbook
                 keep the columns in this order, a group's side by side; the
                 workbook marks the Actual group's headings in green instead
                 of a heading row of its own (merged cells would break it).

   A heading carrying "(calculated)" is the tool's own working: it is known,
   never read as input. Loaded as window.PSTemplate, or in Node through
   module.exports.                                                         */
(function (global) {
  'use strict';
  var CALC = /\(calculated\)/;

  var SHEETS = {
    activities: {
      name: 'Activities', aliases: ['tasks', 'schedule'], headerRow: 1,
      columns: [
        { key: 'wbs', heading: 'WBS', width: 8, kind: 'in', group: 'task', required: true,
          match: /^(wbs|wbs code|wbs no\.?|code|outline( number)?|task id|id)$/ },
        { key: 'name', heading: 'Task name', width: 34, kind: 'in', group: 'task', required: true,
          match: /^(task|task name|name|activity|activity name|description|task description)$/ },
        // What really happened, first after the name: once a plan is under way it is mostly read for
        // these. Optional: a sheet without them was written before them, and reads as nothing started
        // or finished. The three agree when the file is opened (PSched.agreeProgress): an Actual
        // finish is 100% complete, and a task under way has an Actual start.
        { key: 'aStart', heading: 'Actual start', width: 13, kind: 'in', group: 'actual',
          match: /^(actual start|actual start date|started|started on)$/ },
        { key: 'aFinish', heading: 'Actual finish', width: 13, kind: 'in', group: 'actual',
          match: /^(actual finish|actual finish date|actual end|actual end date|finished|finished on|completed on)$/ },
        // Typed on a task; on a phase the workbook works it out from the tasks under it.
        { key: 'pct', heading: '% complete', width: 11, kind: 'in', group: 'actual',
          match: /^(% complete|percent complete|percentage complete|% done|complete %|progress|progress %|progress \(%\)|actual %|actual progress|% progress)$/ },
        { key: 'start', heading: 'Start', width: 13, kind: 'in', group: 'plan', required: true,
          match: /^(start|start date|begin|starts?)$/ },
        // The day the task finishes, agreeing with its Duration. Not required: a Duration is enough.
        { key: 'finish', heading: 'Finish', width: 13, kind: 'in', group: 'plan',
          match: /^(finish|finish date|end|end date|finish \(deadline\))$/ },
        { key: 'dur', heading: 'Duration (days)', width: 10, kind: 'in', group: 'plan', required: true,
          match: /^(duration|duration \(days\)|duration days|days|length|duration \(d\))$/ },
        { key: 'ms', heading: 'Milestone', width: 10, kind: 'in', group: 'plan',
          match: /^(milestone|milestones?|milestone\/deliverable|deliverable|is milestone|milestone \(yes\/no\))$/ },
        // The target, optional: a task that runs past it is late. A sheet without this column was
        // written before it, when a Finish beside a Duration was the deadline (fileio.js reads it so).
        { key: 'deadline', heading: 'Deadline', width: 13, kind: 'in', group: 'plan',
          match: /^(deadline|deadline date|due|due date|due by|target|target date|target finish|target finish date)$/ },
        { key: 'pred', heading: 'Predecessors', width: 18, kind: 'in', group: 'links', required: true,
          match: /^(predecessors?|depends on|after|preceded by)$/ },
        { key: 'succ', heading: 'Successors', width: 18, kind: 'in', group: 'links',
          match: /^(successors?|followed by|before)$/ },
        { key: 'res', heading: 'Resources', width: 22, kind: 'in', group: 'resources',
          match: /^(resources?|resource names?|assigned|assigned to)$/ },
        { key: 'sStart', heading: 'Scheduled start (calculated)', width: 14, kind: 'calc' },
        { key: 'sFinish', heading: 'Scheduled finish (calculated)', width: 14, kind: 'calc' },
        { key: 'dUsed', heading: 'Duration used, days (calculated)', width: 11, kind: 'calc' },
        { key: 'tf', heading: 'Total float, days (calculated)', width: 11, kind: 'calc' },
        { key: 'ff', heading: 'Free float, days (calculated)', width: 11, kind: 'calc' },
        { key: 'crit', heading: 'Critical (calculated)', width: 10, kind: 'calc' },
        { key: 'late', heading: 'Days late (calculated)', width: 10, kind: 'calc' },
        { key: 'cost', heading: 'Cost (calculated)', width: 13, kind: 'calc' },
        { key: 'wt', heading: 'Weight, % (calculated)', width: 11, kind: 'calc' },
        { key: 'isMs', heading: 'Is a milestone (calculated)', width: 12, kind: 'help' },
        { key: 'fill', heading: 'Duration from Finish (calculated)', width: 12, kind: 'help' },
        { key: 'dIn', heading: 'Duration known before scheduling (calculated)', width: 12, kind: 'help' },
        { key: 'anch', heading: 'Planned back from Finish (calculated)', width: 12, kind: 'help' },
        { key: 'own', heading: 'Own start, for the project start (calculated)', width: 13, kind: 'help' },
        { key: 'es0', heading: 'Start from Start, links and project start (calculated)', width: 13, kind: 'help' },
        { key: 'es', heading: 'Early start (calculated)', width: 13, kind: 'help' },
        { key: 'ef', heading: 'Early finish, next day (calculated)', width: 13, kind: 'help' },
        { key: 'ls', heading: 'Late start (calculated)', width: 13, kind: 'help' },
        { key: 'lf', heading: 'Late finish, next day (calculated)', width: 13, kind: 'help' },
        { key: 'endT', heading: 'Latest finish-side link (calculated)', width: 13, kind: 'help' },
        { key: 'endSide', heading: 'Milestone at the end of the day (calculated)', width: 12, kind: 'help' },
        { key: 'leaf', heading: 'Is a task (calculated)', width: 9, kind: 'help' },
        { key: 'level', heading: 'Level', kind: 'in', write: false,
          match: /^(level|outline level|indent)$/ }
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
    project: {
      name: 'Project', aliases: [],
      // Label in column A, value in column B.
      fields: [
        { key: 'name', label: 'Project name', match: /^(project name|project)$/ },
        { key: 'start', label: 'Project start', match: /^(project start)$/ }
      ]
    },
    notes: { name: 'How to use', aliases: [] }
  };
  var ORDER = ['activities', 'resources', 'project', 'notes'];

  function norm(h) { return String(h == null ? '' : h).toLowerCase().replace(/\s+/g, ' ').replace(/[_*]/g, '').trim(); }
  function sheet(which) { return SHEETS[which] || null; }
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

  var api = { version: 1, SHEETS: SHEETS, ORDER: ORDER, CALC: CALC, norm: norm, sheet: sheet, written: written, column: column,
    heading: heading, colName: colName, mapHead: mapHead, validate: validate, findSheet: findSheet, headerIndex: headerIndex };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.PSTemplate = api;
})(typeof window !== 'undefined' ? window : globalThis);
