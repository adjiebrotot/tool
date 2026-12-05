/* Project schedule files (the Gantt Chart Maker, the Project Schedule Network Diagram Maker and the S-Curve Generator).

   A project goes out as an Excel workbook and comes back in from one, so the
   reader keeps it on their own computer: nothing is sent anywhere.

     Activities  WBS, Task name; Actual start, Actual finish, % complete
                 (green: what happened); Start, Finish, Duration (days),
                 Milestone, Deadline (the plan); Predecessors, Successors;
                 Resources; then the schedule, each task's cost and weight as
                 formulas, marked "(calculated)" and skipped on reading. A
                 phase's % complete is a formula too, the weighted average of
                 its tasks', and so are its Actual start (the earliest of its
                 tasks') and Actual finish (the latest, once all are done).
     Resources   Resource, Type, Capacity, Unit price, Available from,
                 Available to.
     Project     Project name, Project start, then a calculated summary.
     How to use  What each column means and what Excel recalculates.

   The sheets' names, their headings, the order of the columns and the row
   the headings sit on all come from template.js, the one definition of the
   workbook, which the S-Curve Generator reads Project Scheduler files by too.

   The workbook is written here (styles, dropdowns, grouped rows and
   formulas need no library) and read with SheetJS, fetched when a file is
   first opened. Reading is forgiving: headings in any order and case, dates
   as 2027-03-04, 4/3/2027, 4 Mar 2027 or Excel's own, Yes/No/TRUE/1/x for a
   milestone. Whatever cannot be read is reported by row and column, and the
   rest loads. Predecessors name rows by the WBS codes in the file, which are
   then renumbered from the outline. Loaded as window.PSFile, or in Node
   through module.exports (the audit writes the files with it).            */
