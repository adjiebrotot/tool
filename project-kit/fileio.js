/* Project schedule files (the Gantt Chart Maker, the Project Schedule Network Diagram Maker and the S-Curve Generator).

   A project goes out as an Excel workbook and comes back in from one, so the
   reader keeps it on their own computer: nothing is sent anywhere.

     Plan        WBS, Task name, Duration, Milestone, Deadline, Predecessors,
                 Successors, Resources; then the plan the critical path
                 method works out (Scheduled start and finish, Total float,
                 Cost, Weight, Critical, Days late), as formulas.
     Actuals     the same rows (its WBS and Task name show the Plan's): the
                 Scheduled start beside the Actual start, the Scheduled
                 finish beside the Actual finish, % complete, the Planned
                 resources beside the Actual resources, then earned value
                 (BAC, EV, AC, ETC, EAC), the finish variance, the status and
                 what needs a look, as formulas.
     Resources   Resource, Type, Capacity, Unit price, Available from, to.
     Holidays    the days off when Business days are counted, each with the
                 day given in lieu when it falls on a weekend; beside them,
                 the Quick Start lists to copy from.
     Project     the project's own fields (name, start, status date, days
                 counted, weekend, in-lieu holidays, weight by), then the
                 schedule and earned value, worked out.
     How to use  what each column means and what Excel recalculates.

   Every date the formulas work out goes through a working-day number: the
   working days since the project's first one (NETWORKDAYS.INTL), turned back
   into a date by WORKDAY.INTL, over the Weekend pattern and the days off on
   the Holidays sheet. With Calendar days, every day is a working day, so the
   same formulas count calendar days. They repeat engine.js step by step, so
   a Duration, a Deadline, an actual date, a % complete, a resource or the
   status date changed in Excel moves everything that depends on it, as the
   tool would. The links are written into the formulas as cell references,
   so a link changed in Excel, or a row added, takes effect once the file is
   opened in the tool and downloaded again.

   The sheets' names, their headings and the order of the columns come from
   template.js, the one definition of the workbook. The workbook is written
   here (styles, dropdowns, grouped rows and formulas need no library) and
   read with SheetJS, fetched when a file is first opened. Reading is
   forgiving: headings in any order and case, dates as 2027-03-04, 4/3/2027,
   4 Mar 2027 or Excel's own, Yes/No/TRUE/1/x for a milestone. The Actuals
   are matched to the Plan by WBS code. Whatever cannot be read is reported
   by row and column, and the rest loads. Loaded as window.PSFile, or in Node
   through module.exports (the audit writes the files with it).            */
