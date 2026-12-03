/* Project Scheduler: files.

   A project goes out as an Excel workbook or a CSV file and comes back in
   from either, so the reader keeps it on their own computer: nothing is sent
   anywhere. Both carry the same columns, readable and editable by hand:

     Activities  WBS, Task name, Start, Finish, Duration (days), Milestone,
                 Predecessors, Successors, Resources, then the schedule this
                 tool worked out, marked "(calculated)" and skipped on reading.
     Resources   Resource, Type, Capacity, Available from, Available to.
     Project     Project name, Project start.

   A workbook keeps each on its own sheet. A CSV file stacks them, a blank
   line between, each block known by its first heading.

   Reading is forgiving: headings in any order and case, dates as 2027-03-04,
   4/3/2027, 4 Mar 2027 or Excel's own, Yes/No/TRUE/1/x for a milestone.
   Whatever cannot be read is reported by row and column, and the rest loads.
   Predecessors name rows by the WBS codes in the file, which are then
   renumbered from the outline. Loaded as window.PSFile, or in Node through
   module.exports (the audit reads the files back with it).                 */
(function (global) {
  'use strict';
  var PS = global.PSched || (typeof require === 'function' ? require('./engine.js') : null);
  var SHEETJS = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  var EXCEL_OFFSET = 25569;   // Excel's serial day of 1 January 1970

  var ACT_HEAD = ['WBS', 'Task name', 'Start', 'Finish', 'Duration (days)', 'Milestone', 'Predecessors', 'Successors', 'Resources'];
  var CALC_HEAD = ['Scheduled start (calculated)', 'Scheduled finish (calculated)', 'Total float, days (calculated)',
                   'Free float, days (calculated)', 'Critical (calculated)', 'Days late (calculated)'];
  var RES_HEAD = ['Resource', 'Type', 'Capacity', 'Available from', 'Available to'];

  /* ── Headings, read loosely ── */
  function norm(h) { return String(h == null ? '' : h).toLowerCase().replace(/\s+/g, ' ').replace(/[_*]/g, '').trim(); }
  var ACT_COLS = [
    ['wbs', /^(wbs|wbs code|wbs no\.?|code|outline( number)?|task id|id)$/],
    ['name', /^(task|task name|name|activity|activity name|description|task description)$/],
    ['start', /^(start|start date|begin|starts?)$/],
    ['finish', /^(finish|finish date|end|end date|deadline|due|due date|finish \(deadline\))$/],
    ['dur', /^(duration|duration \(days\)|duration days|days|length|duration \(d\))$/],
    ['ms', /^(milestone|milestones?|milestone\/deliverable|deliverable|is milestone|milestone \(yes\/no\))$/],
    ['pred', /^(predecessors?|depends on|after|preceded by)$/],
    ['succ', /^(successors?|followed by|before)$/],
    ['res', /^(resources?|resource names?|assigned|assigned to)$/],
    ['level', /^(level|outline level|indent)$/]
  ];
  var RES_COLS = [
    ['name', /^(resource|resource name|resources|name)$/],
    ['type', /^(type|resource type|kind)$/],
    ['cap', /^(capacity|max|maximum|limit|budget|available|max units)$/],
    ['from', /^(available from|from|availability start|start|available start)$/],
    ['to', /^(available to|to|until|availability end|end|available end|available until)$/]
  ];
  function mapHead(row, cols) {
    var map = {}, unknown = [];
    row.forEach(function (h, j) {
      var n = norm(h);
      if (!n) return;
      if (/\(calculated\)/.test(n)) return;
      for (var i = 0; i < cols.length; i++) {
        if (map[cols[i][0]] == null && cols[i][1].test(n)) { map[cols[i][0]] = j; return; }
      }
      unknown.push(String(h).trim());
    });
    return { map: map, unknown: unknown };
  }

  /* ── CSV ── */
  function parseCsv(text) {
    text = String(text).replace(/^﻿/, '');
    var first = text.split(/\r?\n/, 1)[0] || '';
    var delim = ',';
    var counts = { ',': (first.match(/,/g) || []).length, ';': (first.match(/;/g) || []).length, '\t': (first.match(/\t/g) || []).length };
    if (counts['\t'] > counts[','] && counts['\t'] >= counts[';']) delim = '\t';
    else if (counts[';'] > counts[',']) delim = ';';
    var rows = [], row = [], cell = '', q = false, i = 0, n = text.length;
    while (i < n) {
      var c = text.charAt(i);
      if (q) {
        if (c === '"') { if (text.charAt(i + 1) === '"') { cell += '"'; i += 2; continue; } q = false; i++; continue; }
        cell += c; i++; continue;
      }
      if (c === '"' && cell === '') { q = true; i++; continue; }
      if (c === delim) { row.push(cell); cell = ''; i++; continue; }
      if (c === '\r') { i++; continue; }
      if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; continue; }
      cell += c; i++;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  function csvCell(v) {
    var s = v == null ? '' : String(v);
    // A cell that starts like a formula is quoted with a leading apostrophe, so a
    // spreadsheet opens it as text and never runs it.
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s)) s = "'" + s;
    return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCsv(blocks) {
    return '﻿' + blocks.map(function (b) {
      return b.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
    }).join('\r\n\r\n') + '\r\n';
  }

  /* ── The project as tables ── */
  function yesNo(b) { return b ? 'Yes' : 'No'; }
  function tables(project, S, withCalc) {
    S = S || PS.schedule(project);
    var R = S.rows, codeOf = {}, resById = {};
    project.rows.forEach(function (r, i) { codeOf[r.id] = R[i].code; });
    (project.res || []).forEach(function (r) { resById[r.id] = r; });
    function linkCell(list) {
      return list.map(function (L) { return PS.linkText(L.code, L.type, L.lag); }).join(', ');
    }
    var act = [ACT_HEAD.concat(withCalc ? CALC_HEAD : [])];
    project.rows.forEach(function (r, i) {
      var x = R[i];
      var preds = project.links.filter(function (L) { return L.to === r.id && codeOf[L.from]; })
        .map(function (L) { return { code: codeOf[L.from], type: L.type, lag: L.lag }; });
      var succs = project.links.filter(function (L) { return L.from === r.id && codeOf[L.to]; })
        .map(function (L) { return { code: codeOf[L.to], type: L.type, lag: L.lag }; });
      var asg = (r.asg || []).filter(function (a) { return resById[a.r]; }).map(function (a) {
        return resById[a.r].name + (a.q != null ? '[' + a.q + ']' : '');
      }).join(', ');
      var parent = x.isParent;
      var row = [
        { code: x.code }, r.name || '',
        parent ? '' : dateCell(r.start), parent ? '' : dateCell(r.finish),
        parent ? '' : (r.dur == null || r.dur === '' ? '' : r.dur),
        parent ? '' : yesNo(!!r.ms), linkCell(preds), linkCell(succs), parent ? '' : asg
      ];
      if (withCalc) {
        var fin = x.es == null ? null : (x.isParent ? x.ef - 1 : PS.finishShown(x));
        var st = x.es == null ? null : (x.isParent ? x.es : PS.startShown(x));
        row.push(st == null ? '' : { day: st }, fin == null ? '' : { day: fin },
                 x.tf == null ? '' : x.tf, x.isParent || x.ff == null ? '' : x.ff,
                 yesNo(!!x.critical), x.late ? x.late : 0);
      }
      act.push(row);
    });
    var res = [RES_HEAD.slice()];
    (project.res || []).forEach(function (r) {
      res.push([r.name || '', PS.RES_TYPES[r.type] || 'Man', r.cap == null || r.cap === '' ? '' : r.cap, dateCell(r.from), dateCell(r.to)]);
    });
    var proj = [['Project name', project.name || ''], ['Project start', dateCell(project.start)]];
    return { act: act, res: res, proj: proj };
  }
  // A stored date (ISO) as a cell: a day number the writers format.
  function dateCell(v) {
    if (v == null || v === '') return '';
    var d = PS.parseDate(v);
    return d == null ? String(v) : { day: d };
  }
  function flat(v) {
    if (v && typeof v === 'object' && v.day != null) return PS.iso(v.day);
    if (v && typeof v === 'object' && v.code != null) return v.code;
    return v;
  }

  function writeCsv(project, S) {
    var T = tables(project, S, true);
    function rows(t) { return t.map(function (r) { return r.map(flat); }); }
    return toCsv([rows(T.act), rows(T.res), rows(T.proj)]);
  }

  /* ── Excel, through SheetJS, fetched the first time it is needed ── */
  var sheetP = null;
  function sheetLib() {
    if (global.XLSX) return Promise.resolve(global.XLSX);
    if (!sheetP) {
      sheetP = new Promise(function (resolve, reject) {
        var el = document.createElement('script');
        el.src = SHEETJS;
        el.onload = function () { global.XLSX ? resolve(global.XLSX) : reject(new Error('The Excel reader did not load.')); };
        el.onerror = function () { reject(new Error('The Excel reader could not be loaded. Check your connection, or use CSV.')); };
        document.head.appendChild(el);
      });
      sheetP.catch(function () { sheetP = null; });
    }
    return sheetP;
  }
  function sheetOf(X, rows, widths) {
    var ws = X.utils.aoa_to_sheet(rows.map(function (r) {
      return r.map(function (v) { return v && typeof v === 'object' ? (v.day != null ? 0 : v.code) : v; });
    }));
    rows.forEach(function (r, i) {
      r.forEach(function (v, j) {
        var ref = X.utils.encode_cell({ r: i, c: j });
        if (v && typeof v === 'object' && v.day != null) ws[ref] = { t: 'n', v: v.day + EXCEL_OFFSET, z: 'yyyy-mm-dd' };
        else if (v && typeof v === 'object' && v.code != null) ws[ref] = { t: 's', v: String(v.code) };
      });
    });
    if (widths) ws['!cols'] = widths.map(function (w) { return { wch: w }; });
    return ws;
  }
  var NOTES = [
    ['How to fill this workbook'],
    [''],
    ['Activities sheet', ''],
    ['WBS', 'The outline code: 1 is a phase, 1.1 a row under it, 1.1.1 a row under that. Phases take their dates from the rows under them.'],
    ['Task name', 'Required.'],
    ['Start', 'A date. Leave it blank to start right after the predecessors.'],
    ['Finish', 'A date. With a Duration as well, it is a deadline: the task is flagged late if the schedule runs past it.'],
    ['Duration (days)', 'Calendar days, weekends included. Enter a Finish or a Duration (or both). 0 makes a milestone.'],
    ['Milestone', 'Yes for a milestone or deliverable: a point in time with no duration.'],
    ['Predecessors', 'WBS codes this task waits for, separated by commas. 1.2 means finish-to-start. Add SS, FF or SF and a lag: 1.2SS+3, 2.1FF-1.'],
    ['Successors', 'The same, the other way round. Either column is enough: both are read.'],
    ['Resources', 'Names from the Resources sheet, an amount in brackets: Crew[2] is 2 a day, Budget[5000] is a cost.'],
    ['(calculated)', 'Columns marked (calculated) are the schedule worked out by the tool. They are ignored when the file is opened again.'],
    [''],
    ['Resources sheet', ''],
    ['Type', 'Man (people), Machine (equipment) or Money (a budget).'],
    ['Capacity', 'Man and Machine: units available a day. Money: the total budget.'],
    ['Available from / to', 'Optional dates. Using the resource outside them is flagged.'],
    [''],
    ['Your project stays on your computer. Open this file in the Project Scheduler at tool.adjiebrotots.com/project-scheduler/ to see the Gantt chart and the arrow diagram.']
  ];
  function writeXlsx(project, S, opts) {
    opts = opts || {};
    return sheetLib().then(function (X) {
      var T = tables(project, S, !opts.template);
      var wb = X.utils.book_new();
      X.utils.book_append_sheet(wb, sheetOf(X, T.act, [8, 34, 12, 12, 15, 10, 18, 18, 22, 16, 16, 15, 15, 12, 12]), 'Activities');
      X.utils.book_append_sheet(wb, sheetOf(X, T.res, [22, 10, 10, 14, 14]), 'Resources');
      X.utils.book_append_sheet(wb, sheetOf(X, T.proj, [16, 34]), 'Project');
      if (opts.template) X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(NOTES), 'How to fill');
      var out = X.write(wb, { bookType: 'xlsx', type: 'array' });
      return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    });
  }

  /* ── Reading ── */
  function blank(v) { return v == null || (typeof v === 'string' && !v.trim()); }
  function rowBlank(r) { return !r || r.every(blank); }
  // Split stacked tables at blank lines, each known by its first heading.
  function blocks(rows) {
    var out = [], cur = null;
    rows.forEach(function (r, i) {
      if (rowBlank(r)) { cur = null; return; }
      if (!cur) { cur = { rows: [], first: i }; out.push(cur); }
      cur.rows.push(r);
    });
    return out;
  }
  function kindOf(block) {
    var h = (block.rows[0] || []).map(norm);
    if (h[0] === 'project name' || h[0] === 'project start' || h[0] === 'project') return 'proj';
    if (RES_COLS[0][1].test(h[0] || '') && h.some(function (x) { return /^(type|capacity)/.test(x); })) return 'res';
    var m = mapHead(block.rows[0], ACT_COLS).map;
    if (m.name != null) return 'act';
    return null;
  }
  function readDate(v, report, where) {
    if (blank(v)) return '';
    var d = null;
    if (typeof v === 'number') d = v > 2000 && v < 120000 ? Math.floor(v) - EXCEL_OFFSET : null;
    else if (v instanceof Date) d = PS.parseDate(v);
    else d = PS.parseDate(String(v).trim(), { serial: true });
    if (d == null) { report.errors.push(where + ': "' + String(v).trim() + '" is not a date. Write it as 2027-03-04 or 4 Mar 2027.'); return String(v).trim(); }
    return PS.iso(d);
  }
  function readBool(v, report, where) {
    if (blank(v)) return false;
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0;
    var s = String(v).trim().toLowerCase();
    if (/^(yes|y|true|1|x|✓|✔|milestone|deliverable|ya)$/.test(s)) return true;
    if (/^(no|n|false|0|-|tidak)$/.test(s)) return false;
    report.warns.push(where + ': "' + v + '" is not Yes or No, so it was read as No.');
    return false;
  }
  /* rows: arrays of cells per block. Returns { project, report }, or
     throws an Error whose message says why nothing could be read. */
  function fromTables(actRows, resRows, projRows, fileName) {
    var report = { errors: [], warns: [], notes: [] };
    if (!actRows || !actRows.length) throw new Error('No activities were found. The first row should be headings such as WBS, Task name, Start, Finish, Duration (days).');
    var H = mapHead(actRows[0], ACT_COLS), M = H.map;
    if (M.name == null) throw new Error('There is no Task name column. The first row should be headings such as WBS, Task name, Start, Finish, Duration (days).');
    if (H.unknown.length) report.notes.push('Column' + (H.unknown.length > 1 ? 's' : '') + ' ' + H.unknown.map(function (u) { return '"' + u + '"'; }).join(', ') + (H.unknown.length > 1 ? ' were' : ' was') + ' not read.');
    var nextId = 1;
    var project = { v: 1, name: '', start: '', rows: [], links: [], res: [], nextId: 1 };
    // Resources first, so assignments can find them.
    var resByName = {};
    if (resRows && resRows.length) {
      var RH = mapHead(resRows[0], RES_COLS).map;
      if (RH.name == null) report.errors.push('Resources: there is no Resource column, so the resources were not read.');
      else resRows.slice(1).forEach(function (r, i) {
        if (rowBlank(r)) return;
        var where = 'Resources row ' + (i + 2);
        var name = String(r[RH.name] == null ? '' : r[RH.name]).trim();
        if (!name) { report.warns.push(where + ': no name, so it was skipped.'); return; }
        if (resByName[name.toLowerCase()]) { report.warns.push(where + ': "' + name + '" is listed twice; the first one is kept.'); return; }
        var typeRaw = RH.type != null ? r[RH.type] : '';
        var type = blank(typeRaw) ? 'man' : PS.resType(typeRaw);
        if (!type) { report.warns.push(where + ', Type: "' + typeRaw + '" is not Man, Machine or Money, so it was read as Man.'); type = 'man'; }
        var capRaw = RH.cap != null ? r[RH.cap] : '', cap = null;
        if (!blank(capRaw)) {
          cap = typeof capRaw === 'number' ? capRaw : PS.parseAmount(capRaw);
          if (cap == null || isNaN(cap) || cap < 0) { report.errors.push(where + ', Capacity: "' + capRaw + '" is not a number of 0 or more.'); cap = null; }
        }
        var res = { id: nextId++, name: name, type: type, cap: cap,
          from: RH.from != null ? readDate(r[RH.from], report, where + ', Available from') : '',
          to: RH.to != null ? readDate(r[RH.to], report, where + ', Available to') : '' };
        project.res.push(res);
        resByName[name.toLowerCase()] = res;
      });
    }
    if (projRows) projRows.forEach(function (r) {
      var k = norm(r[0]);
      if (k === 'project name' || k === 'project') project.name = String(r[1] == null ? '' : r[1]).trim();
      else if (k === 'project start') project.start = readDate(r[1], report, 'Project start');
    });
    // Activities.
    var codeToId = {}, pending = [], lastLevel = 0;
    actRows.slice(1).forEach(function (r, i) {
      if (rowBlank(r)) return;
      var line = i + 2, where = 'Row ' + line;
      function cell(f) { return M[f] != null ? r[M[f]] : ''; }
      var name = String(cell('name') == null ? '' : cell('name')).trim();
      var code = String(cell('wbs') == null ? '' : cell('wbs')).trim().replace(/\.$/, '');
      if (typeof cell('wbs') === 'number' && !/\./.test(code)) code = String(cell('wbs'));
      var lvl = lastLevel;
      if (/^\d+(\.\d+)*$/.test(code)) lvl = code.split('.').length - 1;
      else if (M.level != null && !blank(cell('level'))) {
        var lv = parseInt(cell('level'), 10);
        if (isFinite(lv)) lvl = Math.max(0, lv - 1);
      } else if (code) report.warns.push(where + ', WBS: "' + code + '" is not a code such as 1.2, so the row keeps the level of the one above.');
      lastLevel = lvl;
      if (!name) report.warns.push(where + ': no Task name.');
      var dRaw = cell('dur'), dur = null;
      if (!blank(dRaw)) {
        dur = typeof dRaw === 'number' ? dRaw : PS.parseDays(dRaw);
        if (dur == null || isNaN(dur) || dur < 0) { report.errors.push(where + ', Duration: "' + dRaw + '" is not a number of days.'); dur = String(dRaw).trim(); }
      }
      var row = { id: nextId++, lvl: lvl, name: name,
        start: readDate(cell('start'), report, where + ', Start'),
        finish: readDate(cell('finish'), report, where + ', Finish'),
        dur: dur, ms: readBool(cell('ms'), report, where + ', Milestone'), asg: [], col: false };
      if (dur === 0) row.ms = true;
      // Resources by name; an unknown one is added as a person.
      var resTxt = cell('res');
      if (!blank(resTxt)) {
        var pa = PS.parseAssignText(String(resTxt));
        pa.errors.forEach(function (e) { report.errors.push(where + ', Resources: ' + e); });
        pa.items.forEach(function (it) {
          var rr = resByName[it.name.toLowerCase()];
          if (!rr) {
            rr = { id: nextId++, name: it.name, type: 'man', cap: null, from: '', to: '' };
            project.res.push(rr); resByName[it.name.toLowerCase()] = rr;
            report.notes.push('"' + it.name + '" is not in the Resources list, so it was added as a person (Man) with no capacity.');
          }
          row.asg.push({ r: rr.id, q: it.q });
        });
      }
      if (code && /^\d+(\.\d+)*$/.test(code)) {
        if (codeToId[code]) report.warns.push(where + ', WBS: ' + code + ' is used twice; links to it go to the first row.');
        else codeToId[code] = row.id;
      }
      project.rows.push(row);
      pending.push({ row: row, line: line, pred: cell('pred'), succ: cell('succ') });
    });
    if (!project.rows.length) throw new Error('The activities table has headings but no rows.');
    // Codes as the tool will number them, for a file whose WBS column is missing or blank.
    var ol = PS.outline(project.rows);
    project.rows.forEach(function (r, i) { if (!codeToId[ol.code[i]] && M.wbs == null) codeToId[ol.code[i]] = r.id; });
    project.rows.forEach(function (r, i) { if (ol.level[i] !== r.lvl) { report.warns.push('Row ' + pending[i].line + ': its WBS level skips one, so it was placed one level under the row above.'); r.lvl = ol.level[i]; } });
    // Links, from both columns; a pair named twice keeps the first.
    var seen = {};
    function addLink(from, to, type, lag, where) {
      if (from === to) { report.errors.push(where + ': a task cannot follow itself.'); return; }
      var key = from + '>' + to;
      if (seen[key]) return;
      seen[key] = 1;
      project.links.push({ from: from, to: to, type: type, lag: lag });
    }
    pending.forEach(function (p) {
      [['pred', 'Predecessors'], ['succ', 'Successors']].forEach(function (f) {
        var txt = p[f[0]];
        if (blank(txt)) return;
        var where = 'Row ' + p.line + ', ' + f[1];
        var pl = PS.parseLinkText(String(txt));
        pl.errors.forEach(function (e) { report.errors.push(where + ': ' + e); });
        pl.links.forEach(function (L) {
          var other = codeToId[L.code];
          if (!other) { report.errors.push(where + ': there is no row ' + L.code + ' in the file.'); return; }
          if (f[0] === 'pred') addLink(other, p.row.id, L.type, L.lag, where);
          else addLink(p.row.id, other, L.type, L.lag, where);
        });
      });
    });
    // A loop is cut where it closes, and said.
    var guard = 0;
    for (;;) {
      var loop = PS.loopWith(project, null);
      if (!loop || guard++ > 200 || !project.links.length) break;
      // The latest link between rows of the loop (or the phases they sit in) goes.
      var olx = PS.outline(project.rows), inLoop = {};
      loop.forEach(function (c) {
        var i = olx.code.indexOf(c);
        while (i >= 0) { inLoop[project.rows[i].id] = 1; i = olx.parent[i]; }
      });
      var cutAt = project.links.length - 1;
      for (var li = project.links.length - 1; li >= 0; li--) {
        if (inLoop[project.links[li].from] && inLoop[project.links[li].to]) { cutAt = li; break; }
      }
      project.links.splice(cutAt, 1);
      report.errors.push('Links go in a circle (' + loop.join(' → ') + '), so one of them was left out. Check the Predecessors of those rows.');
    }
    project.nextId = nextId;
    if (!project.name && fileName) project.name = String(fileName).replace(/\.(csv|xlsx|xls|txt|tsv)$/i, '').replace(/[_-]+/g, ' ').trim();
    return { project: project, report: report };
  }
  function readCsvText(text, fileName) {
    var rows = parseCsv(text), act = null, res = null, proj = null;
    blocks(rows).forEach(function (b) {
      var k = kindOf(b);
      if (k === 'act' && !act) act = b.rows;
      else if (k === 'res' && !res) res = b.rows;
      else if (k === 'proj' && !proj) proj = b.rows;
    });
    if (!act) {
      // No heading row known: maybe a single table whose first row is the heading.
      var first = rows.filter(function (r) { return !rowBlank(r); });
      act = first.length ? first : null;
    }
    return fromTables(act, res, proj, fileName);
  }
  function readSheetRows(X, ws) {
    return X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: true });
  }
  function readXlsx(buf, fileName) {
    return sheetLib().then(function (X) {
      var wb = X.read(buf, { type: 'array', cellDates: false });
      var byName = {};
      wb.SheetNames.forEach(function (n) { byName[norm(n)] = wb.Sheets[n]; });
      var actWs = byName.activities || byName.tasks || byName.schedule || wb.Sheets[wb.SheetNames[0]];
      var actAll = readSheetRows(X, actWs), act = null, res = null, proj = null;
      blocks(actAll).forEach(function (b) {
        var k = kindOf(b);
        if (k === 'act' && !act) act = b.rows;
        else if (k === 'res' && !res) res = b.rows;
        else if (k === 'proj' && !proj) proj = b.rows;
      });
      if (byName.resources) res = readSheetRows(X, byName.resources).filter(function (r) { return !rowBlank(r); });
      if (byName.project) proj = readSheetRows(X, byName.project).filter(function (r) { return !rowBlank(r); });
      if (!act) throw new Error('No activities were found. The first row of the Activities sheet should be headings such as WBS, Task name, Start, Finish, Duration (days).');
      return fromTables(act, res, proj, fileName);
    });
  }
  // A File from the page: CSV (or TSV, TXT) as text, Excel as bytes.
  function read(file) {
    var name = file && file.name || '';
    if (/\.(xlsx|xlsm|xls|ods)$/i.test(name)) {
      return file.arrayBuffer().then(function (buf) { return readXlsx(buf, name); });
    }
    if (/\.(csv|tsv|txt)$/i.test(name) || /text|csv/.test(file.type || '')) {
      return file.text().then(function (t) { return readCsvText(t, name); });
    }
    return Promise.reject(new Error('"' + name + '" is not an Excel (.xlsx) or CSV file.'));
  }

  /* ── The template: a small project that shows every column at work ── */
  function template() {
    return {
      v: 1, name: 'My project', start: '2027-03-01',
      rows: [
        { id: 1, lvl: 0, name: 'Plan', start: '', finish: '', dur: null, ms: false, asg: [], col: false },
        { id: 2, lvl: 1, name: 'Agree the scope', start: '2027-03-01', finish: '', dur: 5, ms: false, asg: [{ r: 20, q: 2 }], col: false },
        { id: 3, lvl: 1, name: 'Draw up the budget', start: '', finish: '', dur: 3, ms: false, asg: [{ r: 20, q: 1 }, { r: 21, q: 2000 }], col: false },
        { id: 4, lvl: 1, name: 'Plan approved', start: '', finish: '', dur: 0, ms: true, asg: [], col: false },
        { id: 5, lvl: 0, name: 'Deliver', start: '', finish: '', dur: null, ms: false, asg: [], col: false },
        { id: 6, lvl: 1, name: 'Do the work', start: '', finish: '', dur: 10, ms: false, asg: [{ r: 20, q: 2 }, { r: 21, q: 8000 }], col: false },
        { id: 7, lvl: 1, name: 'Review', start: '', finish: '', dur: 4, ms: false, asg: [{ r: 20, q: 1 }], col: false },
        { id: 8, lvl: 1, name: 'Handover', start: '', finish: '2027-03-25', dur: 0, ms: true, asg: [], col: false }
      ],
      links: [
        { from: 2, to: 3, type: 'FS', lag: 0 }, { from: 3, to: 4, type: 'FS', lag: 0 },
        { from: 4, to: 6, type: 'FS', lag: 0 }, { from: 6, to: 7, type: 'SS', lag: 5 },
        { from: 6, to: 8, type: 'FS', lag: 0 }, { from: 7, to: 8, type: 'FS', lag: 0 }
      ],
      res: [
        { id: 20, name: 'Team', type: 'man', cap: 3, from: '', to: '' },
        { id: 21, name: 'Budget', type: 'money', cap: 12000, from: '', to: '' }
      ],
      nextId: 30
    };
  }

  function slug(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'project-schedule';
  }

  var api = { parseCsv: parseCsv, toCsv: toCsv, tables: tables, writeCsv: writeCsv, writeXlsx: writeXlsx, readCsvText: readCsvText,
    readXlsx: readXlsx, read: read, fromTables: fromTables, template: template, slug: slug, sheetLib: sheetLib };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.PSFile = api;
})(typeof window !== 'undefined' ? window : globalThis);