(function (global) {
  'use strict';
  var PS = global.PSched || (typeof require === 'function' ? require('./engine.js') : null);
  var SHEETJS = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  var EXCEL_OFFSET = 25569;   // Excel's serial day of 1 January 1970

  /* ── The layout: sheets, headings and their order, from template.js ── */
  var T = global.PSTemplate || (typeof require === 'function' ? require('./template.js') : null);
  var norm = T.norm;
  function mapHead(row, which) { return T.mapHead(row, which); }

  /* ══ Writing: an Excel workbook, built here ════════════════════════════
     The calculated columns are formulas that repeat engine.js step by step,
     so a Start, Finish, Duration or Milestone changed in Excel moves every
     date, float and flag that depends on it, as the tool would. The working
     sits in hidden columns after the grey ones. The links are written into the formulas
     as cell references, so a link changed in Excel takes effect once the
     file is opened in the tool and downloaded again. A task's Cost reads its
     Resources cell, so that changes in Excel at once. Every formula carries
     the value the tool worked out, for an app that shows a file without
     recalculating it.                                                    */
  var NEG = -999999, POS = 999999;          // "no such limit", below or above any date
  var MAX_ROW = 1000;                       // how far the dropdowns and checks reach
  // [key, heading, width, kind]: in = typed, calc = shown result, help = hidden working (template.js)
  var OUT = T.written('activities').map(function (c) { return [c.key, c.heading, c.width, c.kind]; });
  var GROUP = {};
  T.written('activities').forEach(function (c) { GROUP[c.key] = c.group || ''; });
  var colName = T.colName, COL = {};
  OUT.forEach(function (c, j) { COL[c[0]] = colName(j); });
  // The last column a reader sees, which the critical rows' gold runs to.
  var LAST_CALC = OUT.filter(function (c) { return c[3] === 'calc'; }).map(function (c) { return c[0]; }).pop();
  // The heading row, and the sheet row of the first task under it.
  var HEAD = T.sheet('activities').headerRow || 1, FIRST = HEAD + 1;
  function serial(day) { return day == null ? '' : day + EXCEL_OFFSET; }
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
  function minus(n) { return plus(-n); }

  /* ── Styles: each look registered once, by what it is made of ── */
  function Styles() {
    var fonts = ['<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>'];
    var fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    var borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
    var xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], keys = { '{}': 0 };
    function at(list, x) { var i = list.indexOf(x); if (i < 0) { list.push(x); i = list.length - 1; } return i; }
    function get(o) {
      var key = JSON.stringify(o);
      if (keys[key] != null) return keys[key];
      var font = at(fonts, '<font>' + (o.b ? '<b/>' : '') + (o.i ? '<i/>' : '') + '<sz val="11"/>' +
        (o.color ? '<color rgb="FF' + o.color + '"/>' : '') + '<name val="Calibri"/><family val="2"/></font>');
      var fill = o.fill ? at(fills, '<fill><patternFill patternType="solid"><fgColor rgb="FF' + o.fill + '"/><bgColor indexed="64"/></patternFill></fill>') : 0;
      var border = o.line ? at(borders, '<border><left/><right/><top/><bottom style="thin"><color rgb="FF' + o.line + '"/></bottom><diagonal/></border>') : 0;
      var nf = o.fmt === 'date' ? 164 : o.fmt === 'int' ? 1 : o.fmt === 'text' ? 49 : o.fmt === 'dec1' ? 165 : o.fmt === 'money' ? 3 : 0;
      var al = (o.h || o.v || o.wrap || o.indent) ? '<alignment' + (o.h ? ' horizontal="' + o.h + '"' : '') + (o.v ? ' vertical="' + o.v + '"' : '') +
        (o.wrap ? ' wrapText="1"' : '') + (o.indent ? ' indent="' + o.indent + '"' : '') + '/>' : '';
      xfs.push('<xf numFmtId="' + nf + '" fontId="' + font + '" fillId="' + fill + '" borderId="' + border + '" xfId="0"' +
        (nf ? ' applyNumberFormat="1"' : '') + (font ? ' applyFont="1"' : '') + (fill ? ' applyFill="1"' : '') + (border ? ' applyBorder="1"' : '') +
        (al ? ' applyAlignment="1">' + al + '</xf>' : '/>'));
      return (keys[key] = xfs.length - 1);
    }
    function xml(dxfs) {
      return XML_HEAD + '<styleSheet xmlns="' + NS_MAIN + '">' +
        '<numFmts count="2"><numFmt numFmtId="164" formatCode="d mmm yyyy"/><numFmt numFmtId="165" formatCode="0.0"/></numFmts>' +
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
  // Conditional formats: critical rows gold, missed deadlines and negative float red, and a typed Start
  // or Finish amber where it is not the Scheduled start or finish (the links hold it later, or all three
  // of Start, Finish and Duration were typed and do not agree).
  var DXF = [
    '<dxf><fill><patternFill><bgColor rgb="FFFFF1CC"/></patternFill></fill></dxf>',
    '<dxf><font><b/><color rgb="FFC00000"/></font><fill><patternFill><bgColor rgb="FFFDE2E1"/></patternFill></fill></dxf>',
    '<dxf><font><b/><color rgb="FFC00000"/></font></dxf>',
    // A typed Start or Finish the schedule does not keep: amber, apart from the gold of a critical row.
    '<dxf><font><b/><color rgb="FF9C4A00"/></font><fill><patternFill><bgColor rgb="FFFFD9A8"/></patternFill></fill></dxf>'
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
  /* o: { rows: [{ cells: [], lvl, ht }], cols: [{ w, s, hidden }], freeze: { x, y }, outline, cf: [], dv: [], selected } */
  function sheetXml(o) {
    var nCols = o.cols.length, maxLvl = 0, x = XML_HEAD + '<worksheet xmlns="' + NS_MAIN + '" xmlns:r="' + NS_R + '">';
    o.rows.forEach(function (r) { if (r.lvl > maxLvl) maxLvl = r.lvl; });
    if (o.outline || o.fit) x += '<sheetPr>' + (o.outline ? '<outlinePr summaryBelow="0"/>' : '') + (o.fit ? '<pageSetUpPr fitToPage="1"/>' : '') + '</sheetPr>';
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
    /* Excel's green triangles, off: each row's formulas differ by design (a task's links are written
       into them, and a phase sums the rows under it), so "Inconsistent formula" would mark nearly every
       cell; a WBS code such as 1 is text on purpose; and the working reads cells that may be blank.
       Over every row the dropdowns reach, so rows added in Excel stay quiet too. */
    x += '<ignoredErrors><ignoredError sqref="A1:' + colName(nCols - 1) + Math.max(o.rows.length, MAX_ROW) + '" formula="1" formulaRange="1" ' +
      'unlockedFormula="1" emptyCellReference="1" numberStoredAsText="1"/></ignoredErrors>';
    x += '</worksheet>';
    return x;
  }
  function listCheck(range, items) {
    return '<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="' + range + '"><formula1>"' + items.join(',') + '"</formula1></dataValidation>';
  }
  function numCheck(range, what) {
    return '<dataValidation type="decimal" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" errorStyle="warning" errorTitle="' + what +
      '" error="A number, 0 or more." sqref="' + range + '"><formula1>0</formula1></dataValidation>';
  }
  function pctCheck(range) {
    return '<dataValidation type="decimal" operator="between" allowBlank="1" showErrorMessage="1" errorStyle="warning" errorTitle="% complete" ' +
      'error="A number from 0 to 100: 45 is 45% complete." sqref="' + range + '"><formula1>0</formula1><formula2>100</formula2></dataValidation>';
  }
  /* Start, Finish and Duration agree, as the tool reads them, on row r (the
     first row of a range; Excel moves it down the range): with all three,
     Finish = Start + Duration - 1 (a milestone's Finish is its Start), and a
     Finish is never before the Start. Blank counts as not given. Columns are
     fixed ($C), the row is not. Excel caps a validation's formula and its
     message at 255 characters each, so both are kept short (checked below). */
  function agreeOk(r) {
    var s = '$' + COL.start + r, f = '$' + COL.finish + r, d = '$' + COL.dur + r, m = '$' + COL.ms + r;
    return 'IFERROR(IF(OR(' + s + '="",' + f + '=""),TRUE,IF(' + f + '<' + s + ',FALSE,IF(AND(' + d + '="",' + m + '<>"Yes"),TRUE,' +
      f + '=' + s + '+IF(' + m + '="Yes",0,MAX(ROUND(' + d + ',0),1)-1)))),FALSE)';
  }
  /* Actual start, Actual finish and % complete disagree on row r, as PSched.agreeProgress reads a row
     from a file (an Actual finish wins, else % complete): an Actual finish beside a % complete that is
     not 100, no Actual start, or a later one; or no Actual finish beside 100%, or no Actual start beside
     more than 0%. On a task (Leaf 1) or a row added in Excel (Leaf blank), never a phase. */
  function progressOff(r) {
    var s = '$' + COL.aStart + r, f = '$' + COL.aFinish + r, p = 'N($' + COL.pct + r + ')', l = '$' + COL.leaf + r;
    return 'AND(OR(' + l + '=1,' + l + '=""),OR(AND(ISNUMBER(' + f + '),OR(' + p + '<>100,' + s + '="",' + s + '>' + f + ')),AND(' + f + '="",' + p + '>0,OR(' + p + '>=100,' + s + '=""))))';
  }
  function xmlText(t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var AGREE_RULE = ' With Start, Finish and Duration all filled they must agree (Finish = Start + Duration - 1; a milestone\'s Finish is its Start), and a Finish is never before the Start. Clear one and the tool works it out.';
  // The guard on typing, in the tool's template and in every file it writes: a Start, Finish or Duration
  // that disagrees with the other two is refused.
  function agreeCheck(range, first, kind, msg) {
    var ok = kind === 'date' ? 'OR(' + first + '="",ISNUMBER(' + first + '))' : 'OR(' + first + '="",AND(ISNUMBER(' + first + '),' + first + '>=0))';
    var formula = 'AND(' + ok + ',' + agreeOk(FIRST) + ')', text = msg + AGREE_RULE;
    if (formula.length > 255 || text.length > 255) throw new Error('A Start, Finish and Duration check is over Excel\'s 255 characters.');
    return '<dataValidation type="custom" allowBlank="1" showErrorMessage="1" errorStyle="stop" errorTitle="Start, Finish and Duration" error="' +
      xmlText(text) + '" sqref="' + range + '"><formula1>' + xmlText(formula) + '</formula1></dataValidation>';
  }
  function dateAgreeCheck(range) { return agreeCheck(range, COL.start + FIRST, 'date', 'A date, such as 4 Mar 2027.'); }
  function durAgreeCheck(range) { return agreeCheck(range, COL.dur + FIRST, 'num', 'Days, 0 or more (0 is a milestone).'); }
  function dateCheck(range) {
    return '<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorStyle="warning" errorTitle="Date" ' +
      'error="Enter a date, such as 4 Mar 2027." sqref="' + range + '"><formula1>1</formula1></dataValidation>';
  }

  /* ── The Activities sheet ── */
  function activities(project, S, st) {
    var R = S.rows, n = R.length, ol = S.outline, last = n + HEAD;
    var codeOf = {}, resById = {};
    project.rows.forEach(function (r, i) { codeOf[r.id] = R[i].code; });
    (project.res || []).forEach(function (r) { resById[r.id] = r; });
    function at(key, i) { return COL[key] + (i + FIRST); }
    function within(j, i) { for (var p = ol.parent[j]; p >= 0; p = ol.parent[p]) if (p === i) return true; return false; }
    function linkCell(list) { return list.map(function (L) { return PS.linkText(L.code, L.type, L.lag); }).join(', '); }
    // A phase's Actual start and finish, as its formulas give them: { s, f } day numbers, or null.
    function phaseActual(i) {
      var s = null, f = null, all = true, any = false;
      for (var j = i + 1; j < n && within(j, i); j++) {
        if (R[j].isParent) continue;
        any = true;
        var as = PS.parseDate(project.rows[j].aStart), af = PS.parseDate(project.rows[j].aFinish);
        if (as != null && (s == null || as < s)) s = as;
        if (af == null) all = false; else if (f == null || af > f) f = af;
      }
      return { s: s, f: any && all ? f : null };
    }
    // Looks.
    var head = { in: st.get({ b: true, color: 'FFFFFF', fill: NAVY, h: 'center', v: 'center', wrap: true }),
      act: st.get({ b: true, color: 'FFFFFF', fill: ACT_HEAD, h: 'center', v: 'center', wrap: true }),
      calc: st.get({ b: true, color: INK, fill: CALC_HEAD, line: RULE, h: 'center', v: 'center', wrap: true }),
      help: st.get({ i: true, color: '6B7280', fill: HELP_HEAD, h: 'center', v: 'center', wrap: true }) };
    function look(kind, key, bold) {
      var o = { b: !!bold };
      if (kind !== 'in') o.fill = kind === 'calc' ? CALC : null;
      if (/^(start|finish|deadline|aStart|aFinish|sStart|sFinish|own|es0|es|ef|ls|lf)$/.test(key)) o.fmt = 'date';
      else if (/^(dUsed|tf|ff|late)$/.test(key)) o.fmt = 'int';
      else if (key === 'wbs') o.fmt = 'text';
      else if (key === 'cost') o.fmt = 'money';
      else if (key === 'wt') o.fmt = 'dec1';
      if (/^(ms|crit|dur|dUsed|tf|ff|late|pct|wt)$/.test(key)) o.h = 'center';
      if (!o.fill) delete o.fill;
      if (!o.b) delete o.b;
      return st.get(o);
    }
    // Any rows above the headings carry the project's name, then nothing.
    var rows = [];
    for (var h0 = 1; h0 < HEAD; h0++) rows.push({ cells: h0 === 1 ? [{ v: project.name || '', s: st.get({ b: true }) }] : [] });
    // The headings: what happened (Actual) green, the rest of what is typed navy, the calculated grey.
    rows.push({ ht: 48, cells: OUT.map(function (c) { return { v: c[1], s: head[c[3] === 'in' && GROUP[c[0]] === 'actual' ? 'act' : c[3]] }; }) });
    var leaves = 0;
    R.forEach(function (x, i) {
      var r = project.rows[i], bold = x.isParent, c = {};
      function put(key, v, f) { c[key] = { v: v, f: f, s: key === 'name' ? st.get({ b: bold || undefined, h: 'left', indent: Math.min(x.level, 15) || undefined }) : look(colKind(key), key, bold) }; }
      var preds = project.links.filter(function (L) { return L.to === r.id && codeOf[L.from]; }).map(function (L) { return { code: codeOf[L.from], type: L.type, lag: L.lag }; });
      var succs = project.links.filter(function (L) { return L.from === r.id && codeOf[L.to]; }).map(function (L) { return { code: codeOf[L.to], type: L.type, lag: L.lag }; });
      put('wbs', x.code);
      put('name', r.name || '');
      put('pred', linkCell(preds));
      put('succ', linkCell(succs));
      if (x.isParent) {
        ['start', 'finish', 'dur', 'ms', 'deadline', 'res'].forEach(function (k) { put(k, ''); });
        var a = i + 1, b = i;
        while (b + 1 < n && within(b + 1, i)) b++;
        var span = function (key) { return COL[key] + (a + FIRST) + ':' + COL[key] + (b + FIRST); };
        // Its Actual start: the earliest of its tasks'. Its Actual finish: the latest, once every task
        // under it has one. A phase between holds the same of its own tasks, so the range can take it in.
        if (COL.aStart && COL.aFinish) {
          var pa = phaseActual(i), Ld = span('leaf'), As = span('aStart'), Af = span('aFinish'), ast = st.get({ b: true, fill: CALC, fmt: 'date' });
          c.aStart = { v: pa.s == null ? '' : serial(pa.s), s: ast, f: 'IF(COUNT(' + As + ')=0,"",MIN(' + As + '))' };
          c.aFinish = { v: pa.f == null ? '' : serial(pa.f), s: ast, f: 'IF(SUMPRODUCT((' + Ld + '=1)*ISNUMBER(' + Af + '))<COUNTIF(' + Ld + ',1),"",MAX(' + Af + '))' };
        }
        put('es', serial(x.es), 'MIN(' + span('es') + ')');
        put('ef', serial(x.ef), 'MAX(' + span('ef') + ')');
        put('ls', serial(x.ls), 'MIN(' + span('ls') + ')');
        put('lf', serial(x.lf), 'MAX(' + span('lf') + ')');
        put('sStart', serial(x.es), at('es', i));
        put('sFinish', serial(x.ef - 1), at('ef', i) + '-1');
        put('dUsed', x.ef - x.es, at('ef', i) + '-' + at('es', i));
        put('tf', x.tf, 'MIN(' + span('tf') + ')');
        put('ff', '');
        put('crit', x.critical ? 'Yes' : 'No', 'IF(COUNTIF(' + span('crit') + ',"Yes")>0,"Yes","No")');
        put('late', x.late || 0, 'MAX(' + span('late') + ')');
        put('cost', x.cost, 'SUMIF(' + span('leaf') + ',1,' + span('cost') + ')');
        put('wt', x.weight * 100, 'SUMIF(' + span('leaf') + ',1,' + span('wt') + ')');
        // Its % complete: the tasks under it, each by its weight, or alike when none has any.
        var Ls = span('leaf'), Ps = span('pct'), Ws = span('wt');
        c.pct = { v: x.pct, s: st.get({ b: true, fill: CALC, fmt: 'dec1', h: 'center' }),
          f: 'IF(SUMIF(' + Ls + ',1,' + Ws + ')>0,SUMPRODUCT((' + Ls + '=1)*' + Ps + '*' + Ws + ')/SUMIF(' + Ls + ',1,' + Ws + '),SUMPRODUCT((' + Ls + '=1)*' + Ps + ')/MAX(1,COUNTIF(' + Ls + ',1)))' };
        put('leaf', 0);
      } else {
        leaves++;
        var asg = (r.asg || []).filter(function (q) { return resById[q.r]; }).map(function (q) {
          return resById[q.r].name + (q.q != null ? '[' + q.q + ']' : '');
        }).join(', ');
        var sd = PS.parseDate(r.start), fd = PS.parseDate(r.finish), dd = PS.parseDate(r.deadline);
        put('start', r.start ? (sd == null ? String(r.start) : serial(sd)) : '');
        put('finish', r.finish ? (fd == null ? String(r.finish) : serial(fd)) : '');
        put('deadline', r.deadline ? (dd == null ? String(r.deadline) : serial(dd)) : '');
        put('dur', r.dur == null || r.dur === '' ? '' : r.dur);
        put('ms', r.ms ? 'Yes' : 'No');
        put('res', asg);
        put('pct', x.pctIn == null ? '' : x.pctIn);
        var asd = PS.parseDate(r.aStart), afd = PS.parseDate(r.aFinish);
        put('aStart', r.aStart ? (asd == null ? String(r.aStart) : serial(asd)) : '');
        put('aFinish', r.aFinish ? (afd == null ? String(r.aFinish) : serial(afd)) : '');
        var Cs = at('start', i), Cf = at('finish', i), Cd = at('dur', i), Cm = at('ms', i);
        // T: the Deadline as typed, the target the backward pass and Days late count from.
        var Q = at('isMs', i), Rf = at('fill', i), Sd = at('dIn', i), T = at('deadline', i), U = at('anch', i), W = at('es0', i);
        var L = at('dUsed', i), X = at('es', i), Y = at('ef', i), Z = at('ls', i), AA = at('lf', i), AB = at('endT', i), AC = at('endSide', i), M = at('tf', i), K = at('sFinish', i);
        var pe = x.preds.map(function (e) { return { e: e, es: at('es', e.a), ef: at('ef', e.a) }; });
        var se = x.succs.map(function (e) { return { e: e, es: at('es', e.b), ef: at('ef', e.b), ls: at('ls', e.b), lf: at('lf', e.b) }; });
        var hasFinishLinks = pe.some(function (p) { return p.e.type === 'FF' || p.e.type === 'SF'; });
        put('isMs', x.ms, 'OR(' + Cm + '="Yes",' + Cm + '=TRUE,AND(ISNUMBER(' + Cd + '),' + Cd + '=0))');
        put('fill', x.fill, 'AND(NOT(' + Q + '),' + Cs + '="",' + Cd + '="",' + Cf + '<>"")');
        put('dIn', x.fill ? '' : x.D, 'IF(' + Q + ',0,IF(' + Cd + '<>"",ROUND(' + Cd + ',0),IF(AND(' + Cs + '<>"",' + Cf + '<>""),MAX(1,' + Cf + '-' + Cs + '+1),IF(' + Cf + '<>"","",1))))');
        // A Finish beside a known length and no Start: the task is planned back from it (FA), and with
        // nothing before it, it is fixed there (U, the column).
        var FA = 'AND(' + Cs + '="",' + Cf + '<>"",OR(' + Cd + '<>"",' + Q + '))';
        put('anch', x.anchored, pe.length ? 'FALSE' : FA);
        var own = x.start != null ? x.start : x.anchored ? (x.ms ? x.finish : x.finish - x.D + 1) : null;
        put('own', serial(own), 'IF(' + Cs + '<>"",' + Cs + ',IF(' + U + ',IF(' + Q + ',' + Cf + ',' + Cf + '-' + Sd + '+1),""))');
        // Start candidates that do not depend on its own duration.
        var t0 = ['IF(' + Cs + '<>"",' + Cs + ',' + NEG + ')'], v0 = [];
        if (x.start != null) v0.push(x.start);
        t0.push('IF(' + FA + ',IF(' + Q + ',' + Cf + '+1,' + Cf + '-' + Sd + '+1),' + NEG + ')');
        if (x.finAt) v0.push(x.ms ? x.finish + 1 : x.finish - x.D + 1);
        pe.forEach(function (p) {
          var P = R[p.e.a];
          if (p.e.type === 'FS') { t0.push(p.ef + plus(p.e.lag)); v0.push(P.ef + p.e.lag); }
          else if (p.e.type === 'SS') { t0.push(p.es + plus(p.e.lag)); v0.push(P.es + p.e.lag); }
        });
        t0.push('IF(AND(' + Cs + '="",NOT(' + U + ')),UnlinkedStart,' + NEG + ')');
        if (x.start == null && !x.anchored) v0.push(S.p0);
        var es0 = x.fill ? x.es : Math.max.apply(null, v0);
        put('es0', serial(es0), fn('MAX', t0));
        // Duration: known, or from its start to the Finish.
        var fillEnd = [Cf + '+1'];
        pe.forEach(function (p) {
          if (p.e.type === 'FF') fillEnd.push(p.ef + plus(p.e.lag));
          else if (p.e.type === 'SF') fillEnd.push(p.es + plus(p.e.lag));
        });
        put('dUsed', x.D, 'IF(' + Rf + ',MAX(1,' + fn('MAX', fillEnd) + '-' + W + '),' + Sd + ')');
        if (hasFinishLinks) {
          var t1 = [W];
          pe.forEach(function (p) {
            if (p.e.type === 'FF') t1.push(p.ef + plus(p.e.lag) + '-' + L);
            else if (p.e.type === 'SF') t1.push(p.es + plus(p.e.lag) + '-' + L);
          });
          put('es', serial(x.es), 'IF(' + Rf + ',' + W + ',' + fn('MAX', t1) + ')');
        } else put('es', serial(x.es), W);
        put('ef', serial(x.ef), X + '+' + L);
        // Which side of the day a milestone sits on: the end, when a finish-side link sets it.
        var tE = [String(NEG)], vE = [];
        pe.forEach(function (p) {
          var P = R[p.e.a];
          if (p.e.type === 'FS') { tE.push(p.ef + plus(p.e.lag)); vE.push(P.ef + p.e.lag); }
          else if (p.e.type === 'FF') { tE.push(p.ef + plus(p.e.lag) + '-' + L); vE.push(P.ef + p.e.lag - x.D); }
        });
        tE.push('IF(AND(' + Cs + '="",' + Cf + '<>"",' + Q + '),' + Cf + '+1,' + NEG + ')');
        if (x.finAt && x.ms) vE.push(x.finish + 1);
        put('endT', vE.length ? serial(Math.max.apply(null, vE)) : NEG, fn('MAX', tE));
        put('endSide', !!x.endSide, 'AND(' + L + '=0,' + AB + '=' + X + ',OR(' + Cs + '="",' + Cs + '<' + X + '))');
        // Backward pass.
        var tL = ['ProjectFinish+1', 'IF(' + T + '<>"",' + T + '+IF(AND(' + L + '=0,NOT(' + AC + ')),0,1),' + POS + ')'];
        se.forEach(function (q) {
          var g = q.e.lag;
          if (q.e.type === 'FS') tL.push(q.ls + minus(g));
          else if (q.e.type === 'SS') tL.push(q.ls + minus(g) + '+' + L);
          else if (q.e.type === 'FF') tL.push(q.lf + minus(g));
          else tL.push(q.lf + minus(g) + '+' + L);
        });
        put('lf', serial(x.lf), fn('MIN', tL));
        put('ls', serial(x.ls), AA + '-' + L);
        put('sStart', serial(PS.startShown(x)), 'IF(' + L + '=0,' + K + ',' + X + ')');
        put('sFinish', serial(PS.finishShown(x)), 'IF(' + L + '=0,IF(' + AC + ',' + X + '-1,' + X + '),' + Y + '-1)');
        put('tf', x.tf, Z + '-' + X);
        var base = se.length ? fn('MIN', se.map(function (q) {
          var g = minus(q.e.lag);
          if (q.e.type === 'FS') return q.es + '-' + Y + g;
          if (q.e.type === 'SS') return q.es + '-' + X + g;
          if (q.e.type === 'FF') return q.ef + '-' + Y + g;
          return q.ef + '-' + X + g;
        })) : 'ProjectFinish+1-' + Y;
        put('ff', x.ff, 'MAX(0,MIN(' + base + ',MAX(' + M + ',0)))');
        put('crit', x.critical ? 'Yes' : 'No', 'IF(' + M + '<=0,"Yes","No")');
        put('late', x.late || 0, 'IF(' + T + '<>"",MAX(0,' + K + '-' + T + '),0)');
        // Its cost, read from the Resources cell as it stands, so a resource added, removed or
        // changed there in Excel costs what it should at once.
        put('cost', x.cost, costFormula(at('res', i), L));
        c.cost.arr = true;
        put('wt', x.weight * 100, 'IF(TaskCost>0,' + at('cost', i) + '/TaskCost,IF(TaskDays>0,' + L + '/TaskDays,0))*100');
        put('leaf', 1);
      }
      rows.push({ lvl: Math.min(7, x.level), cells: OUT.map(function (o) { return c[o[0]] || null; }) });
    });
    var all = function (key) { return COL[key] + FIRST + ':' + COL[key] + Math.max(FIRST, last); };
    var cols = OUT.map(function (o) {
      var key = o[0], s = 0;
      if (key === 'start' || key === 'finish' || key === 'deadline' || key === 'aStart' || key === 'aFinish') s = st.get({ fmt: 'date' });
      else if (key === 'wbs') s = st.get({ fmt: 'text' });
      else if (key === 'ms' || key === 'dur' || key === 'pct') s = st.get({ h: 'center' });
      return { w: o[2], s: s, hidden: o[3] === 'help' };
    });
    var reach = function (key) { return COL[key] + FIRST + ':' + COL[key] + MAX_ROW; };
    return {
      xml: sheetXml({
        rows: rows, cols: cols, freeze: { x: 2, y: HEAD }, outline: true, fit: true, selected: true,
        cf: n ? [
          // Pasted past the guard (Excel checks only what is typed), or a Milestone set to Yes: the three cells amber.
          '<conditionalFormatting sqref="' + reach('start') + ' ' + reach('finish') + ' ' + reach('dur') + '"><cfRule type="expression" dxfId="3" priority="1"><formula>' + xmlText('NOT(' + agreeOk(FIRST) + ')') + '</formula></cfRule></conditionalFormatting>',
          '<conditionalFormatting sqref="' + all('start') + '"><cfRule type="expression" dxfId="3" priority="2"><formula>AND(' + COL.start + FIRST + '&lt;&gt;"",' + COL.start + FIRST + '&lt;&gt;' + COL.sStart + FIRST + ')</formula></cfRule></conditionalFormatting>',
          '<conditionalFormatting sqref="' + all('finish') + '"><cfRule type="expression" dxfId="3" priority="3"><formula>AND(' + COL.finish + FIRST + '&lt;&gt;"",' + COL.finish + FIRST + '&lt;&gt;' + COL.sFinish + FIRST + ')</formula></cfRule></conditionalFormatting>',
          '<conditionalFormatting sqref="' + all('late') + '"><cfRule type="cellIs" dxfId="1" priority="5" operator="greaterThan"><formula>0</formula></cfRule></conditionalFormatting>',
          '<conditionalFormatting sqref="' + all('tf') + '"><cfRule type="cellIs" dxfId="2" priority="6" operator="lessThan"><formula>0</formula></cfRule></conditionalFormatting>',
          '<conditionalFormatting sqref="A' + FIRST + ':' + COL[LAST_CALC] + last + '"><cfRule type="expression" dxfId="0" priority="7"><formula>$' + COL.crit + FIRST + '="Yes"</formula></cfRule></conditionalFormatting>'
        ].concat(COL.aStart && COL.aFinish && COL.pct ? [
          // Actual start, Actual finish and % complete that do not agree: the three cells amber, on a task
          // (or a row added in Excel), as the tool will settle them when the file is opened.
          '<conditionalFormatting sqref="' + reach('aStart') + ' ' + reach('aFinish') + ' ' + reach('pct') + '"><cfRule type="expression" dxfId="3" priority="4"><formula>' + xmlText(progressOff(FIRST)) + '</formula></cfRule></conditionalFormatting>'
        ] : []) : [],
        dv: [listCheck(reach('ms'), ['Yes', 'No']), durAgreeCheck(reach('dur')), dateAgreeCheck(reach('start') + ' ' + reach('finish'))]
          .concat(COL.deadline || COL.aStart ? [dateCheck(((COL.deadline ? reach('deadline') : '') + (COL.aStart ? ' ' + reach('aStart') + ' ' + reach('aFinish') : '')).trim())] : [])
          .concat(COL.pct ? [pctCheck(reach('pct'))] : [])
      }),
      last: last, leaves: leaves, all: all
    };
  }
  /* A task's Cost, worked out from its Resources cell as it stands: the same
     "Crew[2], Crane, Budget[4500]" the tool writes and reads, matched against
     every name on the Resources sheet (up to RES_ROWS of them, so a resource
     added there counts too). Each name is looked for as ",NAME[" (an amount
     in brackets) or ",NAME," (no amount, which is 1 a day), after the cell
     is put in capitals, its spaces taken out, ; read as , and [] as nothing,
     and a comma put at each end: so "crew [2]" finds Crew, and Crew is never
     found inside "Crew lead". The amount is read with . as its decimal point
     in any language of Excel (MID(1/2,2,1) is the one Excel uses), and
     commas in it are thousands. Then, as the tool works it out:
       Money            the amount in brackets is the cost (none: no cost)
       Man, Machine     amount a day (1 when none) x the task's days x the
                        resource's Unit price (blank: no cost)
     Plain text functions (FIND, MID, SUBSTITUTE), not REGEXEXTRACT, so it
     works in Excel 2010 on, LibreOffice and Google Sheets alike. Entered as
     an array formula (arr), so the IFs work over the whole range in every
     version of Excel.                                                     */
  var RES_ROWS = 200;
  function costFormula(resCell, days) {
    var RC = T.written('resources').map(function (c) { return c.key; }), R1 = (T.sheet('resources').headerRow || 1) + 1;
    function range(key) { var L = colName(RC.indexOf(key)); return sref('resources') + '$' + L + '$' + R1 + ':$' + L + '$' + (R1 + RES_ROWS - 1); }
    var txt = '","&SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(UPPER(' + resCell + ')," ",""),";",","),"[]","")&","';
    var nm = 'SUBSTITUTE(UPPER(' + range('name') + ')," ","")';
    var at = 'FIND(","&' + nm + '&"[",' + txt + ')';
    var inside = 'MID(' + txt + ',' + at + '+LEN(' + nm + ')+2,FIND("]",' + txt + ',' + at + ')-' + at + '-LEN(' + nm + ')-2)';
    var amount = 'VALUE(SUBSTITUTE(SUBSTITUTE(' + inside + ',",",""),".",MID(1/2,2,1)))';
    var bare = 'ISNUMBER(FIND(","&' + nm + '&",",' + txt + '))';
    return 'SUM(IF(' + nm + '="",0,IF(' + range('type') + '="Money",IFERROR(' + amount + ',0),' +
      'IFERROR(' + amount + ',IF(' + bare + ',1,0))*' + days + '*IFERROR(' + range('price') + '*1,0))))';
  }
  function colKind(key) { for (var j = 0; j < OUT.length; j++) if (OUT[j][0] === key) return OUT[j][3]; return 'in'; }

  /* ── Resources, Project, How to use ── */
  // A sheet's name as a formula writes it before a cell: Activities! or 'How to use'!
  function sref(which) {
    var nm = T.sheet(which).name;
    return (/^[A-Za-z_][A-Za-z0-9_.]*$/.test(nm) ? nm : "'" + nm.replace(/'/g, "''") + "'") + '!';
  }
  function resourcesSheet(project, st) {
    var hs = st.get({ b: true, color: 'FFFFFF', fill: NAVY, h: 'center', v: 'center', wrap: true }), ds = st.get({ fmt: 'date' });
    var RC = T.written('resources'), RH = T.sheet('resources').headerRow || 1, R1 = RH + 1, at = {};
    RC.forEach(function (c, j) { at[c.key] = colName(j); });
    var rows = [];
    for (var h0 = 1; h0 < RH; h0++) rows.push({ cells: [] });
    rows.push({ ht: 30, cells: RC.map(function (c) { return { v: c.heading, s: hs }; }) });
    (project.res || []).forEach(function (r) {
      var f = PS.parseDate(r.from), t = PS.parseDate(r.to);
      var v = { name: { v: r.name || '' }, type: { v: PS.RES_TYPES[r.type] || 'Man' }, cap: { v: r.cap == null || r.cap === '' ? '' : r.cap },
        price: { v: r.type === 'money' || r.price == null || r.price === '' ? '' : r.price },
        from: { v: r.from ? (f == null ? String(r.from) : serial(f)) : '', s: ds }, to: { v: r.to ? (t == null ? String(r.to) : serial(t)) : '', s: ds } };
      rows.push({ cells: RC.map(function (c) { return v[c.key] || null; }) });
    });
    var range = function (k) { return at[k] + R1 + ':' + at[k] + MAX_ROW; }, dv = [];
    if (at.type) dv.push(listCheck(range('type'), ['Man', 'Machine', 'Money']));
    if (at.cap) dv.push(numCheck(range('cap'), 'Capacity'));
    if (at.price) dv.push(numCheck(range('price'), 'Unit price'));
    var dates = ['from', 'to'].filter(function (k) { return at[k]; }).map(range);
    // Side by side, as written, they share one range.
    if (dates.length === 2 && T.colName(RC.map(function (c) { return c.key; }).indexOf('from') + 1) === at.to) dates = [at.from + R1 + ':' + at.to + MAX_ROW];
    if (dates.length) dv.push(dateCheck(dates.join(' ')));
    return sheetXml({ rows: rows, freeze: { y: RH },
      cols: RC.map(function (c) { return /^(from|to)$/.test(c.key) ? { w: c.width, s: ds } : { w: c.width }; }), dv: dv });
  }
  function projectSheet(project, S, A, st) {
    var lab = st.get({ b: true }), sec = st.get({ b: true, color: 'FFFFFF', fill: NAVY }), ds = st.get({ fmt: 'date' });
    var cd = st.get({ fmt: 'date', fill: CALC }), ci = st.get({ fmt: 'int', fill: CALC }), cm = st.get({ fmt: 'money', fill: CALC });
    var a = sref('activities'), ps = PS.parseDate(project.start), PF = T.sheet('project').fields;
    var crit = S.acts.filter(function (k) { return S.rows[k].critical; }).length, late = S.acts.filter(function (k) { return S.rows[k].late > 0; }).length;
    var rows = [
      { cells: [{ v: PF[0].label, s: lab }, { v: project.name || '' }] },
      { cells: [{ v: PF[1].label, s: lab }, { v: project.start ? (ps == null ? String(project.start) : serial(ps)) : '', s: ds }] },
      { cells: [] },
      { cells: [{ v: 'Schedule (calculated)', s: sec }, { v: '', s: sec }] },
      { cells: [{ v: 'Starts on (calculated)', s: lab }, { v: serial(S.start), f: 'MIN(' + a + A.all('es') + ')', s: cd }] },
      { cells: [{ v: 'Finishes on (calculated)', s: lab }, { v: serial(S.finish - 1), f: 'MAX(' + a + A.all('ef') + ')-1', s: cd }] },
      { cells: [{ v: 'Length, days (calculated)', s: lab }, { v: S.span, f: 'B6+1-B5', s: ci }] },
      { cells: [{ v: 'Tasks (calculated)', s: lab }, { v: A.leaves, f: 'SUM(' + a + A.all('leaf') + ')', s: ci }] },
      { cells: [{ v: 'Critical tasks (calculated)', s: lab }, { v: crit, f: 'COUNTIFS(' + a + A.all('leaf') + ',1,' + a + A.all('crit') + ',"Yes")', s: ci }] },
      { cells: [{ v: 'Missed deadlines (calculated)', s: lab }, { v: late, f: 'COUNTIFS(' + a + A.all('leaf') + ',1,' + a + A.all('late') + ',">0")', s: ci }] },
      { cells: [{ v: 'Start of a task with no Start or predecessor (calculated)', s: lab },
        { v: serial(S.p0), f: 'IF(B2<>"",B2,IF(COUNT(' + a + A.all('own') + ')>0,MIN(' + a + A.all('own') + '),TODAY()))', s: cd }] },
      // Progress: what weighs each task, and the project's % complete.
      { cells: [{ v: 'Cost of the tasks (calculated)', s: lab }, { v: S.cost, f: 'SUMIF(' + a + A.all('leaf') + ',1,' + a + A.all('cost') + ')', s: cm }] },
      { cells: [{ v: 'Days of the tasks, added up (calculated)', s: lab }, { v: S.acts.reduce(function (t, k) { return t + Math.max(0, S.rows[k].D); }, 0), f: 'SUMIF(' + a + A.all('leaf') + ',1,' + a + A.all('dUsed') + ')', s: ci }] },
      { cells: [{ v: 'Tasks weighted by (calculated)', s: lab }, { v: S.weightBy === 'cost' ? 'Cost' : 'Duration', f: 'IF(B12>0,"Cost","Duration")', s: st.get({ fill: CALC }) }] },
      { cells: [{ v: '% complete (calculated)', s: lab }, { v: S.pct, f: 'IF(SUMIF(' + a + A.all('leaf') + ',1,' + a + A.all('wt') + ')>0,SUMPRODUCT((' + a + A.all('leaf') + '=1)*' + a + A.all('pct') + '*' + a + A.all('wt') + ')/SUMIF(' + a + A.all('leaf') + ',1,' + a + A.all('wt') + '),SUMPRODUCT((' + a + A.all('leaf') + '=1)*' + a + A.all('pct') + ')/MAX(1,COUNTIF(' + a + A.all('leaf') + ',1)))', s: st.get({ fmt: 'dec1', fill: CALC }) }] }
    ];
    return sheetXml({ rows: rows, cols: [{ w: 52 }, { w: 34 }], fit: true, dv: [dateCheck('B2')] });
  }
  // The hidden working columns, as letters: the first to the last.
  function helpSpan() {
    var h = OUT.map(function (c, j) { return c[3] === 'help' ? colName(j) : null; }).filter(Boolean);
    return h.length ? h[0] + ' to ' + h[h.length - 1] : '';
  }
  function AH(key) { return T.heading('activities', key); }
  var NOTES = [
    ['How to use this workbook', ''],
    ['', ''],
    ['Change in Excel', ''],
    ['Start, Finish, Duration, Milestone, Deadline', 'Change them and every grey column updates at once: the scheduled dates, float, Critical and Days late are formulas.'],
    ['Resources, % complete, Unit price', 'Change them and every Cost and Weight, each phase\'s % complete and the project\'s % complete on the Project sheet update at once. A task\'s Cost reads its Resources cell as it stands, so Crew[2] changed to Crew[3], Crane counts both at once, and so does a resource added on the Resources sheet.'],
    ['Task name, Project name', 'Change them freely. They are read when the file is opened in the tool.'],
    ['Links, rows and WBS codes', 'The links are built into the formulas. After changing Predecessors or Successors, or adding, removing or moving a row, open the file in the Gantt Chart Maker, the Project Schedule Network Diagram Maker or the S-Curve Generator and download it again to rebuild the formulas. Resource capacity and availability are checked in the tool.'],
    ['', ''],
    [T.sheet('activities').name + ' sheet', ''],
    ['Column order', 'Left to right: the task (WBS, Task name), what really happened (Actual start, Actual finish and % complete, under green headings), the plan (Start, Finish, Duration, Milestone, Deadline), the links (Predecessors, Successors), the Resources, then the calculated columns in grey.'],
    [AH('wbs'), 'The outline code: 1 is a phase, 1.1 a row under it, 1.1.1 a row under that. Phases take their dates from the rows under them. Excel groups the rows the same way.'],
    [AH('name'), 'Required.'],
    [AH('aStart'), 'Optional: the day work on the task really began. It never moves the plan; the S-Curve Generator draws its Actual line from it. A phase\'s is the earliest of its tasks\'.'],
    [AH('aFinish'), 'Optional: the day the task was really done, which makes it 100% complete. Leave it blank while the task is still running. A phase\'s is the latest of its tasks\', once all of them are done.'],
    [AH('pct'), 'How much of the task is done, from 0 to 100: 45 is 45%. Fill it in on the tasks only. 100 means done, so it goes with an Actual finish, and anything above 0 with an Actual start. A phase\'s % complete is worked out from the tasks under it, each counted by its Weight.'],
    [AH('start'), 'A date. Leave it blank to start right after the predecessors. Beside predecessors it is the earliest the task may begin: if they hold it later, the cell turns amber.'],
    [AH('finish'), 'The day the task finishes, so it always agrees with the Duration: give two of Start, Finish and Duration and the third follows. A Finish and a Duration with no Start plan the task back from the Finish. A Finish alone runs the task from its predecessors to that day. With all three, Start and Duration are used.'],
    [AH('dur'), 'Calendar days, weekends included. 0 makes a milestone.'],
    [AH('ms'), 'Yes for a milestone or deliverable: a point in time with no duration.'],
    [AH('deadline'), 'Optional: the date the task should be done by, a target and never a date it is planned on. If the schedule runs past it, the task is flagged in Days late and its float turns negative back along its chain.'],
    [AH('pred'), 'WBS codes this task waits for, separated by commas. 1.2 means finish-to-start. Add SS, FF or SF and a lag: 1.2SS+3, 2.1FF-1.'],
    [AH('succ'), 'The same, the other way round. Either column is enough: both are read.'],
    [AH('res'), 'Names from the Resources sheet, separated by commas, each with an amount in brackets: Crew[2] is 2 a day, Crane alone is 1 a day, Budget[5000] is a cost. Write the amount as a plain number (2.5, 12000 or 12,000).'],
    [AH('cost'), 'What the task costs, read from its Resources cell: its Money amounts, plus each Man or Machine amount a day, times its days, times that resource\'s Unit price. Crew[2] for 5 days at a Unit price of 400 is 4,000. A name not on the Resources sheet costs nothing.'],
    [AH('wt'), 'The task\'s share of the cost of all the tasks. With no costs at all, its share of their days instead. It weighs the task in its phase\'s % complete, and in the S-Curve Generator.'],
    ['Grey columns', 'Calculated by formulas, from the critical path method. They are skipped when the file is opened in the tool, which works the schedule out again.'],
    ['Gold rows', 'Critical: no float, so a day late here delays the finish or a deadline.'],
    ['Red', 'A missed deadline, or negative float.'],
    ['Start, Finish and Duration', 'Give any two and the third follows. Excel refuses a third that does not agree with the other two (Finish = Start + Duration - 1, a milestone\'s Finish is its Start) and a Finish before the Start: clear one of them first. A row pasted past that check turns amber.'],
    ['Amber Actual start, Actual finish or % complete', 'The three do not agree: an Actual finish with a % complete under 100, or with no Actual start (or a later one); or 100% with no Actual finish; or more than 0% with no Actual start. When the file is opened in the tool they are made to agree, an Actual finish winning, else the % complete, and a missing date is taken from the schedule. The tool says which rows it changed.'],
    ['Amber Start or Finish', 'A date you typed that the schedule does not keep: a predecessor holds the task later (a Start beside predecessors is only the earliest it may begin), or Start, Finish and Duration were all typed and do not agree, when Start and Duration are used. Clear the amber date, or change it to the Scheduled one.'],
    ['Hidden columns ' + helpSpan(), 'The working behind the grey columns, one step a column. Unhide them to follow a formula.'],
    ['', ''],
    [T.sheet('resources').name + ' sheet', ''],
    [T.heading('resources', 'type'), 'Man (people), Machine (equipment) or Money (a budget).'],
    [T.heading('resources', 'cap'), 'Man and Machine: units available a day. Money: the total budget.'],
    [T.heading('resources', 'price'), 'Man and Machine: the price of one unit, in the unit the tasks count it in (a person a day for Crew[2], or an hour when a task\'s amount counts hours). A task\'s Cost is its amount a day, times its days, times this. Leave it blank for no cost. Money has none: its amounts are costs already.'],
    ['Available from / to', 'Optional dates. Using the resource outside them is flagged in the tool.'],
    ['', ''],
    [T.sheet('project').name + ' sheet', 'The project name and start, then a summary of the schedule, calculated, with the cost of the tasks and the project\'s % complete.'],
    ['', ''],
    ['Your project stays on your computer. Open this file in the Gantt Chart Maker at tool.adjiebrotots.com/gantt-chart-maker/ for the Gantt chart and the resource checks, in the Project Schedule Network Diagram Maker at tool.adjiebrotots.com/network-diagram-maker/ for the arrow (AOA) and node (AON) diagrams and the critical path, or in the S-Curve Generator at tool.adjiebrotots.com/s-curve-generator/ for its planned and actual S-curve.', '']
  ];
  function notesSheet(st) {
    var title = st.get({ b: true }), sec = st.get({ b: true, color: 'FFFFFF', fill: NAVY }), lab = st.get({ b: true, v: 'top' }), body = st.get({ wrap: true, v: 'top' });
    var rows = NOTES.map(function (r, i) {
      if (i === 0) return { cells: [{ v: r[0], s: title }] };
      if (r[0] && !r[1] && i < NOTES.length - 1) return { cells: [{ v: r[0], s: sec }, { v: '', s: sec }] };
      if (!r[1]) return { cells: [{ v: r[0] }] };            // a closing line, running across
      return { cells: [{ v: r[0], s: lab }, { v: r[1], s: body }] };
    });
    return sheetXml({ rows: rows, cols: [{ w: 36 }, { w: 100 }], fit: true });
  }

  /* ── The package ── */
  var SHEET_NAMES = T.ORDER.map(function (k) { return T.sheet(k).name; });
  function xlsxFiles(project, S) {
    S = S || PS.schedule(project, { projectStart: PS.parseDate(project.start) });
    var st = Styles(), A = activities(project, S, st);
    var sheets = [A.xml, resourcesSheet(project, st), projectSheet(project, S, A, st), notesSheet(st)];
    var CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    return [
      { name: '[Content_Types].xml', text: XML_HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="' + CT + 'sheet.main+xml"/>' +
        sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + CT + 'worksheet+xml"/>'; }).join('') +
        '<Override PartName="/xl/styles.xml" ContentType="' + CT + 'styles+xml"/>' +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>' },
      { name: '_rels/.rels', text: XML_HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="' + NS_R + '/officeDocument" Target="xl/workbook.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>' },
      { name: 'docProps/core.xml', text: XML_HEAD + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
        'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
        '<dc:title>' + xmlEsc(project.name || 'Project schedule') + '</dc:title></cp:coreProperties>' },
      { name: 'xl/workbook.xml', text: XML_HEAD + '<workbook xmlns="' + NS_MAIN + '" xmlns:r="' + NS_R + '"><workbookPr/>' +
        '<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="16000" activeTab="0"/></bookViews><sheets>' +
        SHEET_NAMES.map(function (nm, i) { return '<sheet name="' + nm + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets>' +
        '<definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">' + xmlEsc(sref('activities')) + '$' + HEAD + ':$' + HEAD + '</definedName>' +
        '<definedName name="ProjectFinish">' + xmlEsc(sref('project')) + '$B$6</definedName>' +
        '<definedName name="TaskCost">' + xmlEsc(sref('project')) + '$B$12</definedName><definedName name="TaskDays">' + xmlEsc(sref('project')) + '$B$13</definedName>' +
        '<definedName name="UnlinkedStart">' + xmlEsc(sref('project')) + '$B$11</definedName></definedNames>' +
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
    if (projField(h[0])) return 'proj';
    var rm = mapHead(block.rows[0], 'resources').map;
    if (rm.name === 0 && (rm.type != null || rm.cap != null)) return 'res';
    var m = mapHead(block.rows[0], 'activities').map;
    if (m.name != null) return 'act';
    return null;
  }
  // A Project sheet label (column A), as the key it is, else null.
  function projField(label) {
    var n = norm(label), f = T.sheet('project').fields;
    for (var i = 0; i < f.length; i++) if (f[i].match.test(n)) return f[i].key;
    return null;
  }
  // "headings such as WBS, Task name, Start, Duration (days), Predecessors": the template's required ones.
  function suchAs() {
    return T.written('activities').filter(function (c) { return c.kind === 'in' && c.required; }).slice(0, 5).map(function (c) { return c.heading; }).join(', ');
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
  /* A % complete, 0 to 100, from a cell: 45, or a cell Excel shows as 45%
     (stored as 0.45), or the text "45%". shown is the cell as Excel shows it,
     when the sheet was read with it. Null when blank. */
  function readPct(v, shown, report, where) {
    if (blank(v)) return null;
    var n = null;
    if (typeof shown === 'string' && /%\s*$/.test(shown)) n = PS.parsePct(shown);
    if (n == null || isNaN(n)) n = PS.parsePct(v);
    if (n == null || isNaN(n)) { report.errors.push(where + ': "' + String(v).trim() + '" is not a number from 0 to 100.'); return null; }
    if (n < 0 || n > 100) { report.warns.push(where + ': ' + n + ' was held between 0 and 100.'); n = Math.max(0, Math.min(100, n)); }
    return Math.round(n * 1e6) / 1e6;
  }
  /* rows: arrays of cells per block. Returns { project, report }, or
     throws an Error whose message says why nothing could be read. */
  function fromTables(actRows, resRows, projRows, fileName, opts) {
    var report = { errors: [], warns: [], notes: [] };
    // The sheet row of the headings, so a problem is reported on the row Excel shows.
    var base = opts && opts.headRow ? opts.headRow - 1 : 0;
    if (!actRows || !actRows.length) throw new Error('No activities were found. The first row should be headings such as ' + suchAs() + '.');
    var H = mapHead(actRows[0], 'activities'), M = H.map;
    if (M.name == null) throw new Error('There is no ' + T.heading('activities', 'name') + ' column. The first row should be headings such as ' + suchAs() + '.');
    if (H.unknown.length) report.notes.push('Column' + (H.unknown.length > 1 ? 's' : '') + ' ' + H.unknown.map(function (u) { return '"' + u + '"'; }).join(', ') + (H.unknown.length > 1 ? ' were' : ' was') + ' not read.');
    var nextId = 1;
    var project = { v: 1, name: '', start: '', rows: [], links: [], res: [], nextId: 1 };
    // Resources first, so assignments can find them.
    var resByName = {};
    if (resRows && resRows.length) {
      var RH = mapHead(resRows[0], 'resources').map;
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
    if (projRows) projRows.forEach(function (r) {
      var k = projField(r[0]);
      if (k === 'name') project.name = String(r[1] == null ? '' : r[1]).trim();
      else if (k === 'start') project.start = readDate(r[1], report, T.sheet('project').fields[1].label);
    });
    // Activities.
    var codeToId = {}, pending = [], lastLevel = 0;
    actRows.slice(1).forEach(function (r, i) {
      if (rowBlank(r)) return;
      var line = i + 2 + base, where = 'Row ' + line;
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
        deadline: readDate(cell('deadline'), report, where + ', Deadline'),
        dur: dur, ms: readBool(cell('ms'), report, where + ', Milestone'), asg: [], col: false };
      if (dur === 0) row.ms = true;
      var pct = readPct(cell('pct'), M.pct != null && r.shown ? r.shown[M.pct] : null, report, where + ', % complete');
      if (pct != null) row.pct = pct;
      if (M.aStart != null) { var as0 = readDate(cell('aStart'), report, where + ', Actual start'); if (as0) row.aStart = as0; }
      if (M.aFinish != null) { var af0 = readDate(cell('aFinish'), report, where + ', Actual finish'); if (af0) row.aFinish = af0; }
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
    // A phase's % complete is worked out from the tasks under it, never read.
    var ol2 = PS.outline(project.rows);
    project.rows.forEach(function (r, i) { if (ol2.isParent[i]) { delete r.pct; delete r.aStart; delete r.aFinish; } });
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
    /* A sheet with no Deadline column was written before it, when a Finish
       beside a Duration was the task's deadline: read it as that. So is an AI
       link's task list (opts.legacyFinish), on the rows it gives no Deadline. */
    if (M.deadline == null || (opts && opts.legacyFinish)) {
      var before = project.rows.map(function (r) { return r.deadline; }).join('|');
      project = PS.migrateDeadline(project);
      if (M.deadline == null && project.rows.map(function (r) { return r.deadline; }).join('|') !== before)
        report.notes.push('There is no ' + T.heading('activities', 'deadline') + ' column, so a Finish beside a Duration was read as the task\'s deadline, as files made before that column meant.');
    } else project.v = 2;
    // A task given Start, Finish and Duration that do not agree keeps Start and Duration, as the
    // schedule reads it: the Finish goes, and follows them, and the reader is told.
    var olz = PS.outline(project.rows);
    project.rows.forEach(function (r, i) {
      if (olz.isParent[i]) return;
      var a = PS.agreeRow(r);
      if (a) report.warns.push('Row ' + pending[i].line + ': the Finish, ' + PS.fmt(PS.parseDate(a.was)) + ', did not agree with the Start and Duration, which finish on ' +
        PS.fmt(PS.parseDate(a.now)) + ', so it was cleared and now follows them.');
    });
    if (opts && opts.settleProgress) settleProgress(project, olz, pending, report);
    if (!project.name && fileName) project.name = String(fileName).replace(/\.(xlsx|xlsm|xls)$/i, '').replace(/[_-]+/g, ' ').trim();
    return { project: project, report: report };
  }
  /* A workbook's Actual start, Actual finish and % complete made to agree, as the tool keeps them
     (PSched.agreeProgress, reading each row whole): an Actual finish wins, else % complete, and a date
     missing beside them is the scheduled one. Said by row, one line for each kind of change. Only for
     a workbook (opts.settleProgress): an AI link's rows load as they were written. */
  function settleProgress(project, ol, pending, report) {
    var S = null, by = { pct100: [], aStartMoved: [], aFinishFilled: [], aStartFilled: [] };
    project.rows.forEach(function (r, i) {
      if (ol.isParent[i] || (!r.aStart && !r.aFinish && r.pct == null)) return;
      if (!S) {
        try { S = PS.schedule(project, { projectStart: PS.parseDate(project.start) }); } catch (e) { S = false; }
      }
      if (!S || !S.rows[i]) return;
      PS.agreeProgress(r, S.rows[i], null).forEach(function (c) { if (by[c.key] && by[c.key].indexOf(pending[i].line) < 0) by[c.key].push(pending[i].line); });
    });
    function rows(l) { return (l.length > 1 ? 'Rows ' + l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : 'Row ' + l[0]) + ': '; }
    if (by.pct100.length) report.warns.push(rows(by.pct100) + 'an ' + T.heading('activities', 'aFinish') + ' means the task is done, so its % complete was set to 100.');
    if (by.aStartMoved.length) report.warns.push(rows(by.aStartMoved) + 'the ' + T.heading('activities', 'aStart') + ' was after the ' + T.heading('activities', 'aFinish') + ', so it was moved back, the task keeping its days.');
    if (by.aFinishFilled.length) report.notes.push(rows(by.aFinishFilled) + '100% complete with no ' + T.heading('activities', 'aFinish') + ', so the scheduled finish was filled in.');
    if (by.aStartFilled.length) report.notes.push(rows(by.aStartFilled) + 'under way or done with no ' + T.heading('activities', 'aStart') + ', so the scheduled start was filled in.');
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
  // The sheets a workbook holds, found by the names and heading rows template.js gives them.
  function fromWorkbook(X, wb, fileName) {
    var names = wb.SheetNames, actName = T.findSheet(names, 'activities');
    var actAll = readSheetRows(X, wb.Sheets[actName || names[0]]), act = null, res = null, proj = null, headRow = 1;
    var hi = actName ? T.headerIndex(actAll, 'activities') : 0;
    blocks(actAll.slice(hi)).forEach(function (b) {
      var k = kindOf(b);
      if (k === 'act' && !act) { act = b.rows; headRow = hi + b.first + 1; }
      else if (k === 'res' && !res) res = b.rows;
      else if (k === 'proj' && !proj) proj = b.rows;
    });
    var resName = T.findSheet(names, 'resources'), projName = T.findSheet(names, 'project');
    if (resName) { var rr = readSheetRows(X, wb.Sheets[resName]); res = rr.slice(T.headerIndex(rr, 'resources')).filter(function (r) { return !rowBlank(r); }); }
    if (projName) proj = readSheetRows(X, wb.Sheets[projName]).filter(function (r) { return !rowBlank(r); });
    if (!act) throw new Error('No activities were found. The first row of the ' + T.sheet('activities').name + ' sheet should be headings such as ' + suchAs() + '.');
    return fromTables(act, res, proj, fileName, { headRow: headRow, settleProgress: true });
  }
  // A File from the page: an Excel workbook, as bytes.
  function read(file) {
    var name = file && file.name || '';
    if (/\.(xlsx|xlsm|xls)$/i.test(name) || /spreadsheetml|ms-excel/.test(file && file.type || '')) {
      return file.arrayBuffer().then(function (buf) { return readXlsx(buf, name); });
    }
    return Promise.reject(new Error('"' + name + '" is not an Excel workbook. Open a .xlsx file, such as one from Download or Template.'));
  }

  /* ── The template: a small project that shows every column at work ── */
  function template() {
    return {
      v: 2, name: 'My project', start: '2027-03-01',
      rows: [
        { id: 1, lvl: 0, name: 'Plan', start: '', finish: '', dur: null, ms: false, asg: [], col: false },
        { id: 2, lvl: 1, name: 'Agree the scope', start: '2027-03-01', finish: '', dur: 5, ms: false, asg: [{ r: 20, q: 2 }], col: false },
        { id: 3, lvl: 1, name: 'Draw up the budget', start: '', finish: '', dur: 3, ms: false, asg: [{ r: 20, q: 1 }, { r: 21, q: 2000 }], col: false },
        { id: 4, lvl: 1, name: 'Plan approved', start: '', finish: '', dur: 0, ms: true, asg: [], col: false },
        { id: 5, lvl: 0, name: 'Deliver', start: '', finish: '', dur: null, ms: false, asg: [], col: false },
        { id: 6, lvl: 1, name: 'Do the work', start: '', finish: '', dur: 10, ms: false, asg: [{ r: 20, q: 2 }, { r: 21, q: 8000 }], col: false },
        { id: 7, lvl: 1, name: 'Review', start: '', finish: '', dur: 4, ms: false, asg: [{ r: 20, q: 1 }], col: false },
        { id: 8, lvl: 1, name: 'Handover', start: '', finish: '', deadline: '2027-03-25', dur: 0, ms: true, asg: [], col: false }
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

  var api = { writeXlsx: writeXlsx, xlsxBytes: xlsxBytes, xlsxFiles: xlsxFiles, zip: zip, COL: COL,
    readXlsx: readXlsx, fromWorkbook: fromWorkbook, read: read, T: T, fromTables: fromTables, template: template, slug: slug, sheetLib: sheetLib };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.PSFile = api;
})(typeof window !== 'undefined' ? window : globalThis);