(function (global) {
  'use strict';
  var PS = global.PSched || (typeof require === 'function' ? require('./engine.js') : null);
  var HOLS = global.PSHolidays || (typeof require === 'function' ? require('./holidays.js') : null);
  var SHEETJS = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  var EXCEL_OFFSET = 25569;   // Excel's serial day of 1 January 1970
  var CREDIT = 'Created with tool.adjiebrotots.com';

  /* ── The layout: sheets, headings and their order, from template.js ── */
  var T = global.PSTemplate || (typeof require === 'function' ? require('./template.js') : null);
  var norm = T.norm;
  function cols(which) { return T.written(which).map(function (c) { return [c.key, c.heading, c.width, c.kind, c]; }); }
  function letters(list) { var m = {}; list.forEach(function (c, j) { m[c[0]] = T.colName(j); }); return m; }
  var PLAN = cols('plan'), PC = letters(PLAN);
  var ACT = cols('actuals'), AC = letters(ACT);
  var HOL = cols('holidays'), HC = letters(HOL);
  var colName = T.colName;
  var HEAD = 1, FIRST = 2;                 // the heading row, and the sheet row of the first task under it
  var NEG = -999999, POS = 999999;         // "no such limit", below or above any working day
  var MAX_ROW = 1000;                      // how far the dropdowns and checks reach
  var HROWS = 300;                         // holidays the Holidays sheet takes
  var RES_ROWS = 200;                      // resources a formula looks through
  function serial(day) { return day == null || !isFinite(day) ? '' : day + EXCEL_OFFSET; }
  function xmlEsc(v) {
    return String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  // A function over many terms, nested so no call passes Excel's 255 arguments.
  function fn(name, t) {
    if (t.length === 1) return t[0];
    if (t.length <= 200) return name + '(' + t.join(',') + ')';
    var out = [];
    for (var i = 0; i < t.length; i += 200) out.push(fn(name, t.slice(i, i + 200)));
    return fn(name, out);
  }
  function plus(n) { return n > 0 ? '+' + n : n < 0 ? String(n) : ''; }
  // "3 days", "1 day": a count of days as the tool writes it.
  function dayText(e) { return '(' + e + ')&IF((' + e + ')=1," day"," days")'; }
  // "3 Mar 2027", as the tool writes a date, in any language of Excel (TEXT's codes are not).
  function dateText(e) { return 'DAY(' + e + ')&" "&CHOOSE(MONTH(' + e + '),"' + PS.MONTHS.join('","') + '")&" "&YEAR(' + e + ')'; }
  function minus(n) { return plus(-n); }
  function sref(which) {
    var nm = T.sheet(which).name;
    return (/^[A-Za-z_][A-Za-z0-9_.]*$/.test(nm) ? nm : "'" + nm.replace(/'/g, "''") + "'") + '!';
  }

  /* ── Working days: a date's number, and a number's date ──
     i2d(i): the date of working day i, 0 being the project's first.
     d2i(d): the number of the working day that starts on the morning of d:
     the working days from the first one to the day before d.          */
  // WORKDAY.INTL and NETWORKDAYS.INTL (Excel 2010 on) are standard names in the file format (ISO 29500),
  // stored as written, with no _xlfn. in front.
  function i2d(i) { return 'WORKDAY.INTL(Anchor,' + i + ',Weekend,OffDays)'; }
  function d2i(d) {
    return 'IF(' + d + '>Anchor,NETWORKDAYS.INTL(Anchor,' + d + '-1,Weekend,OffDays),IF(' + d + '=Anchor,0,-NETWORKDAYS.INTL(' + d + ',Anchor-1,Weekend,OffDays)))';
  }

  /* ── Styles: each look registered once, by what it is made of ── */
  // The workbook's money cells as the page writes them: the project's currency in the number format (A$12,000; Rp 12,000).
  function moneyFormat(cur) {
    var c = PS.curText(cur);
    if (!c) return '';
    var q = c.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '');
    var pre = PS.moneyWrap('#,##0', c, false), neg = PS.moneyWrap('#,##0', c, true);
    function lit(t) { return t.replace(/\u00a0/g, ' ').replace(c, function () { return '&quot;' + q + '&quot;'; }); }
    return lit(pre) + ';' + lit(neg).replace(/^\u2212/, '-');
  }
  function Styles(cur) {
    var mfmt = moneyFormat(cur);
    var fonts = ['<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>'];
    var fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    var borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
    var xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], keys = { '{}': 0 };
    function at(list, x) { var i = list.indexOf(x); if (i < 0) { list.push(x); i = list.length - 1; } return i; }
    function get(o) {
      var key = JSON.stringify(o);
      if (keys[key] != null) return keys[key];
      var font = at(fonts, '<font>' + (o.b ? '<b/>' : '') + (o.i ? '<i/>' : '') + '<sz val="' + (o.sz || 11) + '"/>' +
        (o.color ? '<color rgb="FF' + o.color + '"/>' : '') + '<name val="Calibri"/><family val="2"/></font>');
      var fill = o.fill ? at(fills, '<fill><patternFill patternType="solid"><fgColor rgb="FF' + o.fill + '"/><bgColor indexed="64"/></patternFill></fill>') : 0;
      var border = o.line ? at(borders, '<border><left/><right/><top/><bottom style="thin"><color rgb="FF' + o.line + '"/></bottom><diagonal/></border>') : 0;
      var nf = o.fmt === 'date' ? 164 : o.fmt === 'int' ? 1 : o.fmt === 'text' ? 49 : o.fmt === 'dec1' ? 165 : o.fmt === 'dec2' ? 2 : o.fmt === 'money' ? (mfmt ? 166 : 3) : 0;
      var al = (o.h || o.v || o.wrap || o.indent) ? '<alignment' + (o.h ? ' horizontal="' + o.h + '"' : '') + (o.v ? ' vertical="' + o.v + '"' : '') +
        (o.wrap ? ' wrapText="1"' : '') + (o.indent ? ' indent="' + o.indent + '"' : '') + '/>' : '';
      xfs.push('<xf numFmtId="' + nf + '" fontId="' + font + '" fillId="' + fill + '" borderId="' + border + '" xfId="0"' +
        (nf ? ' applyNumberFormat="1"' : '') + (font ? ' applyFont="1"' : '') + (fill ? ' applyFill="1"' : '') + (border ? ' applyBorder="1"' : '') +
        (al ? ' applyAlignment="1">' + al + '</xf>' : '/>'));
      return (keys[key] = xfs.length - 1);
    }
    function xml(dxfs) {
      return XML_HEAD + '<styleSheet xmlns="' + NS_MAIN + '">' +
        '<numFmts count="' + (mfmt ? 3 : 2) + '"><numFmt numFmtId="164" formatCode="d mmm yyyy"/><numFmt numFmtId="165" formatCode="0.0"/>' + (mfmt ? '<numFmt numFmtId="166" formatCode="' + mfmt + '"/>' : '') + '</numFmts>' +
        '<fonts count="' + fonts.length + '">' + fonts.join('') + '</fonts>' +
        '<fills count="' + fills.length + '">' + fills.join('') + '</fills>' +
        '<borders count="' + borders.length + '">' + borders.join('') + '</borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="' + xfs.length + '">' + xfs.join('') + '</cellXfs>' +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
        '<dxfs count="' + dxfs.length + '">' + dxfs.join('') + '</dxfs>' +
        '<tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/></styleSheet>';
    }
    return { get: get, xml: xml };
  }
  var XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  var NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  var NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  var INK = '1F2937', NAVY = '1F3A5F', ACT_HEAD = '1E5E45', CALC_HEAD = 'D9DEE7', HELP_HEAD = 'EEF0F4', CALC = 'F3F5F8', RULE = '9AA5B4';
  // Conditional formats, by number: 0 a critical row (pale red), 1 a missed deadline (bold on yellow),
  // 2 a figure below plan or a late finish (red), 3 something to look at (yellow),
  // 4 a date later than planned (red), 5 a date earlier than planned (blue), 6 float below zero (bold dark yellow).
  // Critical is red and a problem yellow, as in the tool, so the two stay apart for colour-blind readers.
  // Numbers, not meanings, are what the rules below name: a new format is added at the end.
  var DXF = [
    '<dxf><fill><patternFill><bgColor rgb="FFFDE2E1"/></patternFill></fill></dxf>',
    '<dxf><font><b/><color rgb="FF7A4A00"/></font><fill><patternFill><bgColor rgb="FFFFE680"/></patternFill></fill></dxf>',
    '<dxf><font><b/><color rgb="FFC00000"/></font></dxf>',
    '<dxf><font><b/><color rgb="FF7A4A00"/></font><fill><patternFill><bgColor rgb="FFFFE680"/></patternFill></fill></dxf>',
    '<dxf><font><color rgb="FFC00000"/></font></dxf>',
    '<dxf><font><color rgb="FF0052CC"/></font></dxf>',
    '<dxf><font><b/><color rgb="FF7A4A00"/></font></dxf>'
  ];

  /* ── A cell: { v } a value, { f, v } a formula and the value it gives,
     { f, v, arr } an array formula (worked out over a range, in every
     version of Excel, as Ctrl+Shift+Enter enters it) ── */
  function cellXml(ref, c) {
    if (!c) return '';
    var s = c.s ? ' s="' + c.s + '"' : '', v = c.v;
    if (c.f != null) {
      var t = '', val = '', fo = c.arr ? '<f t="array" ref="' + ref + '">' : '<f>';
      if (typeof v === 'boolean') { t = ' t="b"'; val = '<v>' + (v ? 1 : 0) + '</v>'; }
      else if (typeof v === 'number' && isFinite(v)) val = '<v>' + v + '</v>';
      else if (v != null) { t = ' t="str"'; val = '<v>' + xmlEsc(v) + '</v>'; }
      return '<c r="' + ref + '"' + s + t + '>' + fo + xmlEsc(c.f) + '</f>' + val + '</c>';
    }
    if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '"' + s + '><v>' + v + '</v></c>';
    if (typeof v === 'boolean') return '<c r="' + ref + '"' + s + ' t="b"><v>' + (v ? 1 : 0) + '</v></c>';
    if (v == null || v === '') return c.s ? '<c r="' + ref + '"' + s + '/>' : '';
    return '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>';
  }
  /* o: { rows: [{ cells: [], lvl, ht }], cols: [{ w, s, hidden }], freeze: { x, y }, outline, cf: [], dv: [], selected, tab } */
  function sheetXml(o) {
    var nCols = Math.max(1, o.cols.length), maxLvl = 0, x = XML_HEAD + '<worksheet xmlns="' + NS_MAIN + '" xmlns:r="' + NS_R + '">';
    o.rows.forEach(function (r) { if (r.lvl > maxLvl) maxLvl = r.lvl; });
    if (o.outline || o.fit || o.tab) x += '<sheetPr>' + (o.tab ? '<tabColor rgb="FF' + o.tab + '"/>' : '') + (o.outline ? '<outlinePr summaryBelow="0"/>' : '') + (o.fit ? '<pageSetUpPr fitToPage="1"/>' : '') + '</sheetPr>';
    x += '<dimension ref="A1:' + colName(nCols - 1) + Math.max(1, o.rows.length) + '"/>';
    x += '<sheetViews><sheetView workbookViewId="0"' + (o.selected ? ' tabSelected="1"' : '') + '>';
    if (o.freeze) {
      var fx = o.freeze.x || 0, fy = o.freeze.y || 0, tl = colName(fx) + (fy + 1);
      var pane = fx && fy ? 'bottomRight' : fy ? 'bottomLeft' : 'topRight';
      x += '<pane' + (fx ? ' xSplit="' + fx + '"' : '') + (fy ? ' ySplit="' + fy + '"' : '') + ' topLeftCell="' + tl + '" activePane="' + pane + '" state="frozen"/>' +
        '<selection pane="' + pane + '" activeCell="' + tl + '" sqref="' + tl + '"/>';
    }
    x += '</sheetView></sheetViews>';
    x += '<sheetFormatPr defaultRowHeight="15"' + (maxLvl ? ' outlineLevelRow="' + maxLvl + '"' : '') + '/>';
    x += '<cols>' + o.cols.map(function (c, j) {
      return '<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="' + c.w + '" customWidth="1"' + (c.s ? ' style="' + c.s + '"' : '') + (c.hidden ? ' hidden="1"' : '') + '/>';
    }).join('') + '</cols>';
    x += '<sheetData>' + o.rows.map(function (r, i) {
      return '<row r="' + (i + 1) + '"' + (r.lvl ? ' outlineLevel="' + r.lvl + '"' : '') + (r.ht ? ' ht="' + r.ht + '" customHeight="1"' : '') + '>' +
        r.cells.map(function (c, j) { return cellXml(colName(j) + (i + 1), c); }).join('') + '</row>';
    }).join('') + '</sheetData>';
    (o.cf || []).forEach(function (c) { x += c; });
    if (o.dv && o.dv.length) x += '<dataValidations count="' + o.dv.length + '">' + o.dv.join('') + '</dataValidations>';
    x += '<pageMargins left="0.5" right="0.5" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>';
    if (o.fit) x += '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>';
    if (o.footer) x += '<headerFooter><oddFooter>' + xmlEsc(o.footer) + '</oddFooter></headerFooter>';
    /* Excel's green triangles, off: each row's formulas differ by design (a task's links are written
       into them, and a phase sums the rows under it), so "Inconsistent formula" would mark nearly every
       cell; a WBS code such as 1 is text on purpose; and the working reads cells that may be blank. */
    x += '<ignoredErrors><ignoredError sqref="A1:' + colName(nCols - 1) + Math.max(o.rows.length, MAX_ROW) + '" formula="1" formulaRange="1" ' +
      'unlockedFormula="1" emptyCellReference="1" numberStoredAsText="1"/></ignoredErrors>';
    x += '</worksheet>';
    return x;
  }
  function xmlText(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function listCheck(range, items) {
    return '<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="' + range + '"><formula1>"' + items.join(',') + '"</formula1></dataValidation>';
  }
  function numCheck(range, what, msg) {
    return '<dataValidation type="decimal" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" errorStyle="warning" errorTitle="' + xmlText(what) +
      '" error="' + xmlText(msg || 'A number, 0 or more.') + '" sqref="' + range + '"><formula1>0</formula1></dataValidation>';
  }
  function pctCheck(range) {
    return '<dataValidation type="decimal" operator="between" allowBlank="1" showErrorMessage="1" errorStyle="warning" errorTitle="% complete" ' +
      'error="A number from 0 to 100: 45 is 45% complete." sqref="' + range + '"><formula1>0</formula1><formula2>100</formula2></dataValidation>';
  }
  function dateCheck(range) {
    return '<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorStyle="warning" errorTitle="Date" ' +
      'error="Enter a date, such as 4 Mar 2027." sqref="' + range + '"><formula1>1</formula1></dataValidation>';
  }
  function cfRule(range, dxf, prio, formula) {
    return '<conditionalFormatting sqref="' + range + '"><cfRule type="expression" dxfId="' + dxf + '" priority="' + prio + '"><formula>' + xmlText(formula) + '</formula></cfRule></conditionalFormatting>';
  }

  // The forecast method as the Project sheet writes it (project.etcBy).
  var ETC_WORD = { budget: 'Budget rate', cpi: 'CPI', cpispi: 'CPI × SPI' };
  /* ── The Project sheet's rows: a field's row, and the names the formulas read ── */
  var PF = T.sheet('project').fields;
  var PROW = {};
  PF.forEach(function (f, i) { PROW[f.key] = i + 1; });
  // The worked-out rows, after the fields and a gap: [key, label, name the formulas know it by].
  var WORK = [
    ['startU', 'Project start used (calculated)', 'StartUsed'],
    ['statusU', 'Status date used (calculated)', 'StatusUsed'],
    ['biz', 'Business days (calculated)', 'Biz'],
    ['lieuU', 'In-lieu days given (calculated)', 'Lieu'],
    ['weekend', 'Weekend pattern, Monday to Sunday (calculated)', 'Weekend'],
    ['anchor', 'First working day, working day 0 (calculated)', 'Anchor'],
    ['dd', 'The day after the status date, as a working day (calculated)', 'DataIdx'],
    ['anyAct', 'Any task has an actual, so tasks not started move past the status date (calculated)', 'AnyActual'],
    ['pend', 'The day after the planned finish, as a working day (calculated)', 'PlanEnd'],
    ['wby', 'Tasks weighted by (calculated)', 'WeightBy'],
    ['div', 'The work left is divided by, for ETC (calculated)', 'EtcDiv']
  ];
  var SUMMARY = [
    ['sec', 'Schedule (calculated)'],
    ['pStart', 'Planned start (calculated)'],
    ['pFinish', 'Planned finish (calculated)'],
    ['fFinish', 'Forecast finish (calculated)'],
    ['fVar', 'Finish variance (calculated)'],
    ['tasks', 'Tasks (calculated)'],
    ['crit', 'Critical tasks, in the plan (calculated)'],
    ['lateP', 'Deadlines the plan misses (calculated)'],
    ['lateU', 'Deadlines now forecast to be missed (calculated)'],
    ['flag', 'Tasks that need a look (calculated)'],
    ['gap', ''],
    ['sec', 'Earned value (calculated)'],
    ['bac', 'Budget at Completion (BAC) (calculated)', 'TaskCost'],
    ['pv', 'Planned Value (PV), to the status date (calculated)'],
    ['ev', 'Earned Value (EV) (calculated)'],
    ['ac', 'Actual Cost (AC) (calculated)'],
    ['sv', 'Schedule Variance (SV) = EV - PV (calculated)'],
    ['spi', 'Schedule Performance Index (SPI) = EV / PV (calculated)'],
    ['cv', 'Cost Variance (CV) = EV - AC (calculated)'],
    ['cpi', 'Cost Performance Index (CPI) = EV / AC (calculated)'],
    ['etc', 'Estimate to Complete (ETC) = (BAC - EV) / the forecast index (calculated)'],
    ['eac', 'Estimate at Completion (EAC) = AC + ETC (calculated)'],
    ['vac', 'Variance at Completion (VAC) = BAC - EAC (calculated)'],
    ['tcpi', 'To-Complete Performance Index (TCPI) = (BAC - EV) / (BAC - AC) (calculated)'],
    ['pct', '% complete (calculated)'],
    ['days', 'Task days, added up (calculated)', 'TaskDays']
  ];
  var WROW = {}, NAMES = {};
  (function () {
    var r = PF.length + 1;                         // a gap after the fields
    r++;                                           // the section heading
    WORK.forEach(function (w) { r++; WROW[w[0]] = r; NAMES[w[2]] = r; });
    r++;                                           // a gap
    SUMMARY.forEach(function (w) { r++; if (w[0] !== 'sec' && w[0] !== 'gap') WROW[w[0]] = r; if (w[2]) NAMES[w[2]] = r; });
  })();
  function pcell(key) { return sref('project') + '$B$' + (PROW[key] || WROW[key]); }

  /* ── Resources as a formula reads them, and a task's resources cell ── */
  function resRange(key) {
    var RC = T.written('resources').map(function (c) { return c.key; }), R1 = (T.sheet('resources').headerRow || 1) + 1;
    var L = colName(RC.indexOf(key));
    return sref('resources') + '$' + L + '$' + R1 + ':$' + L + '$' + (R1 + RES_ROWS - 1);
  }
  /* A resources cell, "Crew[2], Crane, Budget[4500]", as the tool reads it,
     matched against every name on the Resources sheet: the cell is put in
     capitals, its spaces taken out, ; read as , and [] as nothing, and a
     comma put at each end, so each name is looked for as ",NAME[" (an amount
     in brackets) or ",NAME," (no amount): "crew [2]" finds Crew, and Crew is
     never found inside "Crew lead". The amount is read with . as its decimal
     point in any language of Excel (MID(1/2,2,1) is the one Excel uses), and
     commas in it are thousands. Plain text functions (FIND, MID,
     SUBSTITUTE), so it works in Excel 2010 on, LibreOffice and Google Sheets
     alike, in array formulas (arr) so the IFs work over the whole range.   */
  var NM = 'SUBSTITUTE(UPPER(' + resRange('name') + ')," ","")';
  function asgText(cell) { return '","&SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(UPPER(' + cell + ')," ",""),";",","),"[]","")&","'; }
  function asgAt(cell) { return 'FIND(","&' + NM + '&"[",' + asgText(cell) + ')'; }
  function asgAmount(cell) {
    var txt = asgText(cell), at = asgAt(cell);
    return 'VALUE(SUBSTITUTE(SUBSTITUTE(MID(' + txt + ',' + at + '+LEN(' + NM + ')+2,FIND("]",' + txt + ',' + at + ')-' + at + '-LEN(' + NM + ')-2),",",""),".",MID(1/2,2,1)))';
  }
  function asgHas(cell) { var txt = asgText(cell); return '(ISNUMBER(FIND(","&' + NM + '&"[",' + txt + '))+ISNUMBER(FIND(","&' + NM + '&",",' + txt + ')))>0'; }
  // A task's planned cost: Money amounts, plus Man and Machine amounts a day (1 when none) x its days x the unit price.
  function costFormula(resCell, days) {
    var bare = 'ISNUMBER(FIND(","&' + NM + '&",",' + asgText(resCell) + '))';
    return 'SUM(IF(' + NM + '="",0,IF(' + resRange('type') + '="Money",IFERROR(' + asgAmount(resCell) + ',0),' +
      'IFERROR(' + asgAmount(resCell) + ',IF(' + bare + ',1,0))*' + days + '*IFERROR(' + resRange('price') + '*1,0))))';
  }
  /* A task's actual cost, as engine.js works it out: a resource named in the
     Actual resources at what it says (Money: the amount spent; Man and
     Machine: units a day for the working days run); one in the plan only, as
     planned (Money in step with % complete, Man and Machine at their planned
     amount a day); a task not started has spent nothing on Money. */
  function acFormula(aCell, pCell, st, p, ranW) {
    var inA = asgHas(aCell), inP = asgHas(pCell);
    var money = 'IF(' + inA + ',IFERROR(' + asgAmount(aCell) + ',0),IF(' + inP + ',IF(' + st + '="todo",0,IFERROR(' + asgAmount(pCell) + ',0)*' + p + '/100),0))';
    var rate = 'IF(' + inA + ',IFERROR(' + asgAmount(aCell) + ',1),IF(' + inP + ',IFERROR(' + asgAmount(pCell) + ',1),0))';
    return 'SUM(IF(' + NM + '="",0,IF(' + resRange('type') + '="Money",' + money + ',' + rate + '*' + ranW + '*IFERROR(' + resRange('price') + '*1,0))))';
  }

  /* ── Looks ── */
  function heads(st) {
    return { in: st.get({ b: true, color: 'FFFFFF', fill: NAVY, h: 'center', v: 'center', wrap: true }),
      act: st.get({ b: true, color: 'FFFFFF', fill: ACT_HEAD, h: 'center', v: 'center', wrap: true }),
      calc: st.get({ b: true, color: INK, fill: CALC_HEAD, line: RULE, h: 'center', v: 'center', wrap: true }),
      help: st.get({ i: true, color: '6B7280', fill: HELP_HEAD, h: 'center', v: 'center', wrap: true }) };
  }
  var DATE_KEYS = /^(deadline|aStart|aFinish|sStart|sFinish|as|af|fstd)$/;
  var INT_KEYS = /^(dU|tf|late|es|ef|endT|cap|lf|ls|vari|should|sES|sEF|uES|uEF|ranW|lateU|dS|dF)$/;
  var MONEY_KEYS = /^(cost|bac|ev|ac|etc|eac|pv)$/;
  var CENTER_KEYS = /^(ms|crit|dur|dU|tf|late|pct|wt|vari|isMs|endSide|leaf|st|p|shEnd|sEnd|uEnd|stx|has)$/;
  function look(st, kind, key, bold) {
    var o = { b: !!bold };
    if (kind !== 'in') o.fill = kind === 'calc' ? CALC : null;
    if (DATE_KEYS.test(key)) o.fmt = 'date';
    else if (INT_KEYS.test(key)) o.fmt = 'int';
    else if (key === 'wbs') o.fmt = 'text';
    else if (MONEY_KEYS.test(key)) o.fmt = 'money';
    else if (key === 'wt' || key === 'p') o.fmt = 'dec1';
    if (CENTER_KEYS.test(key)) o.h = 'center';
    if (!o.fill) delete o.fill;
    if (!o.b) delete o.b;
    return st.get(o);
  }
  function kindIn(list, key) { for (var j = 0; j < list.length; j++) if (list[j][0] === key) return list[j][3]; return 'in'; }
  function dateCell(v) { if (!v) return ''; var d = PS.parseDate(v); return d == null ? String(v) : serial(d); }

  /* ── What both task sheets need: the rows, their phases and links ── */
  function frame(project, S) {
    var R = S.rows, n = R.length, ol = S.outline, codeOf = {}, resById = {};
    project.rows.forEach(function (r, i) { codeOf[r.id] = R[i].code; });
    (project.res || []).forEach(function (r) { resById[r.id] = r; });
    function within(j, i) { for (var p = ol.parent[j]; p >= 0; p = ol.parent[p]) if (p === i) return true; return false; }
    function last(i) { var b = i; while (b + 1 < n && within(b + 1, i)) b++; return b; }
    function asgText(list) {
      return (list || []).filter(function (q) { return resById[q.r]; }).map(function (q) { return resById[q.r].name + (q.q != null ? '[' + q.q + ']' : ''); }).join(', ');
    }
    return { R: R, n: n, ol: ol, codeOf: codeOf, last: last, asgText: asgText, P0W: S.cal.idx(S.p0) };
  }

  /* ── The Plan sheet: the critical path method, in working days ── */
  function planSheet(project, S, st, F) {
    var R = F.R, n = F.n, lastRow = n + HEAD, H = heads(st), P0W = F.P0W;
    function at(key, i) { return PC[key] + (i + FIRST); }
    function span(key, a, b) { return PC[key] + (a + FIRST) + ':' + PC[key] + (b + FIRST); }
    function linkCell(list) { return list.map(function (L) { return PS.linkText(L.code, L.type, L.lag); }).join(', '); }
    var rows = [];
    rows.push({ ht: 48, cells: PLAN.map(function (c) {
      if (c[0] === 'dur') return { v: S.cal.biz ? 'Duration (working days)' : 'Duration (days)', f: 'IF(Biz,"Duration (working days)","Duration (days)")', s: H.in };
      return { v: c[1], s: H[c[3]] };
    }) });
    R.forEach(function (x, i) {
      var r = project.rows[i], bold = x.isParent, c = {};
      function put(key, v, f) { c[key] = { v: v, f: f, s: key === 'name' ? st.get({ b: bold || undefined, h: 'left', indent: Math.min(x.level, 15) || undefined }) : look(st, kindIn(PLAN, key), key, bold) }; }
      var preds = project.links.filter(function (L) { return L.to === r.id && F.codeOf[L.from]; }).map(function (L) { return { code: F.codeOf[L.from], type: L.type, lag: L.lag }; });
      var succs = project.links.filter(function (L) { return L.from === r.id && F.codeOf[L.to]; }).map(function (L) { return { code: F.codeOf[L.to], type: L.type, lag: L.lag }; });
      put('wbs', x.code);
      put('name', r.name || '');
      put('pred', linkCell(preds));
      put('succ', linkCell(succs));
      var E = at('es', i), EF = at('ef', i), DU = at('dU', i), ES = at('endSide', i), CP = at('cap', i), LF = at('lf', i), LS = at('ls', i), TF = at('tf', i);
      if (x.isParent) {
        var a = i + 1, b = F.last(i);
        ['dur', 'ms', 'deadline', 'res'].forEach(function (k) { put(k, ''); });
        put('isMs', false);
        put('es', x.esW - P0W, 'MIN(' + span('es', a, b) + ')');
        put('ef', x.efW - P0W, 'MAX(' + span('ef', a, b) + ')');
        put('dU', x.efW - x.esW, EF + '-' + E);
        put('endT', '');
        put('endSide', false);
        put('cap', '');
        put('ls', x.lsW - P0W, 'MIN(' + span('ls', a, b) + ')');
        put('lf', x.lfW - P0W, 'MAX(' + span('lf', a, b) + ')');
        put('sStart', serial(PS.startShown(x)), 'MIN(' + span('sStart', a, b) + ')');
        put('sFinish', serial(PS.finishShown(x)), 'MAX(' + span('sFinish', a, b) + ')');
        put('tf', x.tf, 'MIN(' + span('tf', a, b) + ')');
        put('crit', x.critical ? 'Yes' : 'No', 'IF(COUNTIF(' + span('crit', a, b) + ',"Yes")>0,"Yes","No")');
        put('late', x.late || 0, 'MAX(' + span('late', a, b) + ')');
        put('cost', x.cost, 'SUMIF(' + span('leaf', a, b) + ',1,' + span('cost', a, b) + ')');
        put('wt', x.weight * 100, 'SUMIF(' + span('leaf', a, b) + ',1,' + span('wt', a, b) + ')');
        put('leaf', 0);
      } else {
        var Cd = at('dur', i), Cm = at('ms', i), Dl = at('deadline', i), Q = at('isMs', i);
        put('dur', r.dur == null || r.dur === '' ? '' : r.dur);
        put('ms', r.ms ? 'Yes' : 'No');
        put('deadline', dateCell(r.deadline));
        put('res', F.asgText(r.asg));
        put('isMs', x.D === 0, 'OR(' + Cm + '="Yes",' + Cm + '=TRUE,AND(ISNUMBER(' + Cd + '),' + Cd + '>=0,ROUND(N(' + Cd + '),0)=0))');
        put('dU', x.D, 'IF(' + Q + ',0,IF(AND(ISNUMBER(' + Cd + '),' + Cd + '>=0),ROUND(' + Cd + ',0),1))');
        // Forward pass: the latest a predecessor allows, the project's first working day at the earliest.
        var t0 = ['0'], tE = [String(NEG)];
        x.preds.forEach(function (e) {
          var pES = at('es', e.a), pEF = at('ef', e.a), g = plus(e.lag);
          // A finish is the end of a day from a task, or from a milestone that reads so.
          var fe = function (v) { return 'IF(OR(' + at('dU', e.a) + '>0,' + at('endSide', e.a) + '),' + v + ',' + NEG + ')'; };
          if (e.type === 'FS') { t0.push(pEF + g); tE.push(fe(pEF + g)); }
          else if (e.type === 'SS') t0.push(pES + g);
          else if (e.type === 'FF') { t0.push(pEF + g + '-' + DU); tE.push(fe(pEF + g + '-' + DU)); }
          else t0.push(pES + g + '-' + DU);
        });
        put('es', x.esW - P0W, fn('MAX', t0));
        put('ef', x.efW - P0W, E + '+' + DU);
        var vE = [NEG];
        x.preds.forEach(function (e) {
          var P = R[e.a], fin = P.D > 0 || !!P.endSide;
          if (e.type === 'FS') vE.push(fin ? P.efW + e.lag - P0W : NEG); else if (e.type === 'FF') vE.push(fin ? P.efW + e.lag - x.D - P0W : NEG);
        });
        put('endT', Math.max.apply(null, vE), fn('MAX', tE));
        // A milestone sits at the end of a day when a finish-side link sets its time, never before the project start.
        put('endSide', !!x.endSide, 'AND(' + DU + '=0,' + E + '>0,' + at('endT', i) + '=' + E + ')');
        var capV = x.deadline != null ? S.cal.idx(x.deadline + 1) - (x.D === 0 && !x.endSide ? 1 : 0) - P0W : POS;
        put('cap', capV, 'IF(ISNUMBER(' + Dl + '),' + d2i(Dl + '+1') + '-IF(AND(' + DU + '=0,NOT(' + ES + ')),1,0),' + POS + ')');
        // Backward pass.
        var tL = ['PlanEnd', CP];
        x.succs.forEach(function (e) {
          var g = minus(e.lag), sLS = at('ls', e.b), sLF = at('lf', e.b);
          if (e.type === 'FS') tL.push(sLS + g);
          else if (e.type === 'SS') tL.push(sLS + g + '+' + DU);
          else if (e.type === 'FF') tL.push(sLF + g);
          else tL.push(sLF + g + '+' + DU);
        });
        put('lf', x.lfW - P0W, fn('MIN', tL));
        put('ls', x.lsW - P0W, LF + '-' + DU);
        put('tf', x.tf, LS + '-' + E);
        var ms = 'IF(' + ES + ',' + i2d(E + '-1') + ',' + i2d(E) + ')';
        put('sStart', serial(PS.startShown(x)), 'IF(' + DU + '=0,' + ms + ',' + i2d(E) + ')');
        put('sFinish', serial(PS.finishShown(x)), 'IF(' + DU + '=0,' + ms + ',' + i2d(EF + '-1') + ')');
        put('crit', x.critical ? 'Yes' : 'No', 'IF(' + TF + '<=0,"Yes","No")');
        put('late', x.late || 0, 'IF(ISNUMBER(' + Dl + '),MAX(0,' + EF + '-' + CP + '),0)');
        // Its cost, read from the Resources cell as it stands, so a resource added, removed or changed counts at once.
        put('cost', x.cost, costFormula(at('res', i), DU));
        c.cost.arr = true;
        put('wt', x.weight * 100, 'IF(WeightBy="Cost",IF(TaskCost>0,' + at('cost', i) + '/TaskCost,0),IF(TaskDays>0,' + DU + '/TaskDays,0))*100');
        put('leaf', 1);
      }
      rows.push({ lvl: Math.min(7, x.level), cells: PLAN.map(function (o) { return c[o[0]] || null; }) });
    });
    var all = function (key) { return PC[key] + FIRST + ':' + PC[key] + Math.max(FIRST, lastRow); };
    var reach = function (key) { return PC[key] + FIRST + ':' + PC[key] + MAX_ROW; };
    var lastCalc = PLAN.filter(function (c) { return c[3] === 'calc'; }).map(function (c) { return c[0]; }).pop();
    return {
      xml: sheetXml({
        rows: rows, freeze: { x: 2, y: HEAD }, outline: true, fit: true, selected: true, tab: NAVY, footer: '&L' + CREDIT,
        cols: PLAN.map(function (o) {
          var key = o[0], s = 0;
          if (key === 'deadline') s = st.get({ fmt: 'date' });
          else if (key === 'wbs') s = st.get({ fmt: 'text' });
          else if (key === 'ms' || key === 'dur') s = st.get({ h: 'center' });
          return { w: o[2], s: s, hidden: o[3] === 'help' };
        }),
        cf: n ? [
          cfRule(all('late'), 1, 1, PC.late + FIRST + '>0'),
          cfRule(all('tf'), 6, 2, PC.tf + FIRST + '<0'),
          cfRule('A' + FIRST + ':' + PC[lastCalc] + lastRow, 0, 3, '$' + PC.crit + FIRST + '="Yes"')
        ] : [],
        dv: [listCheck(reach('ms'), ['Yes', 'No']), numCheck(reach('dur'), 'Duration', 'Days, 0 or more: 0 is a milestone.'), dateCheck(reach('deadline'))]
      }),
      all: all
    };
  }

  /* ── The Actuals sheet: the schedule as it stands on the status date ── */
  function actualsSheet(project, S, st, F) {
    var R = F.R, n = F.n, lastRow = n + HEAD, H = heads(st), P0W = F.P0W, DD = S.ddW - P0W, SD = S.status;
    var pl = sref('plan');
    function at(key, i) { return AC[key] + (i + FIRST); }
    function pat(key, i) { return pl + PC[key] + (i + FIRST); }
    function span(key, a, b) { return AC[key] + (a + FIRST) + ':' + AC[key] + (b + FIRST); }
    function pspan(key, a, b) { return pl + PC[key] + (a + FIRST) + ':' + PC[key] + (b + FIRST); }
    var rows = [];
    rows.push({ ht: 48, cells: ACT.map(function (c) {
      if (c[0] === 'vari') return { v: 'Finish variance, ' + (S.cal.biz ? 'working days' : 'days') + ' (calculated)', f: 'IF(Biz,"Finish variance, working days (calculated)","Finish variance, days (calculated)")', s: H.calc };
      return { v: c[1], s: H[c[3] === 'in' && !c[4].mirror ? 'act' : c[3] === 'in' ? 'in' : c[3]] };
    }) });
    R.forEach(function (x, i) {
      var r = project.rows[i], bold = x.isParent, c = {};
      function put(key, v, f) { c[key] = { v: v, f: f, s: key === 'name' ? st.get({ b: bold || undefined, h: 'left', indent: Math.min(x.level, 15) || undefined }) : look(st, kindIn(ACT, key), key, bold) }; }
      put('wbs', x.code, 'IF(' + pat('wbs', i) + '="","",' + pat('wbs', i) + ')');
      put('name', r.name || '', 'IF(' + pat('name', i) + '="","",' + pat('name', i) + ')');
      var u = x.u || {}, s = x.s || {};
      if (x.isParent) {
        var a = i + 1, b = F.last(i), L = pspan('leaf', a, b), leaves = 'COUNTIF(' + L + ',1)';
        put('sStart', serial(s.shS), 'MIN(' + span('sStart', a, b) + ')');
        put('sFinish', serial(x.sched.shF), 'MAX(' + span('sFinish', a, b) + ')');
        c.aStart = { v: serial(x.aStart), s: st.get({ b: true, fill: CALC, fmt: 'date' }), f: 'IF(COUNT(' + span('as', a, b) + ')=0,"",MIN(' + span('as', a, b) + '))' };
        c.aFinish = { v: serial(x.aFinish), s: st.get({ b: true, fill: CALC, fmt: 'date' }), f: 'IF(COUNTIF(' + span('st', a, b) + ',"done")<' + leaves + ',"",MAX(' + span('af', a, b) + '))' };
        var Ps = span('p', a, b), Ws = pspan('wt', a, b);
        c.pct = { v: x.pct, s: st.get({ b: true, fill: CALC, fmt: 'dec1', h: 'center' }),
          f: 'IF(SUMIF(' + L + ',1,' + Ws + ')>0,SUMPRODUCT((' + L + '=1)*' + Ps + '*' + Ws + ')/SUMIF(' + L + ',1,' + Ws + '),SUMPRODUCT((' + L + '=1)*' + Ps + ')/MAX(1,' + leaves + '))' };
        put('pres', '');
        put('ares', '');
        ['bac', 'ev', 'ac', 'etc', 'eac', 'pv'].forEach(function (k) { put(k, x[k], 'SUMIF(' + L + ',1,' + span(k, a, b) + ')'); });
        put('uES', u.esW - P0W, 'MIN(' + span('uES', a, b) + ')');
        put('uEF', u.efW - P0W, 'MAX(' + span('uEF', a, b) + ')');
        put('vari', x.vari, 'MAX(' + span('uEF', a, b) + ')-MAX(' + pspan('ef', a, b) + ')');
        put('st', 'phase');
        put('p', x.pct, at('pct', i));
        put('stx', x.st === 'done' ? 'Done' : x.st === 'run' ? 'Under way' : 'Not started',
          'IF(COUNTIF(' + span('st', a, b) + ',"done")=' + leaves + ',"Done",IF(COUNTIF(' + span('st', a, b) + ',"done")+COUNTIF(' + span('st', a, b) + ',"run")>0,"Under way","Not started"))');
        var nFlag = 0;
        for (var j = a; j <= b; j++) if (!R[j].isParent && R[j].problem) nFlag++;
        var fc = 'COUNTIFS(' + L + ',1,' + span('flags', a, b) + ',"?*")';
        put('flags', nFlag ? nFlag + (nFlag === 1 ? ' task needs' : ' tasks need') + ' a look' : '', 'IF(' + fc + '=0,"",' + fc + '&IF(' + fc + '=1," task needs a look"," tasks need a look"))');
        put('fstd', serial(u.shF), 'MAX(' + span('fstd', a, b) + ')');
        put('dS', c.sStart.v - serial(PS.startShown(x)), at('sStart', i) + '-' + pat('sStart', i));
        put('dF', c.sFinish.v - serial(PS.finishShown(x)), at('sFinish', i) + '-' + pat('sFinish', i));
        put('has', false);
      } else {
        var Dn = pat('dU', i), PES = pat('es', i), PEF = pat('ef', i), PEnd = pat('endSide', i), PCap = pat('cap', i), Dl = pat('deadline', i);
        var As = at('aStart', i), Af = at('aFinish', i), Pc = at('pct', i);
        var ST = at('st', i), Pp = at('p', i), SH = at('should', i), SHE = at('shEnd', i), SES = at('sES', i), SEN = at('sEnd', i), SEF = at('sEF', i);
        var AS = at('as', i), AF = at('af', i), UES = at('uES', i), UEF = at('uEF', i), UEN = at('uEnd', i), RAN = at('ranW', i);
        put('aStart', dateCell(r.aStart));
        put('aFinish', dateCell(r.aFinish));
        put('pct', x.pctIn == null ? '' : x.pctIn);
        put('pres', F.asgText(r.asg), 'IF(' + pat('res', i) + '="","",' + pat('res', i) + ')');
        put('ares', F.asgText(r.aAsg));
        var given = 'OR(ISNUMBER(' + As + '),ISNUMBER(' + Af + '),N(' + Pc + ')>0)';
        put('st', x.st, 'IF(' + Dn + '=0,IF(' + given + ',"done","todo"),IF(OR(ISNUMBER(' + Af + '),N(' + Pc + ')>=100),"done",IF(OR(ISNUMBER(' + As + '),N(' + Pc + ')>0),"run","todo")))');
        put('p', x.pct, 'IF(' + ST + '="done",100,MIN(100,MAX(0,N(' + Pc + '))))');
        // When it could start, from when its predecessors really ran (or now will).
        var t0 = ['0'], tE = [String(NEG)], fin = [], seq = [];
        x.preds.forEach(function (e) {
          var pES = at('uES', e.a), pEF = at('uEF', e.a), g = plus(e.lag);
          var fe = function (v) { return 'IF(OR(' + pat('dU', e.a) + '>0,' + at('uEnd', e.a) + '),' + v + ',' + NEG + ')'; };
          if (e.type === 'FS') { t0.push(pEF + g); tE.push(fe(pEF + g)); seq.push({ c: at('st', e.a) + '<>"done"', code: pat('wbs', e.a), word: ' finished' }); }
          else if (e.type === 'SS') { t0.push(pES + g); seq.push({ c: at('st', e.a) + '="todo"', code: pat('wbs', e.a), word: ' started' }); }
          else if (e.type === 'FF') { t0.push(pEF + g + '-' + Dn); tE.push(fe(pEF + g + '-' + Dn)); fin.push(pEF + g); }
          else { t0.push(pES + g + '-' + Dn); fin.push(pES + g); }
        });
        put('should', x.should - P0W, fn('MAX', t0));
        put('shEnd', !!x.shouldEnd, 'AND(' + Dn + '=0,' + SH + '>0,' + fn('MAX', tE) + '=' + SH + ')');
        // Once any task has an actual, a task not started cannot start before the status date is over.
        var push = 'AND(AnyActual,' + ST + '="todo",OR(' + SH + '<DataIdx,AND(' + SH + '=DataIdx,' + SHE + ')))';
        put('sES', s.esW - P0W, 'IF(' + push + ',DataIdx,' + SH + ')');
        put('sEnd', !!s.endSide, 'IF(' + push + ',FALSE,' + SHE + ')');
        put('sEF', s.efW - P0W, SES + '+' + Dn);
        var msS = 'IF(' + SEN + ',' + i2d(SES + '-1') + ',' + i2d(SES) + ')';
        var sFinS = 'IF(' + Dn + '=0,' + msS + ',' + i2d(SEF + '-1') + ')';
        // The actual dates used: as typed (the earlier one first), else as the schedule gives them, never after the status date.
        var aS = 'IF(AND(ISNUMBER(' + As + '),ISNUMBER(' + Af + ')),MIN(' + As + ',' + Af + '),' + As + ')';
        var aF = 'IF(AND(ISNUMBER(' + As + '),ISNUMBER(' + Af + ')),MAX(' + As + ',' + Af + '),' + Af + ')';
        var asV = x.st === 'todo' ? '' : serial(x.st === 'done' ? (u.es != null ? (x.D === 0 ? u.ef - 1 : u.es) : null) : u.es);
        // A milestone happens once: on its Actual finish, else the date typed as its Actual start.
        put('af', x.st === 'done' ? serial(u.ef - 1) : '', 'IF(' + ST + '<>"done","",IF(ISNUMBER(' + Af + '),' + aF + ',IF(AND(' + Dn + '=0,ISNUMBER(' + As + ')),' + As + ',MIN(' + sFinS + ',StatusUsed))))');
        put('as', asV, 'IF(' + ST + '="todo","",IF(AND(' + ST + '="done",' + Dn + '=0),' + AF + ',IF(ISNUMBER(' + As + '),' + aS + ',IF(' + ST + '="done",MIN(' + AF + ',' + i2d(d2i(AF + '+1') + '-' + Dn) + '),' +
          'MIN(IF(' + Dn + '=0,' + msS + ',' + i2d(SES) + '),StatusUsed)))))');
        // Now: where it really ran, or runs from here.
        var rem = 'MAX(1,ROUND(' + Dn + '*(1-' + Pp + '/100),0))';
        var runEF = fin.length ? fn('MAX', ['MAX(DataIdx,' + UES + ')+' + rem].concat(fin)) : 'MAX(DataIdx,' + UES + ')+' + rem;
        put('uES', u.esW - P0W, 'IF(' + ST + '="todo",' + SES + ',IF(AND(' + ST + '="done",' + Dn + '=0),MAX(' + d2i(AS) + ',' + d2i(AF + '+1') + '),' + d2i(AS) + '))');
        put('uEF', u.efW - P0W, 'IF(' + ST + '="todo",' + SEF + ',IF(' + ST + '="done",MAX(' + UES + ',' + d2i(AF + '+1') + '),' + runEF + '))');
        put('uEnd', !!u.endSide, 'IF(' + ST + '="todo",' + SEN + ',' + Dn + '=0)');
        var ranV = x.st === 'todo' ? 0 : x.st === 'done' ? u.dW : Math.max(0, S.ddW - u.esW);
        put('ranW', ranV, 'IF(' + ST + '="todo",0,IF(' + ST + '="done",' + UEF + '-' + UES + ',MAX(0,DataIdx-' + UES + ')))');
        var msU = 'IF(' + UEN + ',' + i2d(UES + '-1') + ',' + i2d(UES) + ')';
        var finU = 'IF(' + Dn + '=0,' + msU + ',' + i2d(UEF + '-1') + ')';
        put('sStart', serial(PS.startShown(Object.assign({ D: x.D }, s))), 'IF(' + Dn + '=0,' + msS + ',' + i2d(SES) + ')');
        put('sFinish', serial(PS.finishShown(Object.assign({ D: x.D }, x.st === 'done' ? s : u))), 'IF(' + ST + '="done",' + sFinS + ',' + finU + ')');
        put('fstd', serial(PS.finishShown(Object.assign({ D: x.D }, u))), 'IF(' + ST + '="done",' + AF + ',' + finU + ')');
        // Earned value, in the money the Resources give.
        var BAC = at('bac', i);
        put('bac', x.bac, pat('cost', i));
        put('pv', x.pv, 'IF(' + Dn + '>0,' + BAC + '*MIN(' + Dn + ',MAX(0,DataIdx-' + PES + '))/' + Dn + ',' + BAC + '*IF(IF(' + PEnd + ',' + PEF + '-1,' + PEF + ')<DataIdx,1,0))');
        put('ev', x.ev, BAC + '*' + Pp + '/100');
        put('ac', x.ac, acFormula(at('ares', i), pat('res', i), ST, Pp, RAN));
        c.ac.arr = true;
        put('etc', x.etc, 'MAX(0,' + BAC + '-' + at('ev', i) + ')/EtcDiv');
        put('eac', x.eac, at('ac', i) + '+' + at('etc', i));
        put('vari', x.vari, 'IF(AND(' + Dn + '=0,NOT(' + UEN + ')),' + UEF + ',' + UEF + '-1)-IF(AND(' + Dn + '=0,NOT(' + PEnd + ')),' + PEF + ',' + PEF + '-1)');
        put('lateU', u.late || 0, 'IF(ISNUMBER(' + Dl + '),MAX(0,' + UEF + '-(' + PCap + '+IF(AND(' + Dn + '=0,NOT(' + PEnd + ')),1,0)-IF(AND(' + Dn + '=0,NOT(' + UEN + ')),1,0))),0)');
        put('stx', x.st === 'done' ? 'Done' : x.st === 'run' ? 'Under way' : 'Not started', 'IF(' + ST + '="done","Done",IF(' + ST + '="run","Under way","Not started"))');
        // What needs a look, as the tool flags it.
        var LU = at('lateU', i), dW = '(' + UEF + '-' + UES + ')';
        var shouldDay = 'IF(AND(' + Dn + '=0,' + SHE + '),' + i2d(SH + '-1') + ',' + i2d(SH) + ')';
        var parts = [
          'IF(OR(AND(ISNUMBER(' + As + '),' + As + '>StatusUsed),AND(ISNUMBER(' + Af + '),' + Af + '>StatusUsed)),"; Actual date after the status date","")',
          'IF(AND(' + ST + '<>"todo",' + UES + '>' + SH + '),"; Started "&' + dayText(UES + '-' + SH) + '&" after it could","")',
          'IF(AND(AnyActual,' + ST + '="todo",IF(AND(' + Dn + '=0,' + SHE + '),' + SH + '<=DataIdx,' + SH + '<DataIdx)),IF(' + Dn + '=0,"; Should have happened by ","; Should have started by ")&' + dateText(shouldDay) + ',"")',
          'IF(AND(' + Dn + '>0,' + ST + '<>"todo",' + dW + '>' + Dn + '),IF(' + ST + '="done","; Took ","; Forecast to take ")&' + dayText(dW + '-' + Dn) + '&" more than its "&' + dayText(Dn) + ',"")',
          'IF(' + LU + '>0,IF(' + ST + '="done","; Finished ","; Forecast to finish ")&' + dayText(LU) + '&" past its deadline","")'
        ];
        // Started before a predecessor finished (or, linked start to start, started): their codes, as the tool lists them.
        if (seq.length) {
          var word = seq.reduceRight(function (rest, q) { return 'IF(' + q.c + ',"' + q.word + '",' + rest + ')'; }, '""');
          parts.push('IF(AND(' + ST + '<>"todo",OR(' + seq.map(function (q) { return q.c; }).join(',') + ')),"; Started before "&MID(' +
            seq.map(function (q) { return 'IF(' + q.c + ',", "&' + q.code + ',"")'; }).join('&') + ',3,200)&' + word + '&" (out of sequence)","")');
        }
        put('flags', x.flags.map(function (f) { return f.msg; }).join('; '), 'MID(' + parts.join('&') + ',3,500)');
        put('dS', c.sStart.v - serial(PS.startShown(x)), at('sStart', i) + '-' + pat('sStart', i));
        put('dF', c.sFinish.v - serial(PS.finishShown(x)), at('sFinish', i) + '-' + pat('sFinish', i));
        // Whether the task has an actual typed: what Any task has an actual reads, so it never reads a phase's
        // Actual start or finish (worked out from the schedule, which hangs on it).
        put('has', x.pctIn != null || x.aStart != null || x.aFinish != null, 'OR(ISNUMBER(' + As + '),ISNUMBER(' + Af + '),ISNUMBER(' + Pc + '))');
      }
      rows.push({ lvl: Math.min(7, x.level), cells: ACT.map(function (o) { return c[o[0]] || null; }) });
    });
    var all = function (key) { return AC[key] + FIRST + ':' + AC[key] + Math.max(FIRST, lastRow); };
    var reach = function (key) { return AC[key] + FIRST + ':' + AC[key] + MAX_ROW; };
    // Actual start, Actual finish and % complete that do not agree, as the tool will settle them on opening.
    var s0 = '$' + AC.aStart + FIRST, f0 = '$' + AC.aFinish + FIRST, p0 = 'N($' + AC.pct + FIRST + ')', l0 = '$' + AC.st + FIRST;
    var off = 'AND(' + l0 + '<>"phase",OR(AND(ISNUMBER(' + f0 + '),OR(' + p0 + '<>100,' + s0 + '="",' + s0 + '>' + f0 + ')),AND(' + f0 + '="",' + p0 + '>0,OR(' + p0 + '>=100,' + s0 + '=""))))';
    return {
      xml: sheetXml({
        rows: rows, freeze: { x: 2, y: HEAD }, outline: true, fit: true, tab: ACT_HEAD, footer: '&L' + CREDIT,
        cols: ACT.map(function (o) {
          var key = o[0], s = 0;
          if (key === 'aStart' || key === 'aFinish') s = st.get({ fmt: 'date' });
          else if (key === 'pct') s = st.get({ h: 'center' });
          return { w: o[2], s: s, hidden: o[3] === 'help' };
        }),
        cf: n ? [
          cfRule(reach('aStart') + ' ' + reach('aFinish') + ' ' + reach('pct'), 3, 1, off),
          cfRule(all('flags'), 3, 2, 'LEN($' + AC.flags + FIRST + ')>0'),
          cfRule(all('sStart'), 4, 3, '$' + AC.dS + FIRST + '>0'),
          cfRule(all('sStart'), 5, 4, '$' + AC.dS + FIRST + '<0'),
          cfRule(all('sFinish'), 4, 5, '$' + AC.dF + FIRST + '>0'),
          cfRule(all('sFinish'), 5, 6, '$' + AC.dF + FIRST + '<0'),
          cfRule(all('vari'), 2, 7, AC.vari + FIRST + '>0'),
          cfRule(all('vari'), 5, 8, AC.vari + FIRST + '<0'),
          cfRule(all('eac'), 2, 9, AC.eac + FIRST + '>' + AC.bac + FIRST + '+0.5')
        ] : [],
        dv: [dateCheck(reach('aStart') + ' ' + reach('aFinish')), pctCheck(reach('pct'))]
      }),
      all: all
    };
  }

  /* ── Resources ── */
  function resourcesSheet(project, st) {
    var hs = st.get({ b: true, color: 'FFFFFF', fill: NAVY, h: 'center', v: 'center', wrap: true }), ds = st.get({ fmt: 'date' });
    var RC = T.written('resources'), R1 = 2, at = {};
    RC.forEach(function (c, j) { at[c.key] = colName(j); });
    var rows = [{ ht: 30, cells: RC.map(function (c) { return { v: c.heading, s: hs }; }) }];
    (project.res || []).forEach(function (r) {
      var v = { name: { v: r.name || '' }, type: { v: PS.RES_TYPES[r.type] || 'Man' }, cap: { v: r.cap == null || r.cap === '' ? '' : r.cap },
        price: { v: r.type === 'money' || r.price == null || r.price === '' ? '' : r.price },
        from: { v: dateCell(r.from), s: ds }, to: { v: dateCell(r.to), s: ds } };
      rows.push({ cells: RC.map(function (c) { return v[c.key] || null; }) });
    });
    var range = function (k) { return at[k] + R1 + ':' + at[k] + MAX_ROW; };
    var dv = [listCheck(range('type'), ['Man', 'Machine', 'Money']), numCheck(range('cap'), 'Capacity'), numCheck(range('price'), 'Unit price'),
      dateCheck(range('from') + ' ' + range('to'))];
    return sheetXml({ rows: rows, freeze: { y: 1 }, footer: '&L' + CREDIT,
      cols: RC.map(function (c) { return /^(from|to)$/.test(c.key) ? { w: c.width, s: ds } : { w: c.width }; }), dv: dv });
  }

  /* ── Holidays: the days off, the days given in lieu, and the Quick Start lists to copy ── */
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function holidaysSheet(project, S, st) {
    var H = heads(st), ds = st.get({ fmt: 'date' }), cd = st.get({ fmt: 'date', fill: CALC }), cc = st.get({ fill: CALC });
    var C = S.cal, cal = PS.normCal(project.cal), lieuOf = {};
    (C.lieu || []).forEach(function (l) { lieuOf[l.of] = l.day; });
    var A = HC.date, list = cal.hol.slice(0, HROWS);
    var QS = HOLS ? HOLS.LIST : [], qx = HOL.length + 1;       // the Quick Start lists, after a gap column
    var rows = [], qh = st.get({ b: true, color: INK, fill: HELP_HEAD }), qt = st.get({ i: true, color: '6B7280' });
    var head = HOL.map(function (c) { return { v: c[1], s: H[c[3] === 'in' ? 'in' : c[3]] }; });
    head.push(null);
    var quick = [];
    QS.forEach(function (q, k) { quick[k] = q; });
    rows.push({ ht: 34, cells: head.concat(quick.reduce(function (o, q) { return o.concat([{ v: q.label, s: qh }, { v: q.region, s: qh }, null]); }, [])) });
    var tall = Math.max(list.length, QS.reduce(function (m, q) { return Math.max(m, q.days.length); }, 0) + 1, 1);
    var Rg = '$' + A + '$2:$' + A + '$' + (HROWS + 1);
    // The holidays in date order (hidden), each repeat of a date skipped, and the day in lieu of each: the
    // next working day that is not a holiday, nor an earlier holiday's day in lieu. In date order the days
    // in lieu already given after a holiday are the first working days after it, so counting them is enough.
    var SR = HC.srt, SL = HC.srtLieu, SRg = '$' + SR + '$2:$' + SR + '$' + (HROWS + 1), SLg = '$' + SL + '$2:$' + SL + '$' + (HROWS + 1);
    var sorted = list.map(function (h) { return PS.parseDate(h.date); }).filter(function (d) { return d != null; }).sort(function (a, b) { return a - b; });
    for (var i = 0; i < Math.max(HROWS, tall); i++) {
      var r = i + 2, cells = [];
      if (i < HROWS) {
        var h = list[i], d = h ? PS.parseDate(h.date) : null, Ad = A + r, Dl = HC.lieu + r;
        var we = d != null && C.biz && C.weekend && C.weekend[PS.dow(d)];
        cells[0] = h ? { v: serial(d), s: ds } : null;
        cells[1] = h ? { v: h.name || '' } : null;
        cells[2] = { v: d == null ? '' : DAYS[PS.dow(d)], s: cc, f: 'IF(ISNUMBER(' + Ad + '),CHOOSE(WEEKDAY(' + Ad + '),"' + DAYS.join('","') + '"),"")' };
        // On a weekend, with in-lieu days on: its day in lieu, looked up in the date-ordered list.
        cells[3] = { v: d != null && lieuOf[d] != null ? serial(lieuOf[d]) : '', s: cd,
          f: 'IF(ISNUMBER(' + Ad + '),IFERROR(INDEX(' + SLg + ',MATCH(' + Ad + ',' + SRg + ',0)),""),"")' };
        cells[4] = { v: C.biz && d != null ? serial(d) : 0, f: 'IF(AND(Biz,ISNUMBER(' + Ad + ')),' + Ad + ',0)' };
        var sday = sorted[i], sk = SR + r, first = sday != null && (i === 0 || sorted[i - 1] !== sday);
        cells[5] = { v: sday == null ? '' : serial(sday), s: cd, f: 'IF(COUNT(' + Rg + ')>=' + (i + 1) + ',SMALL(' + Rg + ',' + (i + 1) + '),"")' };
        cells[6] = { v: first && lieuOf[sday] != null ? serial(lieuOf[sday]) : '', s: cd,
          f: 'IF(ISNUMBER(' + sk + '),IF(AND(Lieu,' + sk + '<>' + SR + (r - 1) + ',MID(Weekend,WEEKDAY(' + sk + ',2),1)="1"),WORKDAY.INTL(' + sk + ',1+COUNTIF(' + SL + '$1:' + SL + (r - 1) + ',">"&' + sk + '),Weekend,' + Rg + '),""),"")' };
        void we; void Dl;
      } else cells = HOL.map(function () { return null; });
      cells.push(null);
      QS.forEach(function (q) {
        var day = q.days[i];
        cells.push(day ? { v: serial(PS.parseDate(day[0])), s: ds } : null, day ? { v: day[1] } : null, null);
      });
      rows.push({ cells: cells });
    }
    // The second half of the days off: the days given in lieu, under the holidays.
    for (var k = 0; k < HROWS; k++) {
      var rr = HROWS + 2 + k, src = k + 2, row = rows[rr - 1];
      if (!row) { row = { cells: [] }; rows[rr - 1] = row; }
      while (row.cells.length < HOL.length) row.cells.push(null);
      var dk = sorted[k], fk = dk != null && (k === 0 || sorted[k - 1] !== dk);
      row.cells[4] = { v: fk && lieuOf[dk] != null ? serial(lieuOf[dk]) : 0, f: 'IF(ISNUMBER(' + SL + src + '),' + SL + src + ',0)' };
    }
    for (var z = 0; z < rows.length; z++) if (!rows[z]) rows[z] = { cells: [] };
    if (QS.length) rows[0].cells[qx - 1] = null;
    var widths = HOL.map(function (c) { return { w: c[2], hidden: c[3] === 'help' }; }).concat([{ w: 3 }]);
    QS.forEach(function () { widths.push({ w: 12, s: ds }, { w: 30 }, { w: 3 }); });
    // A note under the headings of the Quick Start lists.
    void qt;
    return sheetXml({ rows: rows, freeze: { y: 1 }, cols: widths, tab: '7A5C00', footer: '&L' + CREDIT, fit: true,
      dv: [dateCheck(A + '2:' + A + (HROWS + 1))] });
  }

  /* ── Project: its fields, then the schedule and earned value, worked out ── */
  function projectSheet(project, S, st, Pl, Ac) {
    var lab = st.get({ b: true }), sec = st.get({ b: true, color: 'FFFFFF', fill: NAVY }), ds = st.get({ fmt: 'date' });
    var cd = st.get({ fmt: 'date', fill: CALC }), ci = st.get({ fmt: 'int', fill: CALC }), cm = st.get({ fmt: 'money', fill: CALC }), cx = st.get({ fill: CALC }), c1 = st.get({ fmt: 'dec1', fill: CALC }), c2 = st.get({ fmt: 'dec2', fill: CALC }), c3 = c2;
    var help = st.get({ i: true, color: '6B7280', wrap: true, v: 'top' });
    var cal = PS.normCal(project.cal), C = S.cal, E = S.evm, P0W = C.idx(S.p0);
    var pl = sref('plan'), ac = sref('actuals');
    function P(k) { return pl + Pl.all(k); }
    function A(k) { return ac + Ac.all(k); }
    var yes = function (b) { return b ? 'Yes' : 'No'; };
    var val = {
      name: { v: project.name || '' }, start: { v: dateCell(project.start), s: ds }, status: { v: dateCell(project.status), s: ds },
      mode: { v: cal.mode === 'business' ? 'Business days' : 'Calendar days' },
      fri: { v: yes(cal.weekend.indexOf(5) >= 0) }, sat: { v: yes(cal.weekend.indexOf(6) >= 0) }, sun: { v: yes(cal.weekend.indexOf(0) >= 0) },
      lieu: { v: yes(cal.lieu) }, weightBy: { v: project.weightBy === 'duration' ? 'Duration' : 'Cost' },
      etcBy: { v: ETC_WORD[PS.etcByOf(project.etcBy)] },
      cur: { v: PS.curText(project.cur) || 'None' }
    };
    var TIP = {
      name: '', start: 'The day the work begins: every task with no predecessor starts on its first working day. Blank is today.',
      status: 'The day the actuals are true to the end of. Blank is today.',
      mode: 'Calendar days: every day counts. Business days: durations, lags and float count working days only, without the weekend below and the days on the Holidays sheet.',
      fri: 'Business days only: Yes makes Friday a weekend day.', sat: 'Business days only: Yes makes Saturday a weekend day.', sun: 'Business days only: Yes makes Sunday a weekend day. With none, Saturday and Sunday are.',
      lieu: 'Yes: a holiday on a weekend gives the next working day off instead (shown on the Holidays sheet). Leave it No with a Quick Start list: each already holds the days its region gives.',
      weightBy: 'What each task weighs in a phase\'s and the project\'s % complete: its Cost, or its Duration. With no costs anywhere, Duration.',
      etcBy: 'How the work left is costed. Budget rate: as planned. CPI: at the cost efficiency so far (the usual forecast). CPI x SPI: being late costs too. With no index yet, Budget rate.',
      cur: 'The symbol shown with every cost: $, A$, S$, €, £, ¥, Rp, ₹, RM, your own (CHF), or None. It only labels the amounts, nothing is converted.'
    };
    var rows = PF.map(function (f) { return { cells: [{ v: f.label, s: lab }, val[f.key], { v: TIP[f.key] || '', s: help }] }; });
    rows.push({ cells: [] });
    rows.push({ cells: [{ v: 'Worked out for the formulas (calculated)', s: sec }, { v: '', s: sec }] });
    var B = function (k) { return 'B' + (PROW[k] || WROW[k]); };
    var leafP = P('leaf');
    var f = {
      startU: { v: serial(S.p0), s: cd, f: 'IF(ISNUMBER(' + B('start') + '),' + B('start') + ',TODAY())' },
      statusU: { v: serial(S.status), s: cd, f: 'IF(ISNUMBER(' + B('status') + '),' + B('status') + ',TODAY())' },
      biz: { v: C.biz, s: cx, f: B('mode') + '="Business days"' },
      lieuU: { v: !!(C.biz && cal.lieu), s: cx, f: 'AND(Biz,' + B('lieu') + '="Yes")' },
      weekend: { v: C.biz ? '0000' + (cal.weekend.indexOf(5) >= 0 ? '1' : '0') + (cal.weekend.indexOf(6) >= 0 ? '1' : '0') + (cal.weekend.indexOf(0) >= 0 ? '1' : '0') : '0000000', s: cx,
        f: 'IF(Biz,IF(AND(' + B('fri') + '<>"Yes",' + B('sat') + '<>"Yes",' + B('sun') + '<>"Yes"),"0000011","0000"&IF(' + B('fri') + '="Yes","1","0")&IF(' + B('sat') + '="Yes","1","0")&IF(' + B('sun') + '="Yes","1","0")),"0000000")' },
      anchor: { v: serial(C.day(P0W)), s: cd, f: 'WORKDAY.INTL(StartUsed-1,1,Weekend,OffDays)' },
      dd: { v: S.ddW - P0W, s: ci, f: d2i('StatusUsed+1') },
      anyAct: { v: !!S.anyActual, s: cx, f: 'COUNTIF(' + A('has') + ',TRUE)>0' },
      pend: { v: S.finishW - P0W, s: ci, f: 'IF(COUNT(' + P('ef') + ')=0,0,MAX(' + P('ef') + '))' },
      wby: { v: S.weightBy === 'cost' ? 'Cost' : 'Duration', s: cx, f: 'IF(AND(' + B('weightBy') + '<>"Duration",TaskCost>0),"Cost","Duration")' },
      div: { v: E.div, s: c3, f: (function () {
        var ev = 'SUMIF(' + leafP + ',1,' + A('ev') + ')', acc = 'SUMIF(' + leafP + ',1,' + A('ac') + ')', pv = 'SUMIF(' + leafP + ',1,' + A('pv') + ')';
        var cpiOk = 'AND(' + ev + '>0,' + acc + '>0)';
        return 'IF(' + B('etcBy') + '="' + ETC_WORD.budget + '",1,IF(' + B('etcBy') + '="' + ETC_WORD.cpispi + '",IF(AND(' + cpiOk + ',' + pv + '>0),(' + ev + '/' + acc + ')*(' + ev + '/' + pv + '),1),' +
          'IF(' + cpiOk + ',' + ev + '/' + acc + ',1)))';
      })() }
    };
    WORK.forEach(function (w) { rows.push({ cells: [{ v: w[1], s: lab }, f[w[0]]] }); });
    rows.push({ cells: [] });
    var flagged = S.counts.flagged, maxU = 'MAX(' + A('uEF') + ')';
    var g = {
      pStart: { v: serial(S.start), s: cd, f: 'MIN(' + P('sStart') + ')' },
      pFinish: { v: serial(S.finish - 1), s: cd, f: i2d('PlanEnd-1') },
      fFinish: { v: serial(S.upd.finish - 1), s: cd, f: 'MAX(' + A('fstd') + ')' },
      fVar: { v: S.upd.vari, s: ci, f: maxU + '-PlanEnd' },
      tasks: { v: S.counts.activities, s: ci, f: 'COUNTIF(' + leafP + ',1)' },
      crit: { v: S.counts.critical, s: ci, f: 'COUNTIFS(' + leafP + ',1,' + P('crit') + ',"Yes")' },
      lateP: { v: S.counts.late, s: ci, f: 'COUNTIFS(' + leafP + ',1,' + P('late') + ',">0")' },
      lateU: { v: S.counts.lateU, s: ci, f: 'COUNTIFS(' + leafP + ',1,' + A('lateU') + ',">0")' },
      flag: { v: flagged, s: ci, f: 'COUNTIFS(' + leafP + ',1,' + A('flags') + ',"?*")' },
      bac: { v: E.bac, s: cm, f: 'SUMIF(' + leafP + ',1,' + P('cost') + ')' },
      pv: { v: E.pv, s: cm, f: 'SUMIF(' + leafP + ',1,' + A('pv') + ')' },
      ev: { v: E.ev, s: cm, f: 'SUMIF(' + leafP + ',1,' + A('ev') + ')' },
      ac: { v: E.ac, s: cm, f: 'SUMIF(' + leafP + ',1,' + A('ac') + ')' },
      etc: { v: E.etc, s: cm, f: 'SUMIF(' + leafP + ',1,' + A('etc') + ')' },
      eac: { v: E.eac, s: cm, f: 'SUMIF(' + leafP + ',1,' + A('eac') + ')' },
      vac: { v: E.vac, s: cm, f: 'B' + WROW.bac + '-B' + WROW.eac },
      sv: { v: E.sv, s: cm, f: 'B' + WROW.ev + '-B' + WROW.pv },
      spi: { v: E.spi == null ? '' : E.spi, s: c2, f: 'IF(B' + WROW.pv + '>0,B' + WROW.ev + '/B' + WROW.pv + ',"")' },
      cv: { v: E.cv, s: cm, f: 'B' + WROW.ev + '-B' + WROW.ac },
      cpi: { v: E.cpi == null ? '' : E.cpi, s: c2, f: 'IF(B' + WROW.ac + '>0,B' + WROW.ev + '/B' + WROW.ac + ',"")' },
      tcpi: { v: E.tcpi == null ? '' : E.tcpi, s: c2, f: 'IF(B' + WROW.bac + '-B' + WROW.ac + '>0,MAX(0,B' + WROW.bac + '-B' + WROW.ev + ')/(B' + WROW.bac + '-B' + WROW.ac + '),"")' },
      pct: { v: S.pct, s: c1, f: 'IF(SUMIF(' + leafP + ',1,' + P('wt') + ')>0,SUMPRODUCT((' + leafP + '=1)*' + A('p') + '*' + P('wt') + ')/SUMIF(' + leafP + ',1,' + P('wt') + '),SUMPRODUCT((' + leafP + '=1)*' + A('p') + ')/MAX(1,COUNTIF(' + leafP + ',1)))' },
      days: { v: S.acts.reduce(function (t, k) { return t + Math.max(0, S.rows[k].D); }, 0), s: ci, f: 'SUMIF(' + leafP + ',1,' + P('dU') + ')' }
    };
    var NOTE = {
      fVar: 'Working days with Business days, days with Calendar days: + is later than planned.',
      bac: 'The planned cost of every task: Money amounts, plus Man and Machine amounts a day x the days x the unit price.',
      ac: 'From the Actual resources on the Actuals sheet. A resource left blank there is taken as planned.',
      etc: 'The work left (BAC - EV) divided by the index Forecast ETC at names, for the whole project: 1, CPI or CPI x SPI.',
      tcpi: 'The efficiency the work left needs to finish on budget. Above 1 is harder than so far. Blank once the budget is spent.'
    };
    SUMMARY.forEach(function (w) {
      if (w[0] === 'sec') rows.push({ cells: [{ v: w[1], s: sec }, { v: '', s: sec }] });
      else if (w[0] === 'gap') rows.push({ cells: [] });
      else rows.push({ cells: [{ v: w[1], s: lab }, g[w[0]], NOTE[w[0]] ? { v: NOTE[w[0]], s: help } : null] });
    });
    rows.push({ cells: [] });
    rows.push({ cells: [{ v: CREDIT, s: st.get({ i: true, color: '6B7280' }) }] });
    var dv = [dateCheck(B('start') + ' ' + B('status')), listCheck(B('mode'), ['Calendar days', 'Business days']),
      listCheck(B('fri') + ':' + B('lieu'), ['Yes', 'No']), listCheck(B('weightBy'), ['Cost', 'Duration']),
      listCheck(B('etcBy'), [ETC_WORD.budget, ETC_WORD.cpi, ETC_WORD.cpispi])];
    return sheetXml({ rows: rows, cols: [{ w: 60 }, { w: 22 }, { w: 90 }], fit: true, tab: '6B7280', dv: dv, footer: '&L' + CREDIT });
  }

  /* ── How to use ── */
  function PH(key) { return T.heading('plan', key); }
  function AH(key) { return T.heading('actuals', key); }
  var NOTES = [
    ['How to use this workbook', ''],
    [CREDIT + '. Open it in the Gantt Chart Maker, the Project Schedule Network Diagram Maker or the S-Curve Generator there to see it drawn.', ''],
    ['', ''],
    ['Change in Excel', ''],
    ['Duration, Milestone, Deadline', 'Change them on the Plan sheet and every grey column on the Plan and the Actuals updates at once: the scheduled dates, float, Critical, Days late, and earned value.'],
    ['Actual start, Actual finish, % complete, Actual resources', 'Change them on the Actuals sheet and the Scheduled start and finish of every task after them move, and so do earned value, the forecast finish and what needs a look.'],
    ['Status date, Days counted, weekend, holidays', 'Change them on the Project and Holidays sheets: every working day is counted again.'],
    ['Resources, Unit price', 'Change them and every Cost, BAC, AC and Weight updates at once. A task\'s Cost reads its Resources cell as it stands, so Crew[2] changed to Crew[3], Crane counts both, and so does a resource added on the Resources sheet.'],
    ['Links, rows and WBS codes', 'The links are built into the formulas. After changing Predecessors or Successors, or adding, removing or moving a row, open the file in the tool and download it again to rebuild the formulas. The Actuals sheet shows the Plan\'s rows: add, move and delete rows on the Plan only. Resource capacity and availability are checked in the tool.'],
    ['', ''],
    [T.sheet('plan').name + ' sheet', ''],
    ['Column order', 'Left to right: the task (WBS, Task name), the plan (Duration, Milestone, Deadline), the links (Predecessors, Successors), the Resources, then the calculated columns in grey.'],
    [PH('wbs'), 'The outline code: 1 is a phase, 1.1 a row under it, 1.1.1 a row under that. Phases take their dates from the rows under them. Excel groups the rows the same way.'],
    [PH('name'), 'Required.'],
    ['Duration', 'Days, or working days with Business days (the heading says which). 0 makes a milestone. A task\'s dates come from its Duration, its links and the project start.'],
    [PH('ms'), 'Yes for a milestone or deliverable: a point in time with no duration.'],
    [PH('deadline'), 'Optional: the date the task should be done by, a target and never a date it is planned on. If the schedule runs past it, the task is flagged in Days late and its float turns negative back along its chain.'],
    [PH('pred'), 'WBS codes this task waits for, separated by commas. 1.2 means finish-to-start. Add SS, FF or SF and a lag: 1.2SS+3, 2.1FF-1.'],
    [PH('succ'), 'The same, the other way round. Either column is enough: both are read.'],
    [PH('res'), 'Names from the Resources sheet, separated by commas, each with an amount in brackets: Crew[2] is 2 a day, Crane alone is 1 a day, Budget[5000] is a cost. Write the amount as a plain number (2.5, 12000 or 12,000).'],
    ['Scheduled start, Scheduled finish', 'The plan: the earliest dates the links allow from the project start, as if no work had been done.'],
    ['Total float', 'How long the task can slip without delaying the finish or a deadline, in working days with Business days. 0 or less is critical: the row turns pale red. Below 0, a deadline is missed: the float is in bold dark yellow and Days late on yellow.'],
    ['Cost', 'Its planned cost, its budget at completion (BAC): Money amounts, plus each Man or Machine amount a day, times its days, times that resource\'s Unit price. Crew[2] for 5 days at a Unit price of 400 is 4,000.'],
    ['Weight, %', 'Its share of the project, by Cost or by Duration as the Project sheet\'s Weight by says. It weighs the task in its phase\'s and the project\'s % complete.'],
    ['', ''],
    [T.sheet('actuals').name + ' sheet', ''],
    ['Rows', 'The same rows as the Plan, in the same order: its WBS and Task name show the Plan\'s.'],
    [AH('sStart'), 'When the task could start, given when its predecessors really ran (or now will). Once any task has an actual, a task not started cannot start before the status date is over. Red: later than planned; blue: earlier.'],
    [AH('aStart'), 'The day work on the task really began. Leave it blank for a task not started.'],
    [AH('sFinish'), 'When the task finishes now: for a task under way, its Actual start and the work left after the status date; for one done, when it could have finished.'],
    [AH('aFinish'), 'The day the task was really done, which makes it 100% complete. Leave it blank while it runs.'],
    [AH('pct'), 'How much of the task is done at the end of the status date, from 0 to 100. 100 goes with an Actual finish, anything above 0 with an Actual start. A phase\'s is worked out from its tasks, by their Weight.'],
    [AH('ares'), 'What was really used, in the same form as the Plan\'s Resources: a Money amount spent so far, Man and Machine units a day. A resource left out is taken as planned. Only resources on the Resources sheet count.'],
    ['BAC, PV, EV, AC, ETC, EAC', 'Earned value, in the money the Resources give. BAC: the planned cost. PV: the planned cost of the work due by the status date. EV: BAC x % complete. AC: what was really spent. ETC: (BAC - EV) divided by the index the Project sheet\'s Forecast ETC at names. EAC: AC + ETC. The Project sheet adds SV, SPI, CV, CPI, VAC and TCPI for the whole project.'],
    ['Finish variance', 'The finish now against the planned one: + is later, - is earlier.'],
    ['Needs a look', 'Started later than it could, should have started already, taking longer than planned, past its deadline, started before a predecessor, or an actual date after the status date.'],
    ['Yellow Actual start, Actual finish or % complete', 'The three do not agree: an Actual finish with a % complete under 100, or with no Actual start (or a later one); or 100% with no Actual finish; or more than 0% with no Actual start. When the file is opened in the tool they are made to agree, an Actual finish winning, else the % complete, and a missing date is taken from the schedule.'],
    ['', ''],
    [T.sheet('resources').name + ' sheet', ''],
    [T.heading('resources', 'type'), 'Man (people), Machine (equipment) or Money (a budget). The types are set here only: the Actuals use the same resources.'],
    [T.heading('resources', 'cap'), 'Man and Machine: units available a day. Money: the total budget.'],
    [T.heading('resources', 'price'), 'Man and Machine: the price of one unit for a day. Leave it blank for no cost. Money has none: its amounts are costs already.'],
    ['Available from / to', 'Optional dates. Using the resource outside them is flagged in the tool.'],
    ['', ''],
    [T.sheet('holidays').name + ' sheet', ''],
    ['Date, Holiday', 'The days off when the Project sheet counts Business days. With Calendar days they are not used.'],
    ['Day off in lieu', 'With Enforce in-lieu holiday on the Project sheet set to Yes, a holiday on a weekend gives the next working day off.'],
    ['Quick Start lists', 'To the right: public holidays for WA, NSW, VIC, QLD, Indonesia and Singapore in 2027, each with the extra days its region already gives. Copy one into Date and Holiday, and leave Enforce in-lieu holiday at No.'],
    ['', ''],
    [T.sheet('project').name + ' sheet', 'The project\'s own fields at the top (name, start, status date, days counted, weekend, in-lieu holidays, weight by), then the schedule and earned value, calculated.'],
    ['Hidden columns', 'The working behind the grey columns, one step a column, in working days counted from the project\'s first. Unhide them to follow a formula.']
  ];
  function notesSheet(st) {
    var title = st.get({ b: true, sz: 14 }), sec = st.get({ b: true, color: 'FFFFFF', fill: NAVY }), lab = st.get({ b: true, v: 'top', wrap: true }), body = st.get({ wrap: true, v: 'top' }), cr = st.get({ i: true, color: '6B7280' });
    var rows = NOTES.map(function (r, i) {
      if (i === 0) return { cells: [{ v: r[0], s: title }] };
      if (i === 1) return { cells: [{ v: r[0], s: cr }] };
      if (r[0] && !r[1]) return { cells: [{ v: r[0], s: sec }, { v: '', s: sec }] };
      if (!r[1]) return { cells: [{ v: r[0] }] };
      return { cells: [{ v: r[0], s: lab }, { v: r[1], s: body }] };
    });
    return sheetXml({ rows: rows, cols: [{ w: 36 }, { w: 100 }], fit: true, footer: '&L' + CREDIT });
  }

  /* ── The package ── */
  var SHEET_NAMES = T.ORDER.map(function (k) { return T.sheet(k).name; });
  function xlsxFiles(project, S) {
    S = S || PS.schedule(project);
    var st = Styles(project.cur), F = frame(project, S);
    var Pl = planSheet(project, S, st, F), Ac = actualsSheet(project, S, st, F);
    var sheets = [Pl.xml, Ac.xml, resourcesSheet(project, st), holidaysSheet(project, S, st), projectSheet(project, S, st, Pl, Ac), notesSheet(st)];
    var CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    var pj = sref('project'), names = '';
    Object.keys(NAMES).forEach(function (k) { names += '<definedName name="' + k + '">' + xmlEsc(pj + '$B$' + NAMES[k]) + '</definedName>'; });
    names += '<definedName name="OffDays">' + xmlEsc(sref('holidays') + '$' + HC.off + '$2:$' + HC.off + '$' + (2 * HROWS + 1)) + '</definedName>';
    return [
      { name: '[Content_Types].xml', text: XML_HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="' + CT + 'sheet.main+xml"/>' +
        sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + CT + 'worksheet+xml"/>'; }).join('') +
        '<Override PartName="/xl/styles.xml" ContentType="' + CT + 'styles+xml"/>' +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
        '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>' },
      { name: '_rels/.rels', text: XML_HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="' + NS_R + '/officeDocument" Target="xl/workbook.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
        '<Relationship Id="rId3" Type="' + NS_R + '/extended-properties" Target="docProps/app.xml"/></Relationships>' },
      { name: 'docProps/core.xml', text: XML_HEAD + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
        'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
        '<dc:title>' + xmlEsc(project.name || 'Project schedule') + '</dc:title><dc:creator>tool.adjiebrotots.com</dc:creator>' +
        '<dc:description>' + xmlEsc(CREDIT) + '</dc:description></cp:coreProperties>' },
      { name: 'docProps/app.xml', text: XML_HEAD + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>tool.adjiebrotots.com</Application><Company>tool.adjiebrotots.com</Company></Properties>' },
      { name: 'xl/workbook.xml', text: XML_HEAD + '<workbook xmlns="' + NS_MAIN + '" xmlns:r="' + NS_R + '"><workbookPr/>' +
        '<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="16000" activeTab="0"/></bookViews><sheets>' +
        SHEET_NAMES.map(function (nm, i) { return '<sheet name="' + nm + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets>' +
        '<definedNames>' +
        '<definedName name="_xlnm.Print_Titles" localSheetId="0">' + xmlEsc(sref('plan')) + '$' + HEAD + ':$' + HEAD + '</definedName>' +
        '<definedName name="_xlnm.Print_Titles" localSheetId="1">' + xmlEsc(sref('actuals')) + '$' + HEAD + ':$' + HEAD + '</definedName>' +
        '<definedName name="_xlnm.Print_Area" localSheetId="' + T.ORDER.indexOf('holidays') + '">' + xmlEsc(sref('holidays')) + '$A$1:$' + HC.lieu + '$' +
          Math.max(2, PS.normCal(project.cal).hol.length + 1) + '</definedName>' +
        names + '</definedNames>' +
        '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', text: XML_HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + NS_R + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
        '<Relationship Id="rId' + (sheets.length + 1) + '" Type="' + NS_R + '/styles" Target="styles.xml"/></Relationships>' }
    ].concat(sheets.map(function (s, i) { return { name: 'xl/worksheets/sheet' + (i + 1) + '.xml', text: s }; }))
      .concat([{ name: 'xl/styles.xml', text: st.xml(DXF) }]);
  }

  /* A zip with every part stored as it is: valid for Excel, and small enough. */
  var CRC_T = null;
  function crc32(b) {
    if (!CRC_T) {
      CRC_T = new Uint32Array(256);
      for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC_T[n] = c >>> 0; }
    }
    var x = 0xFFFFFFFF;
    for (var i = 0; i < b.length; i++) x = CRC_T[(x ^ b[i]) & 0xFF] ^ (x >>> 8);
    return (x ^ 0xFFFFFFFF) >>> 0;
  }
  function zip(files) {
    var enc = new TextEncoder(), parts = [], central = [], off = 0;
    files.forEach(function (f) {
      var name = enc.encode(f.name), d = f.data || enc.encode(f.text), crc = crc32(d);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, d.length, true);
      h.setUint32(22, d.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, d);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true);
      c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, name.length, true);
      c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + d.length;
    });
    var size = central.reduce(function (s, p) { return s + p.length; }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, size, true); e.setUint32(16, off, true);
    var all = parts.concat(central, [new Uint8Array(e.buffer)]), len = all.reduce(function (s, p) { return s + p.length; }, 0);
    var out = new Uint8Array(len), at = 0;
    all.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }
  /* A PDF of JPEG pictures, one a page, each fitted inside an A4 landscape page
     (842 by 595 points) with a 20 pt margin and centred. pages: [{ data, w, h }],
     data the JPEG's bytes and w, h its size in pixels. */
  function pdf(pages) {
    var enc = new TextEncoder(), parts = [], off = [], at = 0, n = pages.length, PW = 842, PH = 595, M = 20;
    function put(x) { var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); at += b.length; }
    function obj(i, body, stream) {
      off[i] = at;
      put(i + ' 0 obj\n' + body);
      if (stream) { put('\nstream\n'); put(stream); put('\nendstream'); }
      put('\nendobj\n');
    }
    put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
    var kids = [];
    for (var i = 0; i < n; i++) kids.push((3 + i * 3) + ' 0 R');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>');
    pages.forEach(function (p, i) {
      var po = 3 + i * 3, s = Math.min((PW - 2 * M) / p.w, (PH - 2 * M) / p.h), w = p.w * s, h = p.h * s;
      var cs = 'q ' + w.toFixed(2) + ' 0 0 ' + h.toFixed(2) + ' ' + ((PW - w) / 2).toFixed(2) + ' ' + ((PH - h) / 2).toFixed(2) + ' cm /Im0 Do Q';
      obj(po, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /Im0 ' + (po + 2) + ' 0 R >> >> /Contents ' + (po + 1) + ' 0 R >>');
      obj(po + 1, '<< /Length ' + enc.encode(cs).length + ' >>', enc.encode(cs));
      obj(po + 2, '<< /Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.data.length + ' >>', p.data);
    });
    var total = 3 + n * 3, xref = at;
    put('xref\n0 ' + total + '\n0000000000 65535 f \n');
    for (var j = 1; j < total; j++) put(String(off[j]).padStart(10, '0') + ' 00000 n \n');
    put('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    var out = new Uint8Array(at), k = 0;
    parts.forEach(function (b) { out.set(b, k); k += b.length; });
    return out;
  }
  function xlsxBytes(project, S) { return zip(xlsxFiles(project, S)); }
  var XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  function writeXlsx(project, S) {
    try { return Promise.resolve(new Blob([xlsxBytes(project, S)], { type: XLSX_TYPE })); }
    catch (e) { return Promise.reject(e); }
  }

  /* ── Excel reading, through SheetJS, fetched the first time it is needed ── */
  var sheetP = null;
  function sheetLib() {
    if (global.XLSX) return Promise.resolve(global.XLSX);
    if (!sheetP) {
      sheetP = new Promise(function (resolve, reject) {
        var el = document.createElement('script');
        el.src = SHEETJS;
        el.onload = function () { global.XLSX ? resolve(global.XLSX) : reject(new Error('The Excel reader did not load.')); };
        el.onerror = function () { reject(new Error('The Excel reader could not be loaded. Check your connection and try again.')); };
        document.head.appendChild(el);
      });
      sheetP.catch(function () { sheetP = null; });
    }
    return sheetP;
  }

  /* ── Reading ── */
  function blank(v) { return v == null || (typeof v === 'string' && !v.trim()); }
  function rowBlank(r) { return !r || r.every(blank); }
  // "headings such as WBS, Task name, Duration": the template's required ones.
  function suchAs() {
    return T.written('plan').filter(function (c) { return c.kind === 'in' && c.required; }).map(function (c) { return c.heading; }).join(', ');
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
    if (/^(yes|y|true|1|x|✓|✔|milestone|deliverable|ya|on)$/.test(s)) return true;
    if (/^(no|n|false|0|-|tidak|off)$/.test(s)) return false;
    if (report) report.warns.push(where + ': "' + v + '" is not Yes or No, so it was read as No.');
    return false;
  }
  /* A % complete, 0 to 100, from a cell: 45, or a cell Excel shows as 45%
     (stored as 0.45), or the text "45%". shown is the cell as Excel shows it,
     when the sheet was read with it. Null when blank. */
  function readPct(v, shown, report, where) {
    if (blank(v)) return null;
    var n = null;
    if (typeof shown === 'string' && /%\s*$/.test(shown)) n = PS.parsePct(shown);
    if (n == null || isNaN(n)) n = PS.parsePct(v);
    if (n == null || isNaN(n)) { report.errors.push(where + ': "' + String(v).trim() + '" is not a number from 0 to 100.'); return null; }
    if (n < -1e-9 || n > 100 + 1e-9) report.warns.push(where + ': ' + n + ' was held between 0 and 100.');
    n = Math.max(0, Math.min(100, n));
    return Math.round(n * 1e6) / 1e6;
  }
  /* actRows: a task table, its headings first: the Plan's columns and, in
     the same rows, any of the Actuals' (an AI link's task list, or a
     workbook's Plan with its Actuals joined on). resRows likewise for the
     resources. opts: { name, start, status, cal, weightBy, etcBy, cur } the project's own
     fields; headRow, the sheet row of the headings, for the report;
     settleProgress, to make each row's actuals agree; fileName. Returns
     { project, report }, or throws an Error whose message says why nothing
     could be read. */
  function fromTables(actRows, resRows, opts) {
    opts = opts || {};
    var report = { errors: [], warns: [], notes: [] };
    var base = opts.headRow ? opts.headRow - 1 : 0, sheetName = opts.sheetName || 'Row';
    if (!actRows || !actRows.length) throw new Error('No tasks were found. The first row should be headings such as ' + suchAs() + '.');
    var H = T.mapHead(actRows[0], 'tasks'), M = H.map;
    if (M.name == null) throw new Error('There is no ' + T.heading('plan', 'name') + ' column. The first row should be headings such as ' + suchAs() + '.');
    var skip = (opts.ignore || []).map(norm);
    var unknown = H.unknown.filter(function (u) { return skip.indexOf(norm(u)) < 0; });
    if (unknown.length) report.notes.push('Column' + (unknown.length > 1 ? 's' : '') + ' ' + unknown.map(function (u) { return '"' + u + '"'; }).join(', ') + (unknown.length > 1 ? ' were' : ' was') + ' not read.');
    var nextId = 1;
    var project = { v: 3, name: opts.name || '', start: opts.start || '', status: opts.status || '', cal: PS.normCal(opts.cal), weightBy: opts.weightBy === 'duration' ? 'duration' : 'cost', etcBy: PS.etcByOf(opts.etcBy),
      cur: typeof opts.cur === 'string' ? PS.curText(opts.cur) : '', rows: [], links: [], res: [], nextId: 1 };
    // Resources first, so assignments can find them.
    var resByName = {};
    if (resRows && resRows.length) {
      var RH = T.mapHead(resRows[0], 'resources').map;
      if (RH.name == null) report.errors.push('Resources: there is no ' + T.heading('resources', 'name') + ' column, so the resources were not read.');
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
        var priceRaw = RH.price != null ? r[RH.price] : '', price = null;
        if (!blank(priceRaw) && type !== 'money') {
          price = typeof priceRaw === 'number' ? priceRaw : PS.parseAmount(priceRaw);
          if (price == null || isNaN(price) || price < 0) { report.errors.push(where + ', Unit price: "' + priceRaw + '" is not a number of 0 or more.'); price = null; }
        }
        var res = { id: nextId++, name: name, type: type, cap: cap,
          from: RH.from != null ? readDate(r[RH.from], report, where + ', Available from') : '',
          to: RH.to != null ? readDate(r[RH.to], report, where + ', Available to') : '' };
        if (price != null) res.price = price;
        project.res.push(res);
        resByName[name.toLowerCase()] = res;
      });
    }
    // Tasks.
    var codeToId = {}, pending = [], lastLevel = 0;
    actRows.slice(1).forEach(function (r, i) {
      if (rowBlank(r)) return;
      var line = i + 2 + base, where = sheetName + ' ' + line;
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
      var row = { id: nextId++, lvl: lvl, name: name, dur: dur, ms: readBool(cell('ms'), report, where + ', Milestone'),
        deadline: readDate(cell('deadline'), report, where + ', Deadline'), asg: [], col: false };
      if (dur === 0) row.ms = true;
      var a = opts.actualsOf ? opts.actualsOf(code, i) : null, aw = a ? a.where : where;
      // The actuals, read once the outline says the row is a task (a phase's are worked out).
      function actuals() {
        function acell(f) { return a ? a.cell(f) : cell(f); }
        var pct = readPct(acell('pct'), a ? a.shown('pct') : M.pct != null && r.shown ? r.shown[M.pct] : null, report, aw + ', % complete');
        if (pct != null) row.pct = pct;
        var as0 = readDate(acell('aStart'), report, aw + ', Actual start'); if (as0) row.aStart = as0;
        var af0 = readDate(acell('aFinish'), report, aw + ', Actual finish'); if (af0) row.aFinish = af0;
        row._assign(acell('ares'), 'aAsg', T.heading('actuals', 'ares'), false);
      }
      // Resources by name; an unknown one in the plan is added as a person. The actuals use the plan's.
      function assign(txt, key, label, add) {
        if (blank(txt)) return;
        var pa = PS.parseAssignText(String(txt)), list = [];
        pa.errors.forEach(function (e) { report.errors.push((key === 'aAsg' ? aw : where) + ', ' + label + ': ' + e); });
        pa.items.forEach(function (it) {
          var rr = resByName[it.name.toLowerCase()];
          if (!rr && add) {
            rr = { id: nextId++, name: it.name, type: 'man', cap: null, from: '', to: '' };
            project.res.push(rr); resByName[it.name.toLowerCase()] = rr;
            report.notes.push('"' + it.name + '" is not in the Resources list, so it was added as a person (Man) with no capacity.');
          }
          if (!rr) { report.warns.push((key === 'aAsg' ? aw : where) + ', ' + label + ': "' + it.name + '" is not a resource of the plan, so it was left out. Add it to the Resources first.'); return; }
          list.push({ r: rr.id, q: it.q });
        });
        if (list.length) row[key] = list;
      }
      assign(cell('res'), 'asg', T.heading('plan', 'res'), true);
      pending.push({ row: row, line: line, pred: cell('pred'), succ: cell('succ'), actuals: actuals, aw: aw });
      if (code && /^\d+(\.\d+)*$/.test(code)) {
        if (codeToId[code]) report.warns.push(where + ', WBS: ' + code + ' is used twice; links to it go to the first row.');
        else codeToId[code] = row.id;
      }
      project.rows.push(row);
      row._assign = assign;
    });
    if (!project.rows.length) throw new Error('The task table has headings but no rows.');
    // Codes as the tool will number them, for a file whose WBS column is missing or blank.
    var ol = PS.outline(project.rows);
    project.rows.forEach(function (r, i) { if (!codeToId[ol.code[i]] && M.wbs == null) codeToId[ol.code[i]] = r.id; });
    project.rows.forEach(function (r, i) { if (ol.level[i] !== r.lvl) { report.warns.push(sheetName + ' ' + pending[i].line + ': its WBS level skips one, so it was placed one level under the row above.'); r.lvl = ol.level[i]; } });
    // The actuals of each task, once every planned resource is known: a phase's are worked out from the tasks under it, never read.
    var ol2 = PS.outline(project.rows);
    pending.forEach(function (p, i) { if (!ol2.isParent[i]) p.actuals(); delete p.row._assign; if (!p.row.asg) p.row.asg = []; });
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
        var where = sheetName + ' ' + p.line + ', ' + f[1];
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
    if (opts.settleProgress) settleProgress(project, PS.outline(project.rows), pending, report);
    if (!project.name && opts.fileName) project.name = String(opts.fileName).replace(/\.(xlsx|xlsm|xls)$/i, '').replace(/[_-]+/g, ' ').trim();
    return { project: project, report: report };
  }
  /* A workbook's Actual start, Actual finish and % complete made to agree, as the tool keeps them
     (PSched.agreeProgress, reading each row whole): an Actual finish wins, else % complete, and a date
     missing beside them is the scheduled one, never after the status date. Said by row, one line for
     each kind of change. Only for a workbook (opts.settleProgress): an AI link's rows load as written. */
  function settleProgress(project, ol, pending, report) {
    var S = null, by = { pct100: [], aStartMoved: [], aFinishFilled: [], aStartFilled: [] };
    project.rows.forEach(function (r, i) {
      if (ol.isParent[i] || (!r.aStart && !r.aFinish && r.pct == null)) return;
      if (!S) {
        try { S = PS.schedule(project); } catch (e) { S = false; }
      }
      if (!S || !S.rows[i]) return;
      PS.agreeProgress(r, S.rows[i], null, S.status).forEach(function (c) { if (by[c.key] && by[c.key].indexOf(pending[i].aw) < 0) by[c.key].push(pending[i].aw); });
    });
    function rows(l) { return (l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0]) + ': '; }
    if (by.pct100.length) report.warns.push(rows(by.pct100) + 'an ' + T.heading('actuals', 'aFinish') + ' means the task is done, so its % complete was set to 100.');
    if (by.aStartMoved.length) report.warns.push(rows(by.aStartMoved) + 'the ' + T.heading('actuals', 'aStart') + ' was after the ' + T.heading('actuals', 'aFinish') + ', so it was moved back, the task keeping its days.');
    if (by.aFinishFilled.length) report.notes.push(rows(by.aFinishFilled) + '100% complete with no ' + T.heading('actuals', 'aFinish') + ', so the scheduled finish was filled in.');
    if (by.aStartFilled.length) report.notes.push(rows(by.aStartFilled) + 'under way or done with no ' + T.heading('actuals', 'aStart') + ', so the scheduled start was filled in.');
  }
  // A sheet as rows of cells, each row carrying, as shown, the cells as Excel displays them (45% for 0.45).
  function readSheetRows(X, ws) {
    var rows = X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: true });
    var shown = X.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', blankrows: true });
    rows.forEach(function (r, i) { if (shown[i]) r.shown = shown[i]; });
    return rows;
  }
  function readXlsx(buf, fileName) {
    return sheetLib().then(function (X) {
      var wb = X.read(buf, { type: 'array', cellDates: false });
      return fromWorkbook(X, wb, fileName);
    });
  }
  // The Project sheet's fields: a label in column A, its value in B.
  function readProject(rows, report) {
    var out = {}, by = {};
    (rows || []).forEach(function (r) {
      var n = norm(r[0]);
      for (var i = 0; i < PF.length; i++) if (by[PF[i].key] == null && PF[i].match.test(n)) { by[PF[i].key] = r[1]; return; }
    });
    if (by.name != null) out.name = String(by.name == null ? '' : by.name).trim();
    if (by.start != null) out.start = readDate(by.start, report, T.sheet('project').name + ', ' + PF[PROW.start - 1].label);
    if (by.status != null) out.status = readDate(by.status, report, T.sheet('project').name + ', ' + PF[PROW.status - 1].label);
    var mode = norm(by.mode);
    var cal = { mode: /business|working|work/.test(mode) ? 'business' : 'calendar', weekend: [], hol: [], lieu: readBool(by.lieu, null) };
    if (readBool(by.fri, null)) cal.weekend.push(5);
    if (readBool(by.sat, null)) cal.weekend.push(6);
    if (readBool(by.sun, null)) cal.weekend.push(0);
    if (!cal.weekend.length) cal.weekend = [6, 0];
    out.cal = cal;
    out.weightBy = /duration|days|time/.test(norm(by.weightBy)) ? 'duration' : 'cost';
    if (by.etcBy != null) { var eb = norm(by.etcBy); out.etcBy = /spi/.test(eb) ? 'cpispi' : /cpi/.test(eb) ? 'cpi' : /budget|plan/.test(eb) ? 'budget' : undefined; }
    // No Currency row (a workbook from before) leaves it unset: costs read as plain numbers, as they did.
    if (by.cur != null) { var cu = String(by.cur).trim(); out.cur = /^(none|no|-|–)?$/i.test(cu) ? '' : cu.slice(0, 16); }
    return out;
  }
  // The Holidays sheet: a date and a name a row, from the template's columns.
  function readHolidays(rows, report) {
    var out = [];
    if (!rows || !rows.length) return out;
    var hi = T.headerIndex(rows, 'holidays'), M = T.mapHead(rows[hi], 'holidays').map;
    if (M.date == null) return out;
    rows.slice(hi + 1).forEach(function (r, i) {
      var v = r[M.date];
      if (blank(v)) return;
      var d = readDate(v, report, T.sheet('holidays').name + ' row ' + (hi + i + 2) + ', Date');
      if (!d || PS.parseDate(d) == null) return;
      out.push({ date: d, name: M.name != null ? String(r[M.name] == null ? '' : r[M.name]).trim() : '' });
    });
    return out;
  }
  // The sheets a workbook holds, found by the names and heading rows template.js gives them.
  function fromWorkbook(X, wb, fileName) {
    var names = wb.SheetNames, planName = T.findSheet(names, 'plan'), report0 = { errors: [], warns: [], notes: [] };
    var planAll = readSheetRows(X, wb.Sheets[planName || names[0]]);
    var hi = T.headerIndex(planAll, 'plan');
    var plan = planAll.slice(hi);
    while (plan.length > 1 && rowBlank(plan[plan.length - 1])) plan.pop();
    if (!plan.length || T.mapHead(plan[0], 'tasks').map.name == null)
      throw new Error('No tasks were found. The first row of the ' + T.sheet('plan').name + ' sheet should be headings such as ' + suchAs() + '.');
    // The Actuals, matched to the Plan by WBS code, else by row.
    var actName = T.findSheet(names, 'actuals'), act = null, AM = null, byCode = {}, aHead = 1;
    if (actName) {
      var aAll = readSheetRows(X, wb.Sheets[actName]);
      var ah = 0;
      for (var k = 0; k < Math.min(10, aAll.length); k++) { var mm = T.mapHead(aAll[k], 'actuals').map; if (mm.wbs != null || mm.aStart != null || mm.pct != null) { ah = k; break; } }
      act = aAll.slice(ah + 1); aHead = ah + 1;
      AM = T.mapHead(aAll[ah], 'actuals').map;
      act.forEach(function (r, i) {
        if (AM.wbs == null) return;
        var c = String(r[AM.wbs] == null ? '' : r[AM.wbs]).trim().replace(/\.$/, '');
        if (c && byCode[c] == null) byCode[c] = i;
      });
    }
    function actualsOf(code, i) {
      if (!act) return null;
      var j = code && byCode[code] != null ? byCode[code] : AM.wbs == null ? i : null;
      if (j == null || !act[j]) return { where: T.sheet('actuals').name + ' (no row for ' + (code || 'row ' + (i + 2)) + ')', cell: function () { return ''; }, shown: function () { return null; } };
      var r = act[j];
      return { where: T.sheet('actuals').name + ' row ' + (j + aHead + 1),
        cell: function (f) { return AM[f] != null ? r[AM[f]] : ''; },
        shown: function (f) { return AM[f] != null && r.shown ? r.shown[AM[f]] : null; } };
    }
    var resName = T.findSheet(names, 'resources'), res = null;
    if (resName) { var rr = readSheetRows(X, wb.Sheets[resName]); res = rr.slice(T.headerIndex(rr, 'resources')).filter(function (r) { return !rowBlank(r); }); }
    var projName = T.findSheet(names, 'project'), proj = {};
    if (projName) proj = readProject(readSheetRows(X, wb.Sheets[projName]), report0);
    var holName = T.findSheet(names, 'holidays');
    if (proj.cal && holName) proj.cal.hol = readHolidays(readSheetRows(X, wb.Sheets[holName]), report0);
    var out = fromTables(plan, res, { name: proj.name, start: proj.start, status: proj.status, cal: proj.cal, weightBy: proj.weightBy, etcBy: proj.etcBy, cur: proj.cur,
      headRow: hi + 1, settleProgress: true, fileName: fileName, sheetName: T.sheet('plan').name + ' row', actualsOf: act ? actualsOf : null });
    ['errors', 'warns', 'notes'].forEach(function (k) { out.report[k] = report0[k].concat(out.report[k]); });
    return out;
  }
  // A File from the page: an Excel workbook, as bytes.
  function read(file) {
    var name = file && file.name || '';
    if (/\.(xlsx|xlsm|xls)$/i.test(name) || /spreadsheetml|ms-excel/.test(file && file.type || '')) {
      return file.arrayBuffer().then(function (buf) { return readXlsx(buf, name); });
    }
    return Promise.reject(new Error('"' + name + '" is not an Excel workbook. Open a .xlsx file, such as one from Download or Template.'));
  }

  /* ── The template: a small project that shows every column at work, from next Monday ── */
  function template(today) {
    var t = today != null ? today : PS.today(), start = t + ((8 - PS.dow(t)) % 7 || 7);
    return {
      v: 3, name: 'My project', start: PS.iso(start), status: '', weightBy: 'cost', cur: '$',
      cal: { mode: 'business', weekend: [6, 0], hol: [], lieu: false },
      rows: [
        { id: 1, lvl: 0, name: 'Plan', dur: null, ms: false, asg: [], col: false },
        { id: 2, lvl: 1, name: 'Agree the scope', dur: 5, ms: false, asg: [{ r: 20, q: 2 }], col: false },
        { id: 3, lvl: 1, name: 'Draw up the budget', dur: 3, ms: false, asg: [{ r: 20, q: 1 }, { r: 21, q: 2000 }], col: false },
        { id: 4, lvl: 1, name: 'Plan approved', dur: 0, ms: true, asg: [], col: false },
        { id: 5, lvl: 0, name: 'Deliver', dur: null, ms: false, asg: [], col: false },
        { id: 6, lvl: 1, name: 'Do the work', dur: 10, ms: false, asg: [{ r: 20, q: 2 }, { r: 21, q: 8000 }], col: false },
        { id: 7, lvl: 1, name: 'Review', dur: 4, ms: false, asg: [{ r: 20, q: 1 }], col: false },
        { id: 8, lvl: 1, name: 'Handover', deadline: PS.iso(start + 32), dur: 0, ms: true, asg: [], col: false }
      ],
      links: [
        { from: 2, to: 3, type: 'FS', lag: 0 }, { from: 3, to: 4, type: 'FS', lag: 0 },
        { from: 4, to: 6, type: 'FS', lag: 0 }, { from: 6, to: 7, type: 'SS', lag: 5 },
        { from: 6, to: 8, type: 'FS', lag: 0 }, { from: 7, to: 8, type: 'FS', lag: 0 }
      ],
      res: [
        { id: 20, name: 'Team', type: 'man', cap: 3, price: 400, from: '', to: '' },
        { id: 21, name: 'Budget', type: 'money', cap: 12000, from: '', to: '' }
      ],
      nextId: 30
    };
  }

  function slug(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'project-schedule';
  }

  var api = { writeXlsx: writeXlsx, xlsxBytes: xlsxBytes, xlsxFiles: xlsxFiles, zip: zip, pdf: pdf, PC: PC, AC: AC, NAMES: NAMES, CREDIT: CREDIT,
    readXlsx: readXlsx, fromWorkbook: fromWorkbook, read: read, T: T, fromTables: fromTables, template: template, slug: slug, sheetLib: sheetLib };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.PSFile = api;
})(typeof window !== 'undefined' ? window : globalThis);
