/* Organisation Chart Maker: the workbook.

   An organisation goes out as an Excel workbook and comes back in from one, so the reader
   keeps it on their own computer: nothing is sent anywhere. Three sheets hold it, the same
   three lists as the tool's Table, and a fourth says how to use them:

     People      Name, Title, Role, Team, Team leader (a checkbox), Line manager,
                 Coordinates with (names, separated by semicolons), Photo, Location, Level (the
                 hierarchy level the card is drawn at, empty for automatic); then Role group and
                 Checks, worked out by formulas. A workbook without Level reads as automatic.
     Roles       Role name, Role group, Role colour; then People (how many hold it) and Checks.
     Team        Team name, Team colour; then Team leader(s), Team member(s), Headcount and Checks.
                 A colour is a hex code (#3A71C8), its cell shaded with it when written.
     How to use  the organisation's name, and what each sheet does.

   The workbook keeps itself in order, as the tool does. Role and Team are dropdowns of the
   Roles and Team sheets, and Line manager a dropdown of the names on People, each growing
   as rows are added there. Team leader is Excel's own checkbox (Microsoft 365; older
   versions show TRUE or FALSE). The Team sheet's leaders and members are never typed: they
   are read from People, a person once per team, so ticking Team leader on People moves
   them from Team member(s) to Team leader(s). Every row's Checks say what is missing or
   does not match: a name, role or team left out, a role or team not on its sheet, a line
   manager or a coordinator who is not in People, someone who is their own line manager,
   the same entry twice. A loop of line managers is the one check only the tool makes.

   The formulas are written down to row FORM_ROWS (or further, for a longer list) and look
   up to row LAST, each cell holding its own formula in full, so any spreadsheet works them
   out as rows are typed; each cell also carries the value they give, so a preview that does
   not calculate shows the same. Written here (styles, dropdowns, the checkbox and the
   formulas need no library) and read with SheetJS, fetched when a file is first opened.
   Reading is forgiving: headings in any order and case, and other words for them
   (Department for Team, Reports to for Line manager, Yes or x for a team leader).
   Loaded as window.OCFile, or in Node through module.exports (the audit).               */
(function (global) {
  'use strict';
  var OC = global.OC || (typeof require === 'function' ? require('./oc-core.js') : null);
  var SHEETJS = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  var CREDIT = 'Created with tool.adjiebrotots.com/organisation-chart-maker';
  var LAST = 2000;              // how far the formulas, dropdowns and checks look
  var FORM_ROWS = 500;          // rows given formulas (and checkboxes) ready to fill
  var key = OC.key, tidy = OC.tidy;

  /* ── The sheets: their names, headings and columns, in order ──
     kind: in (typed), calc (worked out, shown), help (worked out, hidden). */
  var SHEETS = {
    people: { name: 'People', aliases: /^(people|person|persons|staff|employees?|members?|org|organi[sz]ation|org chart|directory)$/, columns: [
      { key: 'name', heading: 'Name', width: 24, kind: 'in', match: /^(name|full name|person|employee|employee name|staff|staff name|person name)$/ },
      { key: 'title', heading: 'Title', width: 28, kind: 'in', match: /^(title|job title|position|position title|designation|job)$/ },
      { key: 'role', heading: 'Role', width: 20, kind: 'in', match: /^(role|role name|function|job role)$/ },
      { key: 'team', heading: 'Team', width: 20, kind: 'in', match: /^(team|team name|department|dept|unit|squad|section|division)$/ },
      { key: 'lead', heading: 'Team leader', width: 12, kind: 'in', match: /^(team leader|team lead|leader|lead|is leader|is team leader|team leader\?|leads team)$/ },
      { key: 'mgr', heading: 'Line manager', width: 24, kind: 'in', match: /^(line manager|manager|reports to|supervisor|line manager name|boss|manager name|direct manager)$/ },
      { key: 'coord', heading: 'Coordinates with', width: 30, kind: 'in', match: /^(coordinates with|coordinate with|coordinates|works with|dotted line|dotted line to|dotted-line manager|dotted line manager|matrix manager)$/ },
      { key: 'photo', heading: 'Photo', width: 26, kind: 'in', match: /^(photo|picture|photo url|photo link|image|image url|avatar|headshot)$/ },
      { key: 'loc', heading: 'Location', width: 16, kind: 'in', match: /^(location|office|site|city|base|work location|country)$/ },
      { key: 'level', heading: 'Level', width: 8, kind: 'in', match: /^(level|chart level|hierarchy level|org level|tier|layer)$/ },
      { key: 'group', heading: 'Role group (calculated)', width: 18, kind: 'calc' },
      { key: 'checks', heading: 'Checks (calculated)', width: 46, kind: 'calc' },
      { key: 'firstTeam', heading: 'First entry in the team (calculated)', width: 10, kind: 'help' },
      { key: 'leads', heading: 'Leads the team (calculated)', width: 10, kind: 'help' },
      { key: 'firstRole', heading: 'First entry in the role (calculated)', width: 10, kind: 'help' },
      { key: 'first', heading: 'First entry (calculated)', width: 10, kind: 'help' },
      { key: 'nameRole', heading: 'Name and role (calculated)', width: 30, kind: 'help' },
      { key: 'pick', heading: 'Line manager choice (calculated)', width: 30, kind: 'help' }
    ] },
    roles: { name: 'Roles', aliases: /^(roles?|role list|positions)$/, columns: [
      { key: 'name', heading: 'Role name', width: 26, kind: 'in', match: /^(role name|role|name|roles)$/ },
      { key: 'group', heading: 'Role group', width: 22, kind: 'in', match: /^(role group|group|category|function|discipline|family|job family)$/ },
      { key: 'colour', heading: 'Role colour', width: 14, kind: 'in', match: /^(role colou?r|colou?r|colou?r code|hex|hex code|role hex)$/ },
      { key: 'count', heading: 'People (calculated)', width: 12, kind: 'calc' },
      { key: 'checks', heading: 'Checks (calculated)', width: 30, kind: 'calc' }
    ] },
    teams: { name: 'Team', aliases: /^(teams?|team list|departments?|units?)$/, columns: [
      { key: 'name', heading: 'Team name', width: 24, kind: 'in', match: /^(team name|team|name|teams|department)$/ },
      { key: 'colour', heading: 'Team colour', width: 14, kind: 'in', match: /^(team colou?r|colou?r|colou?r code|hex|hex code|team hex)$/ },
      { key: 'leaders', heading: 'Team leader(s) (calculated)', width: 34, kind: 'calc', match: /^(team leader\(s\)|team leaders?|leaders?|team lead\(s\)|team leads?)$/ },
      { key: 'members', heading: 'Team member(s) (calculated)', width: 60, kind: 'calc' },
      { key: 'count', heading: 'Headcount (calculated)', width: 12, kind: 'calc' },
      { key: 'checks', heading: 'Checks (calculated)', width: 26, kind: 'calc' }
    ] }
  };
  function colName(j) { var s = ''; j++; while (j > 0) { var m = (j - 1) % 26; s = String.fromCharCode(65 + m) + s; j = Math.floor((j - 1) / 26); } return s; }
  function letters(which) { var o = {}; SHEETS[which].columns.forEach(function (c, j) { o[c.key] = colName(j); }); return o; }
  var PC = letters('people'), RC = letters('roles'), TC = letters('teams');
  function norm(s) { return String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toLowerCase(); }

  /* ── XML ── */
  var XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  var NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  var NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  function xmlEsc(v) {
    return String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  var NAVY = '1F3A5F', CALC_HEAD = 'D9DEE7', HELP_HEAD = 'EEF0F4', CALC = 'F3F5F8';
  // Excel's cell checkbox (Microsoft 365): a style that points at the feature property bag below.
  var CHECKBOX_EXT = '<extLst><ext uri="{C7286773-470A-42A8-94C5-96B5CB345126}" xmlns:xfpb="http://schemas.microsoft.com/office/spreadsheetml/2022/featurepropertybag"><xfpb:xfComplement i="0"/></ext></extLst>';
  var BAG = XML_HEAD + '<FeaturePropertyBags xmlns="http://schemas.microsoft.com/office/spreadsheetml/2022/featurepropertybag"><bag type="Checkbox"/>' +
    '<bag type="XFControls"><bagId k="CellControl">0</bagId></bag><bag type="XFComplement"><bagId k="XFControls">1</bagId></bag>' +
    '<bag type="XFComplements" extRef="XFComplementsMapperExtRef"><a k="MappedFeaturePropertyBags"><bagId>2</bagId></a></bag></FeaturePropertyBags>';
  function Styles() {
    var fonts = ['<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>'];
    var fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    var borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
    var xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], keys = { '{}': 0 };
    function at(list, x) { var i = list.indexOf(x); if (i < 0) { list.push(x); i = list.length - 1; } return i; }
    function get(o) {
      var k = JSON.stringify(o);
      if (keys[k] != null) return keys[k];
      var font = at(fonts, '<font>' + (o.b ? '<b/>' : '') + (o.i ? '<i/>' : '') + '<sz val="' + (o.sz || 11) + '"/>' +
        (o.color ? '<color rgb="FF' + o.color + '"/>' : '') + '<name val="Calibri"/><family val="2"/></font>');
      var fill = o.fill ? at(fills, '<fill><patternFill patternType="solid"><fgColor rgb="FF' + o.fill + '"/><bgColor indexed="64"/></patternFill></fill>') : 0;
      var nf = o.fmt === 'text' ? 49 : 0;
      var al = (o.h || o.v || o.wrap) ? '<alignment' + (o.h ? ' horizontal="' + o.h + '"' : '') + (o.v ? ' vertical="' + o.v + '"' : '') + (o.wrap ? ' wrapText="1"' : '') + '/>' : '';
      var inner = al + (o.cb ? CHECKBOX_EXT : '');
      xfs.push('<xf numFmtId="' + nf + '" fontId="' + font + '" fillId="' + fill + '" borderId="0" xfId="0"' +
        (nf ? ' applyNumberFormat="1"' : '') + (font ? ' applyFont="1"' : '') + (fill ? ' applyFill="1"' : '') +
        (al ? ' applyAlignment="1"' : '') + (inner ? '>' + inner + '</xf>' : '/>'));
      return (keys[k] = xfs.length - 1);
    }
    function xml(dxfs) {
      return XML_HEAD + '<styleSheet xmlns="' + NS_MAIN + '">' +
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
  // Conditional formats: 0 a row with something to look at (yellow), 1 a team leader's name (bold).
  var DXF = [
    '<dxf><font><color rgb="FF7A4A00"/></font><fill><patternFill><bgColor rgb="FFFFF0C2"/></patternFill></fill></dxf>',
    '<dxf><font><b/></font></dxf>'
  ];
  /* A cell: { v } a value; { f, v } a formula and the value it gives; arr an array formula;
     shared: { si, ref } the first cell of a shared formula, { si } the rest of it. */
  function cellXml(ref, c) {
    if (!c) return '';
    var s = c.s ? ' s="' + c.s + '"' : '', v = c.v;
    if (c.f != null || (c.shared && c.shared.ref == null)) {
      var t = '', val = '', fo;
      if (c.arr) fo = '<f t="array" ref="' + ref + '">' + xmlEsc(c.f) + '</f>';
      else if (c.shared && c.shared.ref) fo = '<f t="shared" ref="' + c.shared.ref + '" si="' + c.shared.si + '">' + xmlEsc(c.f) + '</f>';
      else if (c.shared) fo = '<f t="shared" si="' + c.shared.si + '"/>';
      else fo = '<f>' + xmlEsc(c.f) + '</f>';
      if (typeof v === 'boolean') { t = ' t="b"'; val = '<v>' + (v ? 1 : 0) + '</v>'; }
      else if (typeof v === 'number' && isFinite(v)) val = '<v>' + v + '</v>';
      else if (v != null) { t = ' t="str"'; val = '<v>' + xmlEsc(v) + '</v>'; }
      return '<c r="' + ref + '"' + s + t + '>' + fo + val + '</c>';
    }
    if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '"' + s + '><v>' + v + '</v></c>';
    if (typeof v === 'boolean') return '<c r="' + ref + '"' + s + ' t="b"><v>' + (v ? 1 : 0) + '</v></c>';
    if (v == null || v === '') return c.s ? '<c r="' + ref + '"' + s + '/>' : '';
    return '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>';
  }
  /* o: { rows: [{ cells, ht }], cols: [{ w, s, hidden }], freeze, cf: [], dv: [], selected, tab } */
  function sheetXml(o) {
    var nCols = Math.max(1, o.cols.length), x = XML_HEAD + '<worksheet xmlns="' + NS_MAIN + '" xmlns:r="' + NS_R + '">';
    x += '<sheetPr>' + (o.tab ? '<tabColor rgb="FF' + o.tab + '"/>' : '') + '<pageSetUpPr fitToPage="1"/></sheetPr>';
    x += '<dimension ref="A1:' + colName(nCols - 1) + Math.max(1, o.rows.length) + '"/>';
    x += '<sheetViews><sheetView workbookViewId="0"' + (o.selected ? ' tabSelected="1"' : '') + '>';
    if (o.freeze) x += '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/>';
    x += '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>';
    x += '<cols>' + o.cols.map(function (c, j) {
      return '<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="' + c.w + '" customWidth="1"' + (c.s ? ' style="' + c.s + '"' : '') + (c.hidden ? ' hidden="1"' : '') + '/>';
    }).join('') + '</cols>';
    x += '<sheetData>' + o.rows.map(function (r, i) {
      return '<row r="' + (i + 1) + '"' + (r.ht ? ' ht="' + r.ht + '" customHeight="1"' : '') + '>' +
        r.cells.map(function (c, j) { return cellXml(colName(j) + (i + 1), c); }).join('') + '</row>';
    }).join('') + '</sheetData>';
    (o.cf || []).forEach(function (c) { x += c; });
    if (o.dv && o.dv.length) x += '<dataValidations count="' + o.dv.length + '">' + o.dv.join('') + '</dataValidations>';
    x += '<pageMargins left="0.5" right="0.5" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>';
    x += '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>';
    x += '<headerFooter><oddFooter>' + xmlEsc('&L' + CREDIT) + '</oddFooter></headerFooter>';
    // Excel's green triangles, off: the checks read cells that may be blank on purpose.
    x += '<ignoredErrors><ignoredError sqref="A1:' + colName(nCols - 1) + LAST + '" formula="1" formulaRange="1" unlockedFormula="1" emptyCellReference="1" numberStoredAsText="1"/></ignoredErrors>';
    return x + '</worksheet>';
  }
  function listCheck(range, list, title, msg, warn) {
    return '<dataValidation type="list" allowBlank="1" showErrorMessage="1"' + (warn ? ' errorStyle="warning"' : '') +
      ' errorTitle="' + xmlEsc(title) + '" error="' + xmlEsc(msg) + '" sqref="' + range + '"><formula1>' + list + '</formula1></dataValidation>';
  }
  function cfRule(range, dxf, prio, formula) {
    return '<conditionalFormatting sqref="' + range + '"><cfRule type="expression" dxfId="' + dxf + '" priority="' + prio + '"><formula>' + xmlEsc(formula) + '</formula></cfRule></conditionalFormatting>';
  }

  /* ── The formulas, written for row 2 (shared down the column) ── */
  function rng(sheet, col) { return (sheet ? sheet + '!' : '') + '$' + col + '$2:$' + col + '$' + LAST; }
  var R_NAME = rng('Roles', RC.name), R_GROUP = rng('Roles', RC.group), T_NAME = rng('Team', TC.name);
  var P = {}; ['name', 'role', 'team', 'lead', 'firstTeam', 'leads', 'firstRole', 'first'].forEach(function (k) { P[k] = rng('People', PC[k]); });
  var own = {}; ['name', 'role', 'team', 'lead', 'first', 'nameRole'].forEach(function (k) { own[k] = rng('', PC[k]); });
  /* Each row's formulas, written out whole in every cell (never shared down the column), so
     any spreadsheet that opens the file works them out, before the tool ever reads it. */
  function peopleFormulas(r) {
    var A = PC.name + r, C = PC.role + r, D = PC.team + r, F = PC.mgr + r, G = PC.coord + r;
    var inputs = PC.name + r + ':' + PC.team + r + ',' + PC.mgr + r + ':' + PC.loc + r;
    var fl = 'TRIM(LOWER(' + F + '))';
    var gT = 'TRIM(' + G + ')';
    var listed = 'LEN(' + gT + ')-LEN(SUBSTITUTE(' + gT + ',";",""))+1-(RIGHT(' + gT + ',1)=";")';
    var found = 'SUMPRODUCT((' + own.first + '=TRUE)*ISNUMBER(SEARCH(";"&' + own.name + '&";",";"&SUBSTITUTE(SUBSTITUTE(' + gT + ',"; ",";")," ;",";")&";")))';
    var checks = 'IF(COUNTA(' + inputs + ')=0,"",MID(' +
      'IF(' + A + '="","; Name is missing","")&' +
      'IF(' + C + '="","; Role is missing",IF(COUNTIF(' + R_NAME + ',' + C + '&"")=0,"; Role """&' + C + '&""" is not on the Roles sheet",""))&' +
      'IF(' + D + '="","; Team is missing",IF(COUNTIF(' + T_NAME + ',' + D + '&"")=0,"; Team """&' + D + '&""" is not on the Team sheet",""))&' +
      'IF(' + F + '="","",IF(OR(' + fl + '=TRIM(LOWER(' + A + ')),AND(' + C + '<>"",' + fl + '=TRIM(LOWER(' + A + '&", "&' + C + ')))),"; Is their own line manager",' +
        'IF(COUNTIF(' + own.name + ',' + F + '&"")+COUNTIF(' + own.nameRole + ',' + F + '&"")=0,"; Line manager """&' + F + '&""" is not in People","")))&' +
      'IF(' + gT + '="","",IF(' + found + '<' + listed + ',"; Coordinates with someone not in People",""))&' +
      'IF(' + A + '="","",IF(COUNTIFS(' + own.name + ',' + A + '&"",' + rng('', PC.role) + ',' + C + '&"",' + own.team + ',' + D + '&"")>1,"; Same name, role and team as another row",""))' +
      ',3,500))';
    return {
      group: 'IF(' + C + '="","",IFERROR(INDEX(' + R_GROUP + ',MATCH(' + C + ',' + R_NAME + ',0))&"",""))',
      checks: checks,
      firstTeam: 'IF(' + A + '="","",COUNTIFS($' + PC.name + '$2:' + A + ',' + A + '&"",$' + PC.team + '$2:' + D + ',' + D + '&"")=1)',
      leads: 'IF(' + A + '="","",COUNTIFS(' + own.name + ',' + A + '&"",' + own.team + ',' + D + '&"",' + own.lead + ',TRUE)>0)',
      firstRole: 'IF(' + A + '="","",COUNTIFS($' + PC.name + '$2:' + A + ',' + A + '&"",$' + PC.role + '$2:' + C + ',' + C + '&"")=1)',
      first: 'IF(' + A + '="","",COUNTIF($' + PC.name + '$2:' + A + ',' + A + '&"")=1)',
      // "Name, Role", which a Line manager may name; and how the Line manager dropdown lists this row:
      // by name and role when the same person has a row in another role, else by name alone.
      nameRole: 'IF(OR(' + A + '="",' + C + '=""),"",' + A + '&", "&' + C + ')',
      pick: 'IF(' + A + '="","",IF(' + C + '="",' + A + ',IF(COUNTIFS(' + own.name + ',' + A + '&"",' + rng('', PC.role) + ',"<>"&' + C + ')>0,' + A + '&", "&' + C + ',' + A + ')))'
    };
  }
  // A colour cell's check, as the tool words it: blank, or a hex code of 3 or 6 digits after an optional #.
  function colourCheck(ref) {
    var t = 'TRIM(' + ref + ')', h = 'IF(LEFT(' + t + ',1)="#",MID(' + t + ',2,20),' + t + ')';
    return 'IF(' + t + '="","",IF(AND(OR(LEN(' + h + ')=3,LEN(' + h + ')=6),IFERROR(HEX2DEC(' + h + ')>=0,FALSE)),"","; Colour """&' + t + '&""" is not a hex code such as #3A71C8"))';
  }
  function colourMsg(v) { v = String(v == null ? '' : v).trim(); return v && !OC.hex(v) ? 'Colour "' + v + '" is not a hex code such as #3A71C8' : ''; }
  // The colour cell: shaded with its colour, its text in white or ink to read on it.
  function colourCell(st, v) {
    var hx = OC.hex(v);
    if (!hx) return { v: v };
    var n = parseInt(hx.slice(1), 16), L = [n >> 16, (n >> 8) & 255, n & 255].map(function (c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    var lum = 0.2126 * L[0] + 0.7152 * L[1] + 0.0722 * L[2];
    return { v: v, s: st.get({ fill: hx.slice(1), color: 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.066 ? 'FFFFFF' : '14203A' }) };
  }
  function teamList(row, leaders) {
    var A = TC.name + row;
    return 'IF(' + A + '="","",_xlfn.TEXTJOIN("; ",TRUE,IF((' + P.team + '=' + A + ')*(' + P.firstTeam + '=TRUE)*(' + P.leads + '=' + (leaders ? 'TRUE' : 'FALSE') + '),' + P.name + ',"")))';
  }

  /* ── What the formulas give, worked out here for each cell's stored value ── */
  function excelValues(m) {
    var rows = m.people, n = rows.length;
    var roleSet = {}, teamSet = {}, groupOf = {};
    m.roles.forEach(function (r) { var k = key(r.name); if (k && groupOf[k] == null) { groupOf[k] = tidy(r.group); } if (k) roleSet[k] = (roleSet[k] || 0) + 1; });
    m.teams.forEach(function (t) { var k = key(t.name); if (k) teamSet[k] = (teamSet[k] || 0) + 1; });
    var names = {}, nameRoles = {}, out = [];
    rows.forEach(function (p) { var k = key(p.name); if (k) names[k] = (names[k] || 0) + 1; if (tidy(p.name) && tidy(p.role)) nameRoles[key(p.name + ', ' + p.role)] = 1; });
    var seenT = {}, seenR = {}, seenN = {}, count3 = {};
    rows.forEach(function (p) { var k = key(p.name); if (k) { var t = k + '\u0001' + key(p.role) + '\u0001' + key(p.team); count3[t] = (count3[t] || 0) + 1; } });
    rows.forEach(function (p, i) {
      var k = key(p.name), v = {};
      v.group = key(p.role) ? (groupOf[key(p.role)] != null ? groupOf[key(p.role)] : '') : '';
      v.nameRole = String(p.name || '') !== '' && String(p.role || '') !== '' ? p.name + ', ' + p.role : '';
      v.pick = String(p.name || '') === '' ? '' : String(p.role || '') !== '' && rows.some(function (x, j) { return j !== i && key(x.name) === k && key(x.role) !== key(p.role); }) ? p.name + ', ' + p.role : p.name;
      if (!k) { v.firstTeam = v.leads = v.firstRole = v.first = ''; }
      else {
        var t = k + '\u0001' + key(p.team), r = k + '\u0001' + key(p.role);
        v.firstTeam = !seenT[t]; seenT[t] = 1;
        v.firstRole = !seenR[r]; seenR[r] = 1;
        v.first = !seenN[k]; seenN[k] = 1;
        v.leads = rows.some(function (x) { return key(x.name) === k && key(x.team) === key(p.team) && x.lead; });
      }
      var filled = ['name', 'title', 'role', 'team', 'mgr', 'coord', 'photo', 'loc'].some(function (f) { return String(p[f] || '') !== ''; });
      var c = [];
      if (filled) {
        if (!tidy(p.name)) c.push('Name is missing');
        if (!tidy(p.role)) c.push('Role is missing'); else if (!roleSet[key(p.role)]) c.push('Role "' + p.role + '" is not on the Roles sheet');
        if (!tidy(p.team)) c.push('Team is missing'); else if (!teamSet[key(p.team)]) c.push('Team "' + p.team + '" is not on the Team sheet');
        if (tidy(p.mgr)) {
          if (key(p.mgr) === key(p.name) || (tidy(p.role) && key(p.mgr) === key(p.name + ', ' + p.role))) c.push('Is their own line manager');
          else if (!names[key(p.mgr)] && !nameRoles[key(p.mgr)]) c.push('Line manager "' + p.mgr + '" is not in People');
        }
        var list = OC.splitNames(p.coord);
        if (list.some(function (x) { return !names[key(x)]; })) c.push('Coordinates with someone not in People');
        if (k && count3[k + '\u0001' + key(p.role) + '\u0001' + key(p.team)] > 1) c.push('Same name, role and team as another row');
      }
      v.checks = c.join('; ');
      out.push(v);
    });
    return out;
  }

  /* ── The sheets ── */
  function heads(st, which) {
    return SHEETS[which].columns.map(function (c) {
      return { v: c.heading, s: st.get(c.kind === 'in' ? { b: true, color: 'FFFFFF', fill: NAVY, wrap: true, v: 'center' } : { b: true, fill: c.kind === 'calc' ? CALC_HEAD : HELP_HEAD, wrap: true, v: 'center' }) };
    });
  }
  function formRows(n) { return Math.max(FORM_ROWS, n + 100); }
  function peopleSheet(m, A, st) {
    var cols = SHEETS.people.columns, V = excelValues(m), n = m.people.length, last = formRows(n) + 1;
    var calc = st.get({ fill: CALC }), calcWrap = st.get({ fill: CALC, wrap: true, v: 'top' }), cb = st.get({ cb: true, h: 'center' });
    var txt = st.get({ fmt: 'text' }), lvl = st.get({ h: 'center' });
    var rows = [{ ht: 32, cells: heads(st, 'people') }];
    for (var r = 2; r <= last; r++) {
      var p = m.people[r - 2], v = V[r - 2] || {}, cells = [], F = peopleFormulas(r);
      cols.forEach(function (c) {
        if (c.kind === 'in') {
          if (c.key === 'lead') cells.push({ v: !!(p && p.lead), s: cb });
          else if (c.key === 'level') cells.push(p && p.level ? { v: +p.level, s: lvl } : null);
          // A cell holds at most 32,767 characters: a picture longer than that stays in the tool only.
          else cells.push(p ? { v: c.key === 'photo' && String(p.photo || '').length > 32000 ? '' : String(p[c.key] || ''), s: 0 } : null);
          return;
        }
        cells.push({ f: F[c.key], v: p ? v[c.key] : '', s: c.key === 'checks' ? calcWrap : calc });
      });
      rows.push({ cells: cells });
    }
    void txt;
    var dv = [
      listCheck(PC.role + '2:' + PC.role + LAST, 'RoleList', 'Role', 'Pick a role from the list. A new role goes on the Roles sheet first.'),
      listCheck(PC.team + '2:' + PC.team + LAST, 'TeamList', 'Team', 'Pick a team from the list. A new team goes on the Team sheet first.'),
      listCheck(PC.mgr + '2:' + PC.mgr + LAST, 'NameList', 'Line manager', 'The line manager is someone on this sheet. Add them as a row too, or keep this and fix it later.', true),
      '<dataValidation type="whole" operator="between" allowBlank="1" showErrorMessage="1" errorTitle="Level" error="A level is a whole number from 1 (the top of the chart) to ' + OC.MAX_LEVEL + '. Leave it empty to draw the card one below its line manager." sqref="' + PC.level + '2:' + PC.level + LAST + '"><formula1>1</formula1><formula2>' + OC.MAX_LEVEL + '</formula2></dataValidation>'
    ];
    var cf = [
      cfRule(PC.checks + '2:' + PC.checks + LAST, 0, 1, 'LEN($' + PC.checks + '2)>0'),
      cfRule(PC.name + '2:' + PC.name + LAST, 1, 2, '$' + PC.lead + '2=TRUE')
    ];
    var colsX = cols.map(function (c) { return { w: c.width, hidden: c.kind === 'help', s: c.key === 'lead' ? cb : 0 }; });
    return sheetXml({ rows: rows, cols: colsX, freeze: true, dv: dv, cf: cf, selected: true, tab: NAVY });
  }
  function rolesSheet(m, A, st) {
    var n = m.roles.length, last = Math.max(100, n + 50) + 1, calc = st.get({ fill: CALC });
    var dup = {}; m.roles.forEach(function (r) { var k = key(r.name); if (k) dup[k] = (dup[k] || 0) + 1; });
    var count = {}; A.roles.forEach(function (r) { count[r.k] = r.count; });
    var rows = [{ ht: 32, cells: heads(st, 'roles') }];
    for (var r = 2; r <= last; r++) {
      var x = m.roles[r - 2], k = x ? key(x.name) : '', msg = [];
      if (k && dup[k] > 1) msg.push('Role listed twice');
      if (k && colourMsg(x.colour)) msg.push(colourMsg(x.colour));
      rows.push({ cells: [
        x ? { v: x.name } : null, x ? { v: x.group } : null, x ? colourCell(st, x.colour) : null,
        { f: 'IF(' + RC.name + r + '="","",COUNTIFS(' + P.role + ',' + RC.name + r + '&"",' + P.firstRole + ',TRUE))', v: k ? count[k] || 0 : '', s: calc },
        { f: 'IF(' + RC.name + r + '="","",MID(IF(COUNTIF(' + rng('', RC.name) + ',' + RC.name + r + '&"")>1,"; Role listed twice","")&' + colourCheck(RC.colour + r) + ',3,300))', v: msg.join('; '), s: calc }
      ] });
    }
    var cf = [cfRule(RC.checks + '2:' + RC.checks + LAST, 0, 1, 'LEN($' + RC.checks + '2)>0')];
    return sheetXml({ rows: rows, cols: SHEETS.roles.columns.map(function (c) { return { w: c.width }; }), freeze: true, cf: cf, tab: '1F7F63' });
  }
  function teamsSheet(m, A, st) {
    var n = m.teams.length, last = Math.max(100, n + 50) + 1, calc = st.get({ fill: CALC }), wrap = st.get({ fill: CALC, wrap: true, v: 'top' });
    var dup = {}; m.teams.forEach(function (t) { var k = key(t.name); if (k) dup[k] = (dup[k] || 0) + 1; });
    var by = {}; A.teams.forEach(function (t) { by[t.k] = t; });
    var rows = [{ ht: 32, cells: heads(st, 'teams') }];
    for (var r = 2; r <= last; r++) {
      var x = m.teams[r - 2], k = x ? key(x.name) : '', t = by[k], msg = [];
      if (k && dup[k] > 1) msg.push('Team listed twice');
      if (k && colourMsg(x.colour)) msg.push(colourMsg(x.colour));
      rows.push({ cells: [
        x ? { v: x.name } : null, x ? colourCell(st, x.colour) : null,
        { f: teamList(r, true), arr: true, v: t ? t.leaders.join('; ') : '', s: wrap },
        { f: teamList(r, false), arr: true, v: t ? t.members.join('; ') : '', s: wrap },
        { f: 'IF(' + TC.name + r + '="","",COUNTIFS(' + P.team + ',' + TC.name + r + '&"",' + P.firstTeam + ',TRUE))', v: k ? (t ? t.count : 0) : '', s: calc },
        { f: 'IF(' + TC.name + r + '="","",MID(IF(COUNTIF(' + rng('', TC.name) + ',' + TC.name + r + '&"")>1,"; Team listed twice","")&' + colourCheck(TC.colour + r) + ',3,300))', v: msg.join('; '), s: calc }
      ] });
    }
    var cf = [cfRule(TC.checks + '2:' + TC.checks + LAST, 0, 1, 'LEN($' + TC.checks + '2)>0')];
    return sheetXml({ rows: rows, cols: SHEETS.teams.columns.map(function (c) { return { w: c.width }; }), freeze: true, cf: cf, tab: 'B45309' });
  }
  var NOTES = [
    ['How to use this workbook', ''],
    ['Each sheet', ''],
    ['People', 'A row per entry. Name, Role and Team are needed. Pick Role and Team from the dropdowns, tick Team leader for whoever leads that team, and pick their Line manager from the names on this sheet. Coordinates with takes names separated by semicolons (Ana Lee; Sam Ng). Photo takes a web address of a picture. Level is the row of the hierarchy the card is drawn at, 1 at the top; leave it empty and the card sits one below its line manager.'],
    ['Two teams or two roles', 'A person in two teams, or holding two roles, has a row for each. Their reports are drawn under the row in the same team, otherwise under their first row.'],
    ['Line manager in two roles', 'Someone with rows in two roles is listed in the Line manager dropdown once for each, by name and role (Dinesh Boodhraj, Design Manager). Pick the one the person reports to, and their card is drawn under that row. A name alone still works.'],
    ['Roles', 'The roles people hold, each in a role group (Engineering, Leadership). Add a role here before picking it on People.'],
    ['Team', 'The teams. Team leader(s), Team member(s) and Headcount are filled in from People: tick or untick Team leader there. A team does not need a leader.'],
    ['Colours', 'Role colour and Team colour take a hex code such as #3A71C8, and the charts draw that role or team in it. Leave one blank and the chart gives it the next colour of its palette. A cell is shaded with its colour when the workbook is written, not as you type.'],
    ['Checks', 'The grey Checks columns say what is missing or does not match on that row, shaded yellow until it is fixed.'],
    ['Good to know', ''],
    ['Keep rows together', 'The dropdowns list the rows from the top down to the first empty one, so leave no empty rows between names, roles or teams.'],
    ['Team leader', 'A checkbox in Microsoft 365. Older versions of Excel and other spreadsheets show TRUE or FALSE: type TRUE for a team leader.'],
    ['Calculated columns', 'Every grey cell holds its own formula, so the workbook works out role groups, leaders, members, headcounts and checks as you type, in Excel or another spreadsheet, before the tool reads it. The formulas run to row ' + (FORM_ROWS + 1) + ' on People: copy the last row\'s grey cells down for more.'],
    ['Open it again', 'Upload this file in the Organisation Chart Maker to draw the hierarchy and the matrix. Line managers who go round in a circle are found there.']
  ];
  function notesSheet(m, st) {
    var lab = st.get({ b: true, v: 'top', wrap: true }), body = st.get({ wrap: true, v: 'top' }), sec = st.get({ b: true, color: 'FFFFFF', fill: NAVY });
    var title = st.get({ b: true, sz: 14 }), org = st.get({ b: true, color: 'FFFFFF', fill: NAVY }), cr = st.get({ i: true, color: '6B7280' });
    var rows = [{ cells: [{ v: 'Organisation', s: org }, { v: m.name || '' }] }, { cells: [] }];
    NOTES.forEach(function (r, i) {
      if (i === 0) rows.push({ cells: [{ v: r[0], s: title }] });
      else if (!r[1]) rows.push({ cells: [{ v: r[0], s: sec }, { v: '', s: sec }] });
      else rows.push({ cells: [{ v: r[0], s: lab }, { v: r[1], s: body }] });
    });
    rows.push({ cells: [] }, { cells: [{ v: CREDIT, s: cr }] });
    return sheetXml({ rows: rows, cols: [{ w: 22 }, { w: 100 }] });
  }

  /* ── The package ── */
  var NAMES = ['People', 'Roles', 'Team', 'How to use'];
  function xlsxFiles(m) {
    m = OC.clean(m);
    var A = OC.analyse(m), st = Styles();
    var sheets = [peopleSheet(m, A, st), rolesSheet(m, A, st), teamsSheet(m, A, st), notesSheet(m, st)];
    var CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    var names = '<definedName name="NameList">' + xmlEsc('OFFSET(People!$' + PC.pick + '$2,0,0,MAX(1,COUNTA(' + P.name + ')),1)') + '</definedName>' +
      '<definedName name="RoleList">' + xmlEsc('OFFSET(Roles!$' + RC.name + '$2,0,0,MAX(1,COUNTA(' + R_NAME + ')),1)') + '</definedName>' +
      '<definedName name="TeamList">' + xmlEsc('OFFSET(Team!$' + TC.name + '$2,0,0,MAX(1,COUNTA(' + T_NAME + ')),1)') + '</definedName>' +
      '<definedName name="_xlnm.Print_Titles" localSheetId="0">People!$1:$1</definedName>';
    var styles = st.xml(DXF);
    var n = sheets.length;
    return [
      { name: '[Content_Types].xml', text: XML_HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="' + CT + 'sheet.main+xml"/>' +
        sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + CT + 'worksheet+xml"/>'; }).join('') +
        '<Override PartName="/xl/styles.xml" ContentType="' + CT + 'styles+xml"/>' +
        '<Override PartName="/xl/featurePropertyBag/featurePropertyBag.xml" ContentType="application/vnd.ms-excel.featurepropertybag+xml"/>' +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
        '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>' },
      { name: '_rels/.rels', text: XML_HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="' + NS_R + '/officeDocument" Target="xl/workbook.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
        '<Relationship Id="rId3" Type="' + NS_R + '/extended-properties" Target="docProps/app.xml"/></Relationships>' },
      { name: 'docProps/core.xml', text: XML_HEAD + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
        'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
        '<dc:title>' + xmlEsc(m.name || 'Organisation chart') + '</dc:title><dc:creator>tool.adjiebrotots.com</dc:creator>' +
        '<dc:description>' + xmlEsc(CREDIT) + '</dc:description></cp:coreProperties>' },
      { name: 'docProps/app.xml', text: XML_HEAD + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>tool.adjiebrotots.com</Application></Properties>' },
      { name: 'xl/workbook.xml', text: XML_HEAD + '<workbook xmlns="' + NS_MAIN + '" xmlns:r="' + NS_R + '"><workbookPr/>' +
        '<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="16000" activeTab="0"/></bookViews><sheets>' +
        NAMES.map(function (nm, i) { return '<sheet name="' + xmlEsc(nm) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets>' +
        '<definedNames>' + names + '</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', text: XML_HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + NS_R + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
        '<Relationship Id="rId' + (n + 1) + '" Type="' + NS_R + '/styles" Target="styles.xml"/>' +
        '<Relationship Id="rId' + (n + 2) + '" Type="http://schemas.microsoft.com/office/2022/11/relationships/FeaturePropertyBag" Target="featurePropertyBag/featurePropertyBag.xml"/></Relationships>' }
    ].concat(sheets.map(function (s, i) { return { name: 'xl/worksheets/sheet' + (i + 1) + '.xml', text: s }; }))
      .concat([{ name: 'xl/styles.xml', text: styles }, { name: 'xl/featurePropertyBag/featurePropertyBag.xml', text: BAG }]);
  }

  /* A zip of the parts: deflated where the browser can (CompressionStream), else stored as they
     are. Either is valid for Excel; deflated, a workbook whose every grey cell spells out its
     own formula is a small download. */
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
      var z = f.deflated && f.deflated.length < d.length ? f.deflated : null, body = z || d, how = z ? 8 : 0;
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, how, true);
      h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, body.length, true);
      h.setUint32(22, d.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, body);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, how, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true);
      c.setUint32(20, body.length, true); c.setUint32(24, d.length, true); c.setUint16(28, name.length, true);
      c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + body.length;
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
  function xlsxBytes(m) { return zip(xlsxFiles(m)); }
  // Each part deflated (raw DEFLATE, as a zip holds it); without CompressionStream, the parts are stored.
  function deflate(bytes) {
    return new Response(new Blob([bytes]).stream().pipeThrough(new global.CompressionStream('deflate-raw'))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function xlsxBytesSmall(m) {
    var files = xlsxFiles(m), enc = new TextEncoder();
    if (typeof global.CompressionStream !== 'function') return Promise.resolve(zip(files));
    return Promise.all(files.map(function (f) {
      f.data = f.data || enc.encode(f.text);
      return deflate(f.data).then(function (z) { f.deflated = z; }, function () {});
    })).then(function () { return zip(files); });
  }
  var XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  function writeXlsx(m) {
    try { return xlsxBytesSmall(m).then(function (b) { return new Blob([b], { type: XLSX_TYPE }); }); }
    catch (e) { return Promise.reject(e); }
  }

  /* ── Reading, through SheetJS, fetched the first time it is needed ── */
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
  function blankCell(v) { return v == null || (typeof v === 'string' && !v.trim()); }
  // A heading row's columns: { key: index }, and the headings it did not know.
  function mapHead(row, which) {
    var map = {}, unknown = [];
    (row || []).forEach(function (h, j) {
      var t = norm(h);
      if (!t) return;
      var c = SHEETS[which].columns.filter(function (c) { return c.match && c.match.test(t.replace(/\s*\(calculated\)$/, '')) && (c.kind === 'in' || which === 'teams'); })[0];
      if (/\(calculated\)/.test(t) && !(c && c.key === 'leaders')) return;
      if (c && map[c.key] == null) map[c.key] = j;
      else if (!c) unknown.push(String(h).trim());
    });
    return { map: map, unknown: unknown };
  }
  function cellText(v) {
    if (v == null) return '';
    if (typeof v === 'number') return String(Math.round(v * 1e9) / 1e9);
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    return String(v).replace(/\r\n?/g, '\n').trim();
  }
  function readLead(v, report, where) {
    if (blankCell(v)) return false;
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0;
    var s = String(v).trim().toLowerCase();
    if (OC.truthy(s)) return true;
    if (/^(no|n|false|0|-|off|☐)$/.test(s)) return false;
    report.warns.push(where + ': "' + String(v).trim() + '" is not ticked or unticked, so it was read as not a team leader.');
    return false;
  }
  // The heading row: the first row in the first ten with a heading the sheet knows.
  function headAt(rows, which, need) {
    for (var i = 0; i < Math.min(rows.length, 10); i++) { var h = mapHead(rows[i], which); if (h.map[need] != null) return i; }
    return -1;
  }
  /* Tables to an organisation. tables: { people, roles, teams } as arrays of rows, headings
     included (a sheet that is not there is null); opts: { name }. Returns { m, report }, or
     throws an Error whose message says why nothing could be read. */
  function fromTables(tables, opts) {
    opts = opts || {};
    var report = { errors: [], warns: [], notes: [] }, m = OC.blank();
    m.name = tidy(opts.name || '');
    function sheetRows(which, label) {
      var rows = tables[which];
      if (!rows || !rows.length) return null;
      var at = headAt(rows, which, 'name');
      if (at < 0) { report.warns.push(label + ': no ' + SHEETS[which].columns[0].heading + ' column was found, so the sheet was skipped.'); return null; }
      var H = mapHead(rows[at], which);
      if (H.unknown.length) report.notes.push(label + ': ' + H.unknown.map(function (u) { return '"' + u + '"'; }).join(', ') + (H.unknown.length === 1 ? ' is not a column this tool reads, so it was left out.' : ' are not columns this tool reads, so they were left out.'));
      return { at: at, map: H.map, rows: rows };
    }
    var S = sheetRows('people', SHEETS.people.name);
    if (!S) throw new Error('No people were found. The People sheet\'s first row should be headings such as Name, Title, Role, Team, Team leader and Line manager.');
    for (var i = S.at + 1; i < S.rows.length; i++) {
      var r = S.rows[i] || [], o = {}, any = false;
      ['name', 'title', 'role', 'team', 'mgr', 'coord', 'photo', 'loc'].forEach(function (k) {
        var j = S.map[k];
        o[k] = j == null ? '' : cellText(r[j]);
        if (o[k]) any = true;
      });
      if (!any) continue;
      o.lead = S.map.lead == null ? false : readLead(r[S.map.lead], report, SHEETS.people.name + ' row ' + (i + 1));
      if (S.map.level != null && !blankCell(r[S.map.level])) {
        o.level = OC.levelOf(r[S.map.level]);
        if (!o.level) report.warns.push(SHEETS.people.name + ' row ' + (i + 1) + ': Level "' + cellText(r[S.map.level]) + '" is not a whole number from 1 to ' + OC.MAX_LEVEL + ', so the card is drawn one below its line manager.');
      }
      o.coord = OC.splitNames(o.coord).join('; ');
      m.people.push(OC.person(o));
    }
    var R = sheetRows('roles', SHEETS.roles.name);
    if (R) for (i = R.at + 1; i < R.rows.length; i++) {
      var rr = R.rows[i] || [], name = cellText(rr[R.map.name]);
      if (!name && !(R.map.group != null && cellText(rr[R.map.group]))) continue;
      m.roles.push({ id: OC.uid('r'), name: name, group: R.map.group == null ? '' : cellText(rr[R.map.group]), colour: R.map.colour == null ? '' : cellText(rr[R.map.colour]) });
    }
    var T = sheetRows('teams', SHEETS.teams.name), leadFrom = [];
    if (T) for (i = T.at + 1; i < T.rows.length; i++) {
      var tr = T.rows[i] || [], tn = cellText(tr[T.map.name]);
      if (!tn) continue;
      m.teams.push({ id: OC.uid('t'), name: tn, colour: T.map.colour == null ? '' : cellText(tr[T.map.colour]) });
      if (T.map.leaders != null && cellText(tr[T.map.leaders])) leadFrom.push({ team: tn, names: OC.splitNames(cellText(tr[T.map.leaders])) });
    }
    // A Team sheet of the reader's own that names leaders, where People ticks none for that team: read them from it.
    leadFrom.forEach(function (x) {
      var tk = key(x.team), inTeam = m.people.filter(function (p) { return key(p.team) === tk; });
      if (inTeam.some(function (p) { return p.lead; })) return;
      var hit = [];
      x.names.forEach(function (nm) { inTeam.forEach(function (p) { if (key(p.name) === key(nm)) { p.lead = true; hit.push(tidy(p.name)); } }); });
      if (hit.length) report.notes.push('Team ' + x.team + ': ' + hit.join(', ') + (hit.length === 1 ? ' was' : ' were') + ' read as team leader from the Team sheet.');
    });
    if (!R && !T) {
      var added = OC.addMissing(m);
      if (added.roles.length || added.teams.length) report.notes.push('There were no Roles or Team sheets, so the roles and teams were taken from the people.');
    }
    report.notes.unshift('Read ' + m.people.length + (m.people.length === 1 ? ' row' : ' rows') + ' of people, ' + m.roles.length + (m.roles.length === 1 ? ' role' : ' roles') + ' and ' + m.teams.length + (m.teams.length === 1 ? ' team' : ' teams') + '.');
    return { m: m, report: report };
  }
  // A workbook SheetJS has read: its sheets found by name, else a single sheet taken as People.
  function fromWorkbook(XLSX, wb, fileName) {
    var tables = { people: null, roles: null, teams: null }, name = '';
    wb.SheetNames.forEach(function (nm) {
      var t = norm(nm), rows = XLSX.utils.sheet_to_json(wb.Sheets[nm], { header: 1, defval: '', raw: true, blankrows: true });
      ['people', 'roles', 'teams'].forEach(function (w) { if (!tables[w] && (t === norm(SHEETS[w].name) || SHEETS[w].aliases.test(t))) tables[w] = rows; });
      if (/^(how to use|notes|about|read me|readme)$/.test(t)) rows.slice(0, 5).forEach(function (r) { if (norm(r[0]) === 'organisation' || norm(r[0]) === 'organization') name = cellText(r[1]); });
    });
    if (!tables.people) {
      // One sheet with names on it: the people.
      for (var i = 0; i < wb.SheetNames.length && !tables.people; i++) {
        var rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[i]], { header: 1, defval: '', raw: true, blankrows: true });
        if (headAt(rows, 'people', 'name') >= 0 && rows !== tables.roles && rows !== tables.teams) tables.people = rows;
      }
    }
    if (!name && wb.Props && wb.Props.Title && wb.Props.Title !== 'Organisation chart') name = String(wb.Props.Title);
    if (!name && fileName) name = String(fileName).replace(/\.(xlsx|xlsm|xls|csv)$/i, '').replace(/[_-]+/g, ' ').replace(/\s+\d{4}-\d{2}-\d{2}$/, '').trim();
    return fromTables(tables, { name: name });
  }
  function readFile(file) {
    return sheetLib().then(function (XLSX) {
      return file.arrayBuffer().then(function (buf) {
        var wb;
        try { wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: false }); }
        catch (e) { throw new Error('This file could not be read as a spreadsheet.'); }
        return fromWorkbook(XLSX, wb, file.name);
      });
    });
  }

  var API = { SHEETS: SHEETS, xlsxFiles: xlsxFiles, xlsxBytes: xlsxBytes, writeXlsx: writeXlsx, readFile: readFile, fromTables: fromTables, fromWorkbook: fromWorkbook,
    xlsxBytesSmall: xlsxBytesSmall, excelValues: excelValues, mapHead: mapHead, sheetLib: sheetLib, CREDIT: CREDIT, FORM_ROWS: FORM_ROWS, LAST: LAST };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else global.OCFile = API;
})(typeof window !== 'undefined' ? window : globalThis);
