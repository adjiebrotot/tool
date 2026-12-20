/* Organisation Chart Maker: the organisation, its checks, its two layouts and their drawing.

   An organisation is three lists, the same three sheets as its workbook (oc-file.js):

     people  a row per entry: { id, name, title, role, team, lead, mgr, coord, photo, loc, level }
             lead   true for a team leader of that entry's team
             level  the hierarchy level its card is drawn at, 1 the top ('' draws it one
                    below its line manager, as the chart always has); a level its line manager
                    leaves no room for is drawn one below them
             mgr    the line manager's name, a name on another row
             coord  the names this entry coordinates with, separated by semicolons
             A person in two teams, or holding two roles, has a row for each.
     roles   { id, name, group, colour }: the roles people hold, each in a role group
     teams   { id, name, colour }: the teams; their leaders and members come from people
             colour  a hex code (#3A71C8) the charts draw that role or team in; blank takes
                     the next colour of the chart's palette

   analyse() reads it the way the workbook's formulas do: who leads and who is in each team,
   how many hold each role, each row's checks, and, past what a spreadsheet can say, who
   reports to whom (a person's reports sit under their entry in the same team, else under
   their first entry) and the line-manager loops a tree cannot draw.

   tree() and matrix() lay it out and return a scene: a list of shapes in the drawing's own
   units, which toSvg() writes as markup (the page, the SVG download) and toCanvas() paints
   (the PNG and the clipboard), so the two never differ. Text is fitted with a measure
   function the page gives (canvas measureText), or an estimate in Node (the audit).
   Loaded as window.OC, or in Node through module.exports.                              */
(function (global) {
  'use strict';

  /* ── The organisation ── */
  var FIELDS = ['name', 'title', 'role', 'team', 'lead', 'mgr', 'coord', 'photo', 'loc'];
  function str(v) { return v == null ? '' : String(v); }
  // A name as it is matched: trimmed, single spaces, any case.
  function key(s) { return str(s).trim().replace(/\s+/g, ' ').toLowerCase(); }
  function tidy(s) { return str(s).trim().replace(/\s+/g, ' '); }
  // "Ana Lee; Sam Ng" → ['Ana Lee', 'Sam Ng'].
  function splitNames(s) { return str(s).split(/[;\n]+/).map(tidy).filter(Boolean); }
  function truthy(v) {
    if (v === true || v === 1) return true;
    return /^(true|yes|y|x|1|✓|✔|lead|leader|team leader|☑)$/i.test(str(v).trim());
  }
  var seq = 0;
  function uid(p) { seq++; return p + Date.now().toString(36).slice(-4) + seq.toString(36); }
  function blank() { return { v: 1, name: '', people: [], roles: [], teams: [] }; }
  function person(o) {
    o = o || {};
    return { id: str(o.id) || uid('p'), name: str(o.name), title: str(o.title), role: str(o.role), team: str(o.team), lead: truthy(o.lead),
      mgr: str(o.mgr), coord: str(o.coord), photo: str(o.photo).trim().slice(0, 200000), loc: str(o.loc), level: levelOf(o.level) };
  }
  // A level as kept: a whole number from 1 to 50 as text, or '' (automatic) for anything else.
  var MAX_LEVEL = 50;
  function levelOf(v) {
    var n = typeof v === 'number' ? v : /^\s*\d+(\.0*)?\s*$/.test(str(v)) ? parseFloat(v) : NaN;
    return n >= 1 && n <= MAX_LEVEL && Math.floor(n) === n ? String(n) : '';
  }
  // A colour as the charts take it: #RGB, #RRGGBB or either without the #, as #RRGGBB; anything else is ''.
  function hex(v) {
    var s = str(v).trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(s)) s = s.replace(/./g, function (c) { return c + c; });
    return /^[0-9a-f]{6}$/i.test(s) ? '#' + s.toUpperCase() : '';
  }
  function colourOf(v) { return str(v).trim().slice(0, 20); }
  // A picture is a web address or an image the reader chose, as a data URL; anything else is not drawn (and is flagged).
  function safePhoto(v) {
    v = str(v).trim();
    if (!v) return '';
    if (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(v)) return v.length <= 200000 ? v : '';
    if (/^https?:\/\/[^\s"'<>]+$/i.test(v)) return v.slice(0, 2000);
    return '';
  }
  // Whatever a saved file, a link or an old cache holds, as an organisation the tool can draw.
  function clean(o) {
    var m = blank();
    if (!o || typeof o !== 'object') return m;
    m.name = str(o.name).slice(0, 120);
    var ids = {};
    function fresh(x, p) { var id = str(x.id); if (!id || ids[id]) id = uid(p); ids[id] = 1; x.id = id; return x; }
    (Array.isArray(o.people) ? o.people : []).forEach(function (r) { if (r && typeof r === 'object') m.people.push(fresh(person(r), 'p')); });
    (Array.isArray(o.roles) ? o.roles : []).forEach(function (r) {
      if (!r || typeof r !== 'object') { if (typeof r === 'string') r = { name: r }; else return; }
      m.roles.push(fresh({ id: str(r.id), name: str(r.name), group: str(r.group), colour: colourOf(r.colour != null ? r.colour : r.color) }, 'r'));
    });
    (Array.isArray(o.teams) ? o.teams : []).forEach(function (r) {
      if (!r || typeof r !== 'object') { if (typeof r === 'string') r = { name: r }; else return; }
      m.teams.push(fresh({ id: str(r.id), name: str(r.name), colour: colourOf(r.colour != null ? r.colour : r.color) }, 't'));
    });
    return m;
  }
  function filled(p) {
    return FIELDS.some(function (f) { return f === 'lead' ? false : tidy(p[f]) !== ''; });
  }
  // Every role and team the people name but the lists do not have, added to the lists (an AI link, a fix).
  function addMissing(m) {
    var r = {}, t = {}, added = { roles: [], teams: [] };
    m.roles.forEach(function (x) { r[key(x.name)] = 1; });
    m.teams.forEach(function (x) { t[key(x.name)] = 1; });
    m.people.forEach(function (p) {
      var rk = key(p.role), tk = key(p.team);
      if (rk && !r[rk]) { r[rk] = 1; m.roles.push({ id: uid('r'), name: tidy(p.role), group: '', colour: '' }); added.roles.push(tidy(p.role)); }
      if (tk && !t[tk]) { t[tk] = 1; m.teams.push({ id: uid('t'), name: tidy(p.team), colour: '' }); added.teams.push(tidy(p.team)); }
    });
    return added;
  }

  /* A line manager or a coordinator as written: a name ("Dinesh Boodhraj"), or, for someone
     with two roles, the name and the role after a comma ("Dinesh Boodhraj, Design Manager").
     The rows it can mean, or null. A name that itself holds a comma is matched whole first. */
  function rowsFor(A, s) {
    var P = A.m.people, k = key(s);
    if (!k) return null;
    if (A.byName[k]) return A.byName[k];
    var t = tidy(s), at = t.lastIndexOf(',');
    while (at > 0) {
      var nk = key(t.slice(0, at)), rk = key(t.slice(at + 1));
      if (rk && A.byName[nk]) {
        var hit = A.byName[nk].filter(function (j) { return key(P[j].role) === rk; });
        if (hit.length) return hit;
      }
      at = t.lastIndexOf(',', at - 1);
    }
    return null;
  }
  // Of the rows a line manager can mean, the one a report sits under: in the report's own team, else the first.
  function rowIn(P, list, team) {
    var tk = key(team);
    for (var j = 0; j < list.length; j++) if (key(P[list[j]].team) === tk) return list[j];
    return list[0];
  }
  /* How each row is named in a Line manager list: the name alone, or, for someone whose rows
     hold different roles, the name and that row's role ("Dinesh Boodhraj, Design Manager"). */
  function pickLabel(P, i) {
    var k = key(P[i].name), rk = key(P[i].role);
    if (!k || !rk) return tidy(P[i].name);
    var other = P.some(function (q, j) { return j !== i && key(q.name) === k && key(q.role) !== rk; });
    return other ? tidy(P[i].name) + ', ' + tidy(P[i].role) : tidy(P[i].name);
  }
  function managerChoices(m) {
    var out = [], seen = {};
    m.people.forEach(function (p, i) {
      if (!key(p.name)) return;
      var s = pickLabel(m.people, i), k = key(s);
      if (!seen[k]) { seen[k] = 1; out.push(s); }
    });
    return out;
  }

  /* ── Reading it: the teams, the roles, the checks and the hierarchy ── */
  function analyse(m) {
    var P = m.people, n = P.length;
    var A = { m: m, rows: [], byName: {}, parent: [], kids: [], roots: [], coords: [], loops: [],
      checks: [], rowChecks: { people: {}, roles: {}, teams: {} }, teams: [], roles: [], groups: [], teamOrder: [], persons: 0, entries: 0, multi: [] };
    function flag(sheet, row, msg, field) {
      A.checks.push({ sheet: sheet, row: row, msg: msg, field: field || '' });
      (A.rowChecks[sheet][row] = A.rowChecks[sheet][row] || []).push({ msg: msg, field: field || '' });
    }
    var roleAt = {}, teamAt = {}, nR = {}, nT = {};
    m.roles.forEach(function (r) { var k = key(r.name); if (k) nR[k] = (nR[k] || 0) + 1; });
    m.teams.forEach(function (t) { var k = key(t.name); if (k) nT[k] = (nT[k] || 0) + 1; });
    function badColour(sheet, i, v) { if (str(v).trim() && !hex(v)) flag(sheet, i, 'Colour "' + str(v).trim() + '" is not a hex code such as #3A71C8', 'colour'); }
    m.roles.forEach(function (r, i) {
      var k = key(r.name);
      if (!k) return;
      if (nR[k] > 1) flag('roles', i, 'Role listed twice', 'name');
      badColour('roles', i, r.colour);
      if (roleAt[k] == null) roleAt[k] = i;
    });
    m.teams.forEach(function (t, i) {
      var k = key(t.name);
      if (!k) return;
      if (nT[k] > 1) flag('teams', i, 'Team listed twice', 'name');
      badColour('teams', i, t.colour);
      if (teamAt[k] == null) teamAt[k] = i;
    });
    var named = [];
    P.forEach(function (p, i) {
      var k = key(p.name), on = filled(p);
      A.rows.push({ i: i, k: k, on: on });
      A.parent.push(-1);
      A.kids.push([]);
      if (on && k) { (A.byName[k] = A.byName[k] || []).push(i); named.push(i); }
    });
    // Each row's checks, worded as the workbook's Checks column words them.
    var seen3 = {}, mgrAt = [];
    P.forEach(function (p, i) {
      mgrAt.push(-1);
      if (!A.rows[i].on) return;
      var k = A.rows[i].k;
      if (!k) flag('people', i, 'Name is missing', 'name');
      if (!key(p.role)) flag('people', i, 'Role is missing', 'role');
      else if (roleAt[key(p.role)] == null) flag('people', i, 'Role "' + tidy(p.role) + '" is not on the Roles sheet', 'role');
      if (!key(p.team)) flag('people', i, 'Team is missing', 'team');
      else if (teamAt[key(p.team)] == null) flag('people', i, 'Team "' + tidy(p.team) + '" is not on the Team sheet', 'team');
      var mk = key(p.mgr);
      if (mk) {
        var to = rowsFor(A, p.mgr), at = to ? rowIn(P, to, p.team) : -1;
        if (k && (mk === k || at === i)) flag('people', i, 'Is their own line manager', 'mgr');
        else if (!to) flag('people', i, 'Line manager "' + tidy(p.mgr) + '" is not in People', 'mgr');
        else mgrAt[i] = at;
      }
      splitNames(p.coord).forEach(function (c) {
        if (!rowsFor(A, c)) flag('people', i, 'Coordinates with "' + c + '", who is not in People', 'coord');
      });
      if (str(p.photo).trim() && !safePhoto(p.photo)) flag('people', i, 'Photo is not a web address (https://…) or a picture', 'photo');
      if (k) {
        var three = k + '\u0001' + key(p.role) + '\u0001' + key(p.team);
        if (seen3[three] != null) { flag('people', i, 'Same name, role and team as row ' + (seen3[three] + 1), 'name'); }
        else seen3[three] = i;
      }
    });
    /* Who reports to whom: under the manager's entry in the same team, else under their first.
       A manager named with a role ("Name, Role") narrows that to their rows in that role. */
    named.forEach(function (i) { if (mgrAt[i] >= 0) A.parent[i] = mgrAt[i]; });
    // A loop of line managers (A under B under A) has no top: it is broken at its first row and flagged.
    var state = new Array(n).fill(0);
    named.forEach(function (i) {
      if (state[i]) return;
      var path = [], at = i;
      while (at >= 0 && !state[at]) { state[at] = 1; path.push(at); at = A.parent[at]; }
      if (at >= 0 && state[at] === 1) {
        var loop = path.slice(path.indexOf(at));
        var first = Math.min.apply(null, loop);
        var words = loop.map(function (j) { return tidy(P[j].name); });
        words.push(words[0]);
        A.loops.push(loop.slice());
        loop.forEach(function (j) { flag('people', j, 'Line managers go round in a circle: ' + words.join(', '), 'mgr'); });
        A.parent[first] = -1;
      }
      path.forEach(function (j) { state[j] = 2; });
    });
    named.forEach(function (i) { if (A.parent[i] >= 0) A.kids[A.parent[i]].push(i); else A.roots.push(i); });
    // Coordinates with: once a pair, between the row that names them and their first entry.
    var pairs = {};
    named.forEach(function (i) {
      splitNames(P[i].coord).forEach(function (c) {
        var to = rowsFor(A, c);
        if (!to) return;
        var j = to[0];
        if (j === i || key(P[j].name) === A.rows[i].k) return;
        var a = Math.min(i, j), b = Math.max(i, j), pk = A.rows[a].k + '\u0001' + A.rows[b].k;
        if (pairs[pk]) return;
        pairs[pk] = 1;
        A.coords.push([i, j]);
      });
    });
    // The teams, as the Team sheet works them out: its own order, then any team only the people name.
    var order = [], inOrder = {};
    function addTeam(name) { var k = key(name); if (!k || inOrder[k]) return; inOrder[k] = 1; order.push({ name: tidy(name), k: k, listed: teamAt[k] != null }); }
    m.teams.forEach(function (t) { addTeam(t.name); });
    named.forEach(function (i) { addTeam(P[i].team); });
    A.teamOrder = order;
    A.teams = order.map(function (t) {
      var leaders = [], members = [], lk = {}, mk = {}, entries = 0;
      named.forEach(function (i) { if (key(P[i].team) === t.k && P[i].lead && !lk[A.rows[i].k]) { lk[A.rows[i].k] = 1; leaders.push(tidy(P[i].name)); } });
      named.forEach(function (i) {
        if (key(P[i].team) !== t.k) return;
        entries++;
        var k = A.rows[i].k;
        if (!lk[k] && !mk[k]) { mk[k] = 1; members.push(tidy(P[i].name)); }
      });
      return { name: t.name, k: t.k, listed: t.listed, leaders: leaders, members: members, count: leaders.length + members.length, entries: entries };
    });
    // The roles, in their groups: the Roles sheet's order, then any role only the people name.
    var rOrder = [], rIn = {};
    function addRole(name, group) { var k = key(name); if (!k || rIn[k]) return; rIn[k] = 1; rOrder.push({ name: tidy(name), k: k, group: tidy(group), listed: roleAt[k] != null }); }
    m.roles.forEach(function (r) { addRole(r.name, r.group); });
    named.forEach(function (i) { addRole(P[i].role, ''); });
    A.roles = rOrder.map(function (r) {
      var who = {};
      named.forEach(function (i) { if (key(P[i].role) === r.k) who[A.rows[i].k] = 1; });
      return { name: r.name, k: r.k, group: r.group, listed: r.listed, count: Object.keys(who).length };
    });
    var gIn = {};
    A.roles.forEach(function (r) { var g = key(r.group); if (!gIn[g]) { gIn[g] = 1; A.groups.push({ name: r.group, k: g }); } });
    A.persons = Object.keys(A.byName).length;
    A.entries = named.length;
    Object.keys(A.byName).forEach(function (k) { if (A.byName[k].length > 1) A.multi.push(A.byName[k].slice()); });
    A.groupOf = function (i) { var rk = key(P[i].role); for (var j = 0; j < A.roles.length; j++) if (A.roles[j].k === rk) return A.roles[j].group; return ''; };
    return A;
  }

  /* ── Looks: the style templates, their palettes, sheets and fonts ──
     A template sets five things at once: the sheet (the page's own colours, or always light or
     dark), the palette, how strongly a card takes its colour, the font and the text size. The
     first, Adjie Brotools, is the look the charts always had, so a chart saved before templates
     existed draws as it did. A role's or a team's own colour beats any palette. */
  var PALETTES = {
    tableau: ['#4E79A7', '#F28E2B', '#59A14F', '#B07AA1', '#E15759', '#76B7B2', '#EDC948', '#9C755F'],
    okabe: ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00', '#F0E442', '#000000'],
    vivid: ['#2563EB', '#DC2626', '#16A34A', '#9333EA', '#EA580C', '#0891B2', '#DB2777', '#CA8A04'],
    grey: ['#64748B', '#94A3B8']
  };
  // The site's own palette and sheets, as light.css, dark.css and the tool's style.css give them.
  var BROTOOLS = {
    light: ['#3A71C8', '#B45309', '#1F7F63', '#B4536A', '#7E4FA8', '#4C6A92', '#6B7A22', '#C2410C', '#0E7490', '#8B5E3C'],
    dark: ['#5A91E8', '#E0A458', '#4FB39A', '#D98BA0', '#B38BD9', '#8FA6C8', '#A9B85A', '#E58A5C', '#4FB8D0', '#B98B68']
  };
  var SHEETS = {
    light: { bg: '#FFFFFF', panel: '#FFFFFF', ink: '#14203A', muted: '#4C5B76', line: '#9AA8C0', coord: '#B45309', inv: '#FFFFFF', grid: '#DCE3F0', head: '#F1F4FA' },
    dark: { bg: '#162033', panel: '#162033', ink: '#EAF1FF', muted: '#A8B6CF', line: '#5D6E8C', coord: '#E0A458', inv: '#0F1728', grid: '#2C3A52', head: '#1F2A3E' }
  };
  var FONTS = { dm: "'DM Sans', sans-serif", arial: 'Arial, Helvetica, sans-serif', segoe: "'Segoe UI', system-ui, -apple-system, sans-serif", times: "'Times New Roman', Times, serif",
    inter: "Inter, 'Helvetica Neue', Arial, sans-serif", opensans: "'Open Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif", poppins: 'Poppins, Inter, Arial, sans-serif' };
  /* The firm styles (firm-styles.js): each brings its own sheet, palette (subject, peers, then
     the equal series), typeface and card corners. */
  var FS = global.FirmStyles || (typeof require === 'function' ? (function () { try { require('../firm-styles.js'); return globalThis.FirmStyles; } catch (e) { return null; } })() : null);
  var TINT = { none: 0, soft: 0.08, tint: 0.2 };
  var STYLE_DEFAULT = { sheet: 'page', palette: 'brotools', tint: 'soft', font: 'dm', big: false };
  var STYLES = [
    { id: 'brotools', name: 'Adjie Brotools', s: {} },
    { id: 'brotools-night', name: 'Adjie Brotools, night', s: { sheet: 'dark' } },
    { id: 'tinted', name: 'Tinted cards', s: { tint: 'tint' } },
    { id: 'minimal', name: 'Minimal', s: { sheet: 'light', palette: 'grey', tint: 'none', font: 'arial' } },
    { id: 'report', name: 'Report', s: { sheet: 'light', palette: 'okabe', font: 'times' } },
    { id: 'slides', name: 'Presentation', s: { sheet: 'light', palette: 'vivid', tint: 'tint', font: 'segoe', big: true } }
  ];
  if (FS) FS.ids.forEach(function (id) {
    var f = FS.get(id);
    PALETTES[id] = FS.palette(id, 8);
    SHEETS[id] = { bg: f.panel, panel: f.panel, ink: f.text, muted: f.muted, line: f.borderStrong === '#000000' ? '#4D4D4D' : f.borderStrong, coord: f.hl, inv: '#FFFFFF', grid: f.grid, head: f.baseSoft,
      r: f.boxR, corners: f.boxCorners };
    STYLES.push({ id: id, name: f.label, s: { sheet: id, palette: id, tint: id === 'utilities' ? 'tint' : id === 'consulting' ? 'none' : 'soft', font: f.fontId } });
  });
  /* A card at 0,0: a rounded rect, or, for a firm with corners of its own, a path. */
  function cardShape(th, w, h, paint, small) {
    var r = small != null ? Math.min(small, th.r) : th.r;
    var o = th.corners && th.corners !== 'rrrr' && r && FS ? { t: 'path', d: FS.cornerPath(th.corners, 0, 0, w, h, r) } : { t: 'rect', x: 0, y: 0, w: w, h: h, rx: r };
    Object.keys(paint).forEach(function (k) { o[k] = paint[k]; });
    return o;
  }
  /* The colours a chart is drawn with. page: the page's own (script.js reads them from its CSS,
     with pal its palette); without it, the light sheet. */
  function look(id, page) {
    var t = STYLES.filter(function (x) { return x.id === id; })[0] || STYLES[0], s = {};
    Object.keys(STYLE_DEFAULT).forEach(function (k) { s[k] = t.s[k] != null ? t.s[k] : STYLE_DEFAULT[k]; });
    var follow = s.sheet === 'page', base = follow ? (page || Object.assign({ pal: BROTOOLS.light }, SHEETS.light)) : SHEETS[s.sheet], th = {};
    Object.keys(base).forEach(function (k) { th[k] = base[k]; });
    th.pal = s.palette !== 'brotools' ? PALETTES[s.palette] : follow ? (base.pal || BROTOOLS.light) : BROTOOLS[s.sheet];
    th.ownInv = s.palette === 'brotools';
    th.tint = TINT[s.tint];
    th.chipTint = s.tint === 'tint' ? 0.14 : 0;
    th.font = FONTS[s.font];
    th.big = !!s.big;
    th.style = t.id;
    if (th.r == null) th.r = 10;
    return th;
  }
  // Text on a colour: white or ink, whichever reads better (WCAG contrast).
  function lum(c) {
    var m = /^#([0-9a-f]{6})$/i.exec(c);
    if (!m) return -1;
    var n = parseInt(m[1], 16);
    return [n >> 16, (n >> 8) & 255, n & 255].map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
      .reduce(function (a, v, j) { return a + v * [0.2126, 0.7152, 0.0722][j]; }, 0);
  }
  function onColour(c, th) {
    var L = lum(c);
    if (L < 0) return th.inv;
    return 1.05 / (L + 0.05) >= (L + 0.05) / 0.066 ? '#FFFFFF' : '#14203A';
  }

  /* ── Colour: each team, role, role group or location takes its own colour, else the next of the palette ── */
  function colourKeys(A, by) {
    var P = A.m.people, out = [], at = {}, own = {};
    if (by === 'team') A.m.teams.forEach(function (t) { var k = key(t.name); if (k && !own[k]) own[k] = hex(t.colour); });
    if (by === 'role') A.m.roles.forEach(function (r) { var k = key(r.name); if (k && !own[k]) own[k] = hex(r.colour); });
    function add(name) { var k = key(name); if (at[k] != null) return; at[k] = out.length; out.push({ k: k, name: tidy(name), col: own[k] || '' }); }
    if (by === 'team') A.teamOrder.forEach(function (t) { add(t.name); });
    else if (by === 'role') A.roles.forEach(function (r) { add(r.name); });
    else if (by === 'group') A.groups.forEach(function (g) { add(g.name); });
    else if (by === 'loc') A.rows.forEach(function (r) { if (r.on && r.k) add(P[r.i].loc); });
    function idx(v) { var j = at[key(v)]; return j == null ? -1 : j; }
    return { list: out, idx: idx,
      of: function (i) {
        if (by === 'none') return -1;
        return idx(by === 'team' ? P[i].team : by === 'role' ? P[i].role : by === 'group' ? A.groupOf(i) : P[i].loc);
      },
      // The colour of key j, and the text drawn on it.
      paint: function (j, th) {
        if (j < 0 || !out[j]) return { c: th.muted, inv: th.inv };
        if (out[j].col) return { c: out[j].col, inv: onColour(out[j].col, th) };
        var c = th.pal[j % th.pal.length];
        return { c: c, inv: th.ownInv ? th.inv : onColour(c, th) };
      } };
  }

  /* ── Text ── */
  var FONT = FONTS.dm;
  function estimate(s, size, weight) { return str(s).length * size * (weight >= 600 ? 0.58 : 0.53); }
  // s cut with an ellipsis to fit w, by the page's measure (or the estimate).
  function fit(s, w, size, weight, measure) {
    s = tidy(s);
    var mw = measure || estimate;
    if (!s || mw(s, size, weight) <= w) return s;
    var lo = 0, hi = s.length;
    while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (mw(s.slice(0, mid) + '…', size, weight) <= w) lo = mid; else hi = mid - 1; }
    return lo ? s.slice(0, lo).replace(/\s+$/, '') + '…' : '…';
  }
  /* s broken into lines of width w at its spaces and after its hyphens (a word too long for a
     line is broken where it must), at most max lines; only what still does not fit in max lines
     ends in an ellipsis. */
  function wrap(s, w, size, weight, measure, max) {
    s = tidy(s);
    if (!s) return [];
    var mw = measure || estimate;
    if (mw(s, size, weight) <= w) return [s];
    var toks = [], lines = [], cur = '';
    s.split(' ').forEach(function (wd, i) {
      wd.replace(/-/g, '-\u0000').split('\u0000').filter(Boolean).forEach(function (piece, j) { toks.push({ s: piece, sp: i > 0 && j === 0 }); });
    });
    toks.forEach(function (tk) {
      var wd = tk.s, t = cur ? cur + (tk.sp ? ' ' : '') + wd : wd;
      if (mw(t, size, weight) <= w) { cur = t; return; }
      if (cur) lines.push(cur);
      while (wd.length > 1 && mw(wd, size, weight) > w) {
        var lo = 1, hi = wd.length - 1;
        while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (mw(wd.slice(0, mid), size, weight) <= w) lo = mid; else hi = mid - 1; }
        lines.push(wd.slice(0, lo));
        wd = wd.slice(lo);
      }
      cur = wd;
    });
    if (cur) lines.push(cur);
    max = max || 3;
    if (lines.length > max) lines = lines.slice(0, max - 1).concat([fit(lines.slice(max - 1).join(' '), w, size, weight, measure)]);
    return lines;
  }
  /* What a card or chip shows (the Display options). Each is on unless set false, so a chart
     saved before the options existed draws as it did. */
  var SHOW = ['photo', 'title', 'role', 'team', 'loc', 'reports', 'lead'];
  function shows(o) {
    var s = (o && o.show) || {}, out = {};
    SHOW.forEach(function (k) { out[k] = s[k] !== false; });
    return out;
  }
  function initials(name) {
    var w = tidy(name).split(' ').filter(function (x) { return /[\p{L}\p{N}]/u.test(x); });
    if (!w.length) return '?';
    var a = w[0].match(/[\p{L}\p{N}]/u)[0], b = w.length > 1 ? w[w.length - 1].match(/[\p{L}\p{N}]/u)[0] : '';
    return (a + b).toUpperCase();
  }

  /* ── The legend, drawn above either chart (items null: measured only) ── */
  // Its right edge, for a chart narrower than its key.
  var legRight = 0;
  function legend(items, keys, th, x0, y0, maxW, label, measure) {
    legRight = 0;
    if (!keys.list.length) return 0;
    var fs = th.big ? 13.5 : 12, x = x0, y = y0 + 12, mw = measure || estimate, lw = mw(label, fs, 700) + 12;
    if (items) items.push({ t: 'text', x: x, y: y + 4, s: label, size: fs, weight: 700, fill: th.muted });
    x += lw;
    keys.list.forEach(function (k, j) {
      var name = k.name || 'None', w = 16 + Math.min(mw(name, fs, 500), 320) + 16;
      if (x + w > x0 + maxW && x > x0 + 120) { x = x0 + lw; y += th.big ? 22 : 20; }
      if (items) {
        items.push({ t: 'rect', x: x, y: y - 5, w: 10, h: 10, rx: 3, fill: keys.paint(j, th).c });
        items.push({ t: 'text', x: x + 15, y: y + 4, s: fit(name, 320, fs, 500, measure), size: fs, weight: 500, fill: th.ink });
      }
      legRight = Math.max(legRight, x + w - 16);
      x += w;
    });
    return y + 14 - y0;
  }
  function legendLabel(by) { return by === 'group' ? 'Role group' : by === 'role' ? 'Role' : by === 'loc' ? 'Location' : 'Team'; }
  function r1(v) { return Math.round(v * 10) / 10; }

  /* ── Hierarchy: a tree of cards, each reporting to its line manager ──
     It is laid out box by box. With Team boxes on, a box holds the people of one team who sit
     together (a manager's reports in that team, and their own reports in it), drawn as a dashed
     outline with the team's name on its top edge; a report in another team hangs below the box,
     in a box of its own, its line leaving the box through a channel no card stands in. With Team
     boxes off, each top of the tree is one box without an outline.

     Who is drawn: everyone down to level o.levels, and below that whoever a card opened in
     o.fold ({ person id: 0 }) leads to; a card closed there ({ id: 1 }) hides its reports.
     A card whose reports are hidden counts them in a pill under it.

     The shape (sh) is what Compact searches over:
       lv  reports with no reports of their own: 'auto' (a column of up to four, else two
           columns), 'one' (one column), 'two' (two columns) or 'row' (side by side)
       br  a manager with at least br reports hangs them either side of one line down
       rw  how many tops of the tree sit side by side
       bs  a card with at least bs team boxes under it stacks them down one line
       bw  a card with more than bw team boxes under it sets them out in bw rows             */
  /* VG is the gap from a card down to its reports, the same whether they sit side by side or
     stack in a column, so the cards of one level line up across the whole chart. */
  var CW = 212, CH = 84, HG = 22, VG = 36, TICK = 14, ROWG = 12, SG = 15, SROW = 18, PILL = 8;
  var BPX = 12, BPT = 26, BPB = 12, BGAP = 18, LG = 14, LANE = 8, BUSY = -14, RK = 16;
  var LABW = 300, CWMIN = 152, CWMAX = 224;
  function openOf(A, o) {
    var P = A.m.people, fold = o.fold || {}, levels = o.levels >= 1 ? Math.floor(o.levels) : Infinity, depth = {};
    (function walk(list, d) { list.forEach(function (i) { depth[i] = d; walk(A.kids[i], d + 1); }); })(A.roots, 1);
    return { depth: depth, open: function (i) { var f = fold[P[i].id]; return f === 1 ? false : f === 0 ? true : depth[i] < levels; } };
  }
  // The cards hidden under closed cards, and the closed cards themselves.
  function hiddenBelow(A, o) {
    var O = openOf(A, o), n = 0, closed = 0;
    function all(i) { var c = 0; A.kids[i].forEach(function (k) { c += 1 + all(k); }); return c; }
    (function walk(list) { list.forEach(function (i) {
      if (!A.kids[i].length) return;
      if (O.open(i)) walk(A.kids[i]); else { n += all(i); closed++; }
    }); })(A.roots);
    return { cards: n, closed: closed };
  }
  /* Levels: each card's level (lv) and the highest it can take (min), one below its line
     manager's; a Level set lower than that draws the card, and all under it, that many rows down. */
  function levelsOf(A) {
    var P = A.m.people, lv = {}, min = {};
    (function walk(list, up) { list.forEach(function (i) {
      min[i] = up + 1; lv[i] = Math.max(min[i], +P[i].level || 0);
      walk(A.kids[i], lv[i]);
    }); })(A.roots, 0);
    return { lv: lv, min: min };
  }
  function treeLayout(A, o, sh, measure) {
    var P = A.m.people, boxed = !!o.boxes, O = openOf(A, o), more = {}, kidsOf = {}, exitM = {}, big = !!o.big;
    var LV = levelsOf(A), STEP = CH + VG, maxBoxes = 0;
    function drop(i) { return (LV.lv[i] - LV.min[i]) * STEP; }
    function pack(row, gap) { return packRow(row, gap, boxed, low); }
    function dropped(i) { return LV.lv[i] > LV.min[i]; }
    function all(i) { var n = 0; A.kids[i].forEach(function (k) { n += 1 + all(k); }); return n; }
    (function walk(list) { list.forEach(function (i) {
      var on = O.open(i);
      kidsOf[i] = on ? A.kids[i] : [];
      if (!on && A.kids[i].length) more[i] = all(i);
      walk(kidsOf[i]);
    }); })(A.roots);
    function tk(i) { return key(P[i].team); }
    function same(i) { return boxed ? kidsOf[i].filter(function (k) { return tk(k) === tk(i); }) : kidsOf[i]; }
    function foreign(i) {
      var out = [], at = {};
      if (boxed) kidsOf[i].forEach(function (k) {
        var t = tk(k);
        if (t === tk(i)) return;
        if (at[t] == null) { at[t] = out.length; out.push({ k: t, kids: [] }); }
        out[at[t]].kids.push(k);
      });
      return out;
    }
    function hasExit(i) { if (exitM[i] == null) exitM[i] = foreign(i).length > 0 || same(i).some(hasExit); return exitM[i]; }
    function leafAll(list) { return list.every(function (k) { return !kidsOf[k].length; }); }
    function low(i) { return more[i] || kidsOf[i].length ? PILL : 0; }
    /* A card and its reports as an outline: for each band BN high, from the card's top down,
       the leftmost and rightmost of its cards and lines, from its centre. */
    var BN = 4;
    function prof(L) {
      if (L.pf) return L.pf;
      var n = Math.ceil((L.h + PILL) / BN) + 2, lf = new Float64Array(n).fill(Infinity), rt = new Float64Array(n).fill(-Infinity);
      function add(l, t, r, b) {
        for (var k = Math.max(0, Math.floor(t / BN)), k1 = Math.min(n - 1, Math.floor(b / BN)); k <= k1; k++) { if (l < lf[k]) lf[k] = l; if (r > rt[k]) rt[k] = r; }
      }
      add(-CW / 2, 0, CW / 2, CH + low(L.i));
      L.kids.forEach(function (k, j) {
        var p = prof(L.subs[j]), kx = L.kx[j], ky = L.ky[j];
        for (var q = 0; q < p.n; q++) if (p.L[q] !== Infinity) add(p.L[q] + kx, ky + q * BN, p.R[q] + kx, ky + q * BN + BN - 0.01);
      });
      if (L.kids.length) {
        if (L.mode === 'row') {
          var bus = CH + VG / 2, a = L.kx[0], b = L.kx[L.kx.length - 1];
          add(-1, CH, 1, bus);
          add(Math.min(a, 0) - 1, bus - 1, Math.max(b, 0) + 1, bus + 1);
          L.kx.forEach(function (x, j) { add(x - 1, bus, x + 1, L.ky[j]); });
        } else {
          var last = CH;
          L.ky.forEach(function (y, j) {
            var kx = L.kx[j], e = kx > L.spine ? kx - CW / 2 : kx + CW / 2;
            last = Math.max(last, y + CH / 2);
            add(Math.min(L.spine, e) - 1, y + CH / 2 - 1, Math.max(L.spine, e) + 1, y + CH / 2 + 1);
          });
          add(L.spine - 1, CH, L.spine + 1, last);
        }
      }
      L.pf = { L: lf, R: rt, n: n };
      return L.pf;
    }
    /* Where cards side by side go, as centres from the first: each as close to the one before as
       their outlines allow, so a report with reports of its own can spread under a neighbour who
       has none, its line coming in from above clear of that neighbour. A report whose reports
       leave the box (Team boxes) keeps a column of its own, for the line going down. */
    function rowXs(list, subs, gap) {
      var xs = [], x = 0;
      if (list.some(hasExit)) { subs.forEach(function (s, j) { if (j) x += gap; xs.push(x - s.l); x += s.r - s.l; }); return xs; }
      // Each one's frame: its top at its drop, the line above it from VG / 2 higher, shifted off down so no band is below 0.
      var off = VG / 2 + 2 * BN, P = subs.map(prof), m = Math.ceil(VM / BN), n = 0;
      list.forEach(function (k, j) { n = Math.max(n, Math.ceil((drop(k) + off) / BN) + P[j].n + m + 2); });
      var R = new Float64Array(n).fill(-Infinity);
      list.forEach(function (k, j) {
        var p = P[j], d = drop(k), k0 = Math.floor((d + off) / BN), two = (d + off) / BN > k0 ? 1 : 0, l0 = Math.floor((off - VG / 2) / BN), cx = 0;
        if (j) {
          var need = -Infinity, q, kk;
          for (q = 0; q < p.n; q++) {
            if (p.L[q] === Infinity) continue;
            for (kk = Math.max(0, k0 + q - m); kk <= Math.min(n - 1, k0 + q + two + m); kk++) if (R[kk] + gap - p.L[q] > need) need = R[kk] + gap - p.L[q];
          }
          for (kk = l0; kk <= k0; kk++) if (R[kk] + gap + 1 > need) need = R[kk] + gap + 1;
          cx = need === -Infinity ? xs[j - 1] + subs[j - 1].r - subs[j].l + gap : Math.max(need, xs[j - 1] + 1);
        }
        for (var q2 = 0; q2 < p.n; q2++) if (p.L[q2] !== Infinity) for (var k2 = k0 + q2; k2 <= k0 + q2 + two; k2++) R[k2] = Math.max(R[k2], p.R[q2] + cx);
        for (var k3 = l0; k3 <= k0; k3++) R[k3] = Math.max(R[k3], cx + 1);
        xs.push(cx);
      });
      return xs;
    }
    // A card and its reports in its own box: their extent left and right of its centre, and height.
    function node(i) {
      var kids = same(i), F = foreign(i);
      var L = { i: i, mode: 'leaf', l: -CW / 2, r: CW / 2, h: CH, kx: [], ky: [], kids: kids, subs: [], chan: null, groups: F };
      if (kids.length) {
        var subs = L.subs = kids.map(node), top = CH + VG;
        if (sh.lv !== 'row' && kids.length >= 2 && leafAll(kids) && !kids.some(dropped)) {
          if (sh.lv === 'two' || (sh.lv === 'auto' && kids.length > 4)) {
            L.mode = 'two';
            var half = TICK + CW / 2;
            kids.forEach(function (k, j) { L.kx.push(j % 2 ? half : -half); L.ky.push(top + Math.floor(j / 2) * (CH + ROWG)); });
            L.spine = 0; L.l = -half - CW / 2; L.r = half + CW / 2;
          } else {
            L.mode = 'col';
            var spine = -CW / 2 + TICK, cx = spine + TICK + CW / 2;
            kids.forEach(function (k, j) { L.kx.push(cx); L.ky.push(top + j * (CH + ROWG)); });
            L.spine = spine; L.r = cx + CW / 2;
          }
          L.h = L.ky[L.ky.length - 1] + CH;
        } else if (kids.length >= sh.br && !kids.some(hasExit) && !kids.some(dropped)) {
          L.mode = 'split';
          var cum = [top, top], l = -CW / 2, r = CW / 2;
          subs.forEach(function (s) {
            var side = cum[0] <= cum[1] ? 0 : 1, kx = side ? SG - s.l : -SG - s.r;
            L.kx.push(kx); L.ky.push(cum[side]); cum[side] += s.h + SROW;
            l = Math.min(l, kx + s.l); r = Math.max(r, kx + s.r);
          });
          L.spine = 0; L.l = l; L.r = r; L.h = Math.max(cum[0], cum[1]) - SROW;
        } else {
          L.mode = 'row';
          var cxs = rowXs(kids, subs, HG);
          var mid = (cxs[0] + cxs[cxs.length - 1]) / 2, l2 = -CW / 2, r2 = CW / 2, h = 0;
          cxs.forEach(function (c, j) { var kx = c - mid, d = drop(kids[j]); L.kx.push(kx); L.ky.push(CH + VG + d); l2 = Math.min(l2, kx + subs[j].l); r2 = Math.max(r2, kx + subs[j].r); h = Math.max(h, d + subs[j].h); });
          L.l = l2; L.r = r2; L.h = CH + VG + h;
        }
      }
      // Reports in another team leave the box: straight down from the card, or, past its own
      // reports, down a channel just right of them, kept clear of the next card along.
      if (F.length) { if (kids.length) { L.chan = L.r + 7; L.r += 14; } else L.chan = 0; }
      return L;
    }
    function teamName(t) { for (var j = 0; j < A.teamOrder.length; j++) if (A.teamOrder[j].k === t) return A.teamOrder[j].name; return ''; }
    /* A box: roots side by side under one line in (entered), else side by side on their own.
       Its frame: x 0 where the line in arrives, y 0 the top of its first cards. */
    function box(roots, t, entered) {
      var B = { t: t, cards: [], segs: [], exits: [], kids: [], label: null, entryY: 0, att: [], trunks: [] };
      var subs = roots.map(node), n = roots.length, xs = [], ys = [], mode = 'one';
      if (n > 1 && entered && sh.lv !== 'row' && leafAll(roots) && !roots.some(dropped)) {
        mode = sh.lv === 'two' || (sh.lv === 'auto' && n > 4) ? 'two' : 'col';
        roots.forEach(function (r, j) {
          if (mode === 'two') { xs.push(j % 2 ? TICK + CW / 2 : -TICK - CW / 2); ys.push(Math.floor(j / 2) * (CH + ROWG)); }
          else { xs.push(TICK + CW / 2); ys.push(j * (CH + ROWG)); }
        });
      } else if (n > 1 && entered && n >= sh.br && !roots.some(hasExit) && !roots.some(dropped)) {
        mode = 'split';
        var cum = [0, 0];
        subs.forEach(function (s) { var side = cum[0] <= cum[1] ? 0 : 1; xs.push(side ? SG - s.l : -SG - s.r); ys.push(cum[side]); cum[side] += s.h + SROW; });
      } else if (n > 1) {
        mode = 'row';
        var cxs = rowXs(roots, subs, entered ? HG : HG * 2);
        var mid = (cxs[0] + cxs[n - 1]) / 2;
        cxs.forEach(function (c, j) { xs.push(c - mid); ys.push(drop(roots[j])); });
      } else { xs.push(0); ys.push(drop(roots[0])); }
      function seg(x1, y1, x2, y2) { B.segs.push([x1, y1, x2, y2]); }
      function place(L, cx, top) {
        var i = L.i, bot = top + CH;
        B.cards.push({ i: i, x: cx - CW / 2, y: top });
        L.kids.forEach(function (k, j) { place(L.subs[j], cx + L.kx[j], top + L.ky[j]); });
        if (L.kids.length) {
          if (L.mode === 'row') {
            var bus = bot + VG / 2, a = cx + L.kx[0], b = cx + L.kx[L.kx.length - 1];
            seg(cx, bot, cx, bus);
            if (L.kids.length > 1 || Math.abs(a - cx) > 0.5) seg(Math.min(a, cx), bus, Math.max(b, cx), bus);
            L.kids.forEach(function (k, j) { seg(cx + L.kx[j], bus, cx + L.kx[j], top + L.ky[j]); });
          } else {
            var sx = cx + L.spine, lastY = 0;
            L.ky.forEach(function (y) { lastY = Math.max(lastY, top + y + CH / 2); });
            seg(sx, bot, sx, lastY);
            L.kids.forEach(function (k, j) {
              var ky = top + L.ky[j] + CH / 2, kx = cx + L.kx[j], right = kx > sx;
              seg(sx, ky, right ? kx - CW / 2 : kx + CW / 2, ky);
              B.att.push([k, right ? 'l' : 'r']);
            });
          }
        }
        if (L.groups.length) {
          B.exits.push({ i: i, x: cx + L.chan, side: L.kids.length > 0, cardR: cx + CW / 2, midY: top + CH / 2, botY: bot, groups: L.groups });
          if (L.kids.length) B.att.push([i, 'r']);
        }
      }
      roots.forEach(function (r, j) { place(subs[j], xs[j], ys[j]); });
      if (entered && n > 1) {
        B.entryY = BUSY;
        if (mode === 'row') {
          seg(xs[0], BUSY, xs[n - 1], BUSY);
          roots.forEach(function (r, j) { seg(xs[j], BUSY, xs[j], ys[j]); });
        } else {
          var last = 0;
          ys.forEach(function (y) { last = Math.max(last, y + CH / 2); });
          seg(0, BUSY, 0, last);
          roots.forEach(function (r, j) { var right = xs[j] > 0; seg(0, ys[j] + CH / 2, right ? xs[j] - CW / 2 : xs[j] + CW / 2, ys[j] + CH / 2); B.att.push([r, right ? 'l' : 'r']); });
        }
      }
      var l = mode === 'col' ? 0 : Infinity, r = -Infinity, b = 0;
      roots.forEach(function (rt, j) { l = Math.min(l, xs[j] + subs[j].l); r = Math.max(r, xs[j] + subs[j].r); b = Math.max(b, ys[j] + subs[j].h); });
      // A box whose cards are all drawn lower starts lower (a line coming into it, at its first card).
      var t0 = entered && n > 1 ? 0 : Math.min.apply(null, ys);
      if (entered && n === 1) B.entryY = ys[0];
      B.rect = boxed ? { l: l - BPX, r: r + BPX, t: t0 - BPT, b: b + BPB } : { l: l, r: r, t: t0, b: b };
      /* The team's name sits on the top edge, whole: left of the line coming in, else right of it,
         else on the line itself (the line stops at its top and goes on under it), the box made as
         wide as the name needs. */
      if (boxed && t) {
        var name = teamName(t), fs = big ? 13 : 11.5, tw = Math.min(LABW, Math.ceil((measure || estimate)(name, fs, 700)) + 22), lx;
        if (!entered) { B.rect.r = Math.max(B.rect.r, B.rect.l + 20 + tw); lx = B.rect.l + 10; }
        else if (tw <= -B.rect.l - 22) lx = B.rect.l + 10;
        else if (tw <= B.rect.r - 22) lx = B.rect.r - 10 - tw;
        else { B.rect.l = Math.min(B.rect.l, -tw / 2 - 12); B.rect.r = Math.max(B.rect.r, tw / 2 + 12); lx = -tw / 2; }
        B.label = { x: lx, y: B.rect.t - 9, w: tw, h: 18, s: fit(name, tw - 20, fs, 700, measure), fs: fs };
      }
      /* The boxes hanging below: each report's box as near under its line as it can be. A card
         with sh.bs or more boxes under it (Compact) stacks them down a line on their left, each
         box branching off it, instead of side by side; a card with more than sh.bw puts them in
         sh.bw rows, in order, the rows as even in width as they can be, each row branching off
         that line. */
      B.exits.sort(function (a, c) { return a.x - c.x; });
      var groups = B.exits.map(function (e) {
        var bs = e.groups.map(function (g) { return box(g.kids, g.k, true); }), n = bs.length, w = 0;
        maxBoxes = Math.max(maxBoxes, n);
        var rows = n >= 2 && n >= sh.bs ? bs.map(function (c) { return [c]; }) : sh.bw >= 2 && n > sh.bw ? evenRows(bs, sh.bw) : [bs];
        rows.forEach(function (r) { var rw = 0; r.forEach(function (c, j) { rw += (j ? BGAP : 0) + c.ext.r - c.ext.l; }); w = Math.max(w, rw); });
        var rake = rows.length > 1;
        if (rake) w += RK;
        return { e: e, bs: bs, rows: rows, w: w, rake: rake };
      });
      if (groups.length) {
        var at = -Infinity, lefts = [], shift = 0;
        // One box: its line in straight under the line out; several: centred under it.
        groups.forEach(function (g) {
          var want = g.rake ? (g.rows[0].length > 1 ? g.e.x - g.w / 2 : g.e.x) : g.bs.length === 1 ? g.e.x + g.bs[0].ext.l : g.e.x - g.w / 2, x0 = Math.max(want, at);
          lefts.push(x0); shift += want - x0; at = x0 + g.w + BGAP * 1.5;
        });
        shift /= groups.length;
        var spans = groups.map(function (g, j) {
          var x0 = lefts[j] + shift, lo = g.e.x, hi = g.e.x;
          if (g.rake) {
            g.tx = x0;
            lo = Math.min(lo, x0); hi = Math.max(hi, x0);
            g.rows.forEach(function (r, k) {
              var cx = x0 + RK;
              r.forEach(function (c) { c.dx = cx - c.ext.l; cx += c.ext.r - c.ext.l + BGAP; if (!k) hi = Math.max(hi, c.dx); });
            });
          } else g.bs.forEach(function (c) { c.dx = x0 - c.ext.l; lo = Math.min(lo, c.dx); hi = Math.max(hi, c.dx); x0 += c.ext.r - c.ext.l + BGAP; });
          return { g: g, lo: lo, hi: hi, lane: -1 };
        });
        // Lines that would run along each other below the box, or end within a hand's width of each other, take lanes of their own.
        var lanes = [];
        spans.slice().sort(function (a, c) { return a.lo - c.lo; }).forEach(function (s) {
          if (s.hi - s.lo < 0.5) return;
          var k = 0;
          while (k < lanes.length && lanes[k] >= s.lo - 24) k++;
          s.lane = k; lanes[k] = s.hi;
        });
        var K = Math.max(1, lanes.length), dy = B.rect.b + 2 * LG + (K - 1) * LANE + BPT;
        spans.forEach(function (s) {
          var e = s.g.e, ly = B.rect.b + LG + Math.max(0, s.lane) * LANE;
          if (e.side) { seg(e.cardR, e.midY, e.x, e.midY); seg(e.x, e.midY, e.x, ly); } else seg(e.x, e.botY, e.x, ly);
          if (s.lane >= 0) seg(s.lo, ly, s.hi, ly);
          if (s.g.rake) {
            // Down the line on the left; each row below the last, the branch to it in the gap between.
            var y = dy, by = ly;
            s.g.rows.forEach(function (r, k) {
              if (k) {
                var pb = y, top = 0;
                s.g.rows[k - 1].forEach(function (c) { pb = Math.max(pb, y + c.ext.b); });
                r.forEach(function (c) { top = Math.min(top, c.ext.t); });
                by = pb + LG;
                y = pb + 2 * LG + 9 - top;
                seg(s.g.tx, by, r[r.length - 1].dx, by);
              }
              r.forEach(function (c) {
                seg(c.dx, by, c.dx, y + c.entryY);
                B.kids.push({ B: c, dx: c.dx, dy: y });
              });
            });
            seg(s.g.tx, ly, s.g.tx, by);
            B.trunks.push(s.g.tx);
          } else s.g.bs.forEach(function (c) { seg(c.dx, ly, c.dx, dy + c.entryY); B.kids.push({ B: c, dx: c.dx, dy: dy }); });
        });
      }
      var ext = { l: B.rect.l, r: B.rect.r, t: B.rect.t, b: B.rect.b };
      B.kids.forEach(function (k) { ext.l = Math.min(ext.l, k.dx + k.B.ext.l); ext.r = Math.max(ext.r, k.dx + k.B.ext.r); ext.b = Math.max(ext.b, k.dy + k.B.ext.b); });
      B.trunks.forEach(function (x) { ext.l = Math.min(ext.l, x - LG); });
      B.ext = ext;
      return B;
    }
    // The tops of the tree, sh.rw to a row (with Team boxes, the tops of one team share a box).
    var tops = [];
    if (boxed) {
      var order = [], seen = {};
      A.roots.forEach(function (r) { var t = tk(r); if (seen[t] == null) { seen[t] = order.length; order.push({ t: t, list: [] }); } order[seen[t]].list.push(r); });
      order.forEach(function (g) { tops.push({ B: box(g.list, g.t, false), lv: Math.min.apply(null, g.list.map(function (r) { return LV.lv[r]; })) }); });
    } else A.roots.forEach(function (r) { tops.push({ B: box([r], '', false), lv: LV.lv[r] }); });
    /* Rows of sh.rw tops. Only the tops at the highest level start a row: a top drawn lower (a
       Level set below 1) stays in the row of the top before it, so it is never drawn above a
       level it is under. */
    var gap = boxed ? BGAP * 2 : HG * 2, rw = sh.rw >= 1 ? sh.rw : Infinity, rows = [], first = Infinity, nTops = 0;
    tops.forEach(function (x) { first = Math.min(first, x.lv); });
    tops.forEach(function (x) {
      var starts = x.lv === first;
      if (starts) nTops++;
      if (!rows.length || (starts && rows[rows.length - 1].n >= rw)) { rows.push([]); rows[rows.length - 1].n = 0; }
      rows[rows.length - 1].push(x.B);
      if (starts) rows[rows.length - 1].n++;
    });
    var treeW = 0, y = 0, placed = [];
    // The tops of a row share their level 1: a top drawn lower keeps its frame in line with the others.
    rows.forEach(function (row) {
      row.t = Infinity; row.b = -Infinity;
      row.forEach(function (B) { row.t = Math.min(row.t, B.ext.t); row.b = Math.max(row.b, B.ext.b); });
      row.h = row.b - row.t;
      var P2 = pack(row, gap);
      row.xs = P2.xs; row.w = P2.w;
      treeW = Math.max(treeW, row.w);
    });
    rows.forEach(function (row, ri) {
      var x = (treeW - row.w) / 2;
      row.forEach(function (B, j) { placed.push({ B: B, dx: x + row.xs[j], dy: y - row.t }); });
      y += row.h + (ri < rows.length - 1 ? VG : 0);
    });
    return { tops: placed, treeW: treeW, treeH: y, more: more, kidsOf: kidsOf, boxed: boxed, lv: LV, step: STEP, nTops: nTops, maxBoxes: maxBoxes };
  }
  /* Boxes in k rows, in their order, the widest row as narrow as it can be. */
  function evenRows(bs, k) {
    var n = bs.length, wd = bs.map(function (c) { return c.ext.r - c.ext.l; }), best = [], cut = [];
    function span(i, j) { var w = 0; for (var q = i; q < j; q++) w += wd[q] + (q > i ? BGAP : 0); return w; }
    // best[m][j]: the widest row when the first j boxes go in m rows.
    for (var m = 0; m <= k; m++) { best.push([]); cut.push([]); for (var j = 0; j <= n; j++) { best[m].push(Infinity); cut[m].push(0); } }
    best[0][0] = 0;
    for (m = 1; m <= k; m++) for (j = 1; j <= n; j++) for (var i = m - 1; i < j; i++) {
      var v = Math.max(best[m - 1][i], span(i, j));
      if (v < best[m][j]) { best[m][j] = v; cut[m][j] = i; }
    }
    var rows = [];
    for (m = k, j = n; m > 0; m--) { var i0 = cut[m][j]; rows.unshift(bs.slice(i0, j)); j = i0; }
    return rows.filter(function (r) { return r.length; });
  }
  /* Tops side by side, each as close to the last as their outlines allow rather than their
     bounding boxes: a short top stands beside a tall one's upper cards, over the reports
     spreading out below it, instead of taking a column of its own. The outline is every box,
     card, team name and line, in bands BAND high; two tops keep gap apart across and VM down. */
  var BAND = 2, VM = 8;
  function outline(B, boxed, low) {
    var rs = [];
    (function walk(B, ox, oy) {
      var R = boxed && B.t ? B.rect : null;
      if (R) rs.push([R.l + ox, R.t + oy, R.r + ox, R.b + oy]);
      else B.cards.forEach(function (c) { rs.push([c.x + ox, c.y + oy, c.x + CW + ox, c.y + CH + low(c.i) + oy]); });
      if (B.label) rs.push([B.label.x + ox, B.label.y + oy, B.label.x + B.label.w + ox, B.label.y + B.label.h + oy]);
      B.segs.forEach(function (s) {
        var l = Math.min(s[0], s[2]), r = Math.max(s[0], s[2]), t = Math.min(s[1], s[3]), b = Math.max(s[1], s[3]);
        if (R && l >= R.l && r <= R.r && t >= R.t && b <= R.b) return;
        rs.push([l - 1 + ox, t - 1 + oy, r + 1 + ox, b + 1 + oy]);
      });
      B.kids.forEach(function (k) { walk(k.B, ox + k.dx, oy + k.dy); });
    })(B, 0, 0);
    return rs;
  }
  function packRow(row, gap, boxed, low) {
    var lists = row.map(function (B) { return outline(B, boxed, low); }), t = Infinity, b = -Infinity;
    lists.forEach(function (rs) { rs.forEach(function (r) { t = Math.min(t, r[1] - VM); b = Math.max(b, r[3] + VM); }); });
    var R = new Float64Array(Math.max(1, Math.ceil((b - t) / BAND) + 2)).fill(-Infinity), xs = [], right = -Infinity;
    function band(v) { return Math.floor((v - t) / BAND); }
    row.forEach(function (B, j) {
      var rs = lists[j], dx = -B.ext.l;
      if (j) {
        var need = -Infinity;
        rs.forEach(function (r) { for (var k = band(r[1] - VM), k1 = band(r[3] + VM); k <= k1; k++) if (R[k] + gap - r[0] > need) need = R[k] + gap - r[0]; });
        // Its top card stays right of the last one's; nothing beside it at any height, it goes after the others rather than under them.
        dx = need === -Infinity ? right + gap - B.ext.l : Math.max(need, xs[j - 1]);
      }
      rs.forEach(function (r) { for (var k = band(r[1]), k1 = band(r[3]); k <= k1; k++) if (r[2] + dx > R[k]) R[k] = r[2] + dx; });
      right = Math.max(right, B.ext.r + dx);
      xs.push(dx);
    });
    var l = Infinity, r = -Infinity;
    row.forEach(function (B, j) { l = Math.min(l, B.ext.l + xs[j]); r = Math.max(r, B.ext.r + xs[j]); });
    return { xs: xs.map(function (x) { return x - l; }), w: r - l };
  }
  function geom(A, th, o, sh, keys) {
    var T = treeLayout(A, Object.assign({ big: th.big }, o), sh, o.measure), pad = 24, top0 = pad;
    var legH = o.legend === false ? 0 : legend(null, keys, th, pad, pad, Math.max(600, T.treeW), legendLabel(o.colour), o.measure);
    var lr = legRight;
    if (legH) top0 = pad + legH + 18;
    var W = Math.max(pad * 2 + T.treeW, 320, lr + pad);
    return { T: T, W: W, H: A.roots.length ? top0 + T.treeH + pad : top0 + pad, top0: top0, x0: (W - T.treeW) / 2, legH: legH };
  }
  /* Compact: every shape the layout can take, the one drawn largest when it is fitted into a
     frame of the ratio asked for (so with the least empty frame around it, and its words the
     biggest), a smaller drawing winning a near tie and the plainest shape an exact one. */
  var FITS = { '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9, '21:9': 21 / 9 }, FRAME = 66;  // FRAME: an export's title and watermark
  function baseShape(o) { return { lv: o.stack === false ? 'row' : 'auto', br: Infinity, rw: Infinity, bs: Infinity, bw: Infinity }; }
  function bestShape(A, th, o, keys) {
    var want = FITS[o.fit], base = baseShape(o), list = [], minA = Infinity, T0 = geom(A, th, o, base, keys).T;
    var lvs = o.stack === false ? ['row'] : ['auto', 'one', 'two', 'row'], brs = [Infinity, 8, 5, 3, 2], rws = [Infinity];
    [6, 4, 3, 2, 1].forEach(function (k) { if (k < T0.nTops) rws.push(k); });
    // The team boxes under one card: side by side, down one line, or in two, three or four rows.
    var bxs = [{ bs: Infinity, bw: Infinity }];
    if (o.boxes) {
      bxs.push({ bs: 3, bw: Infinity }, { bs: 2, bw: Infinity });
      [2, 3, 4].forEach(function (k) { if (k < T0.maxBoxes) bxs.push({ bs: Infinity, bw: k }); });
    }
    lvs.forEach(function (lv) { brs.forEach(function (br) { rws.forEach(function (rw) { bxs.forEach(function (bx) {
      var sh = { lv: lv, br: br, rw: rw, bs: bx.bs, bw: bx.bw }, G = geom(A, th, o, sh, keys), area = G.W * G.H;
      minA = Math.min(minA, area);
      list.push({ sh: sh, w: G.W, h: G.H, area: area, plain: (lv !== base.lv ? 1 : 0) + (br !== Infinity ? 1 : 0) + (rw !== Infinity ? 1 : 0) + (bx.bs !== Infinity ? 1 : 0) + (bx.bw !== Infinity ? 1 : 0) });
    }); }); }); });
    var best = null, bs = Infinity;
    list.forEach(function (c) {
      var s = Math.log(Math.max(c.w / want, c.h + FRAME)) + 0.05 * Math.log(c.area / minA) + 0.004 * c.plain;
      if (s < bs - 1e-9) { bs = s; best = c; }
    });
    return best ? best.sh : base;
  }
  /* A card's type: the size of its four kinds of words (the name; the title; the role and team;
     the location, with fr the count of reports beside it) and where they sit. y1 is the name's
     first baseline; g2, g3 and gf the step down to the title, the role and team, and the foot;
     ln, l2, l3 and lf the step from one line to the next of each. */
  function cardType(big) {
    var fn = big ? 15.5 : 14, ft = big ? 13.5 : 12.5, f3 = big ? 13 : 12, ff = big ? 12.5 : 11.5;
    return { fn: fn, ft: ft, f3: f3, ff: ff, fr: ff - 0.5, y1: Math.round(fn + 10), ln: fn + 3, g2: Math.round(ft + 5.5), l2: ft + 3.5,
      g3: Math.round(f3 + 6), l3: f3 + 3, gf: Math.round(ff + 6.5), lf: ff + 2.5, pad: 10 };
  }
  function reportsOf(A, i, S) { var n = A.kids[i].length; return S.reports && n ? n + (n === 1 ? ' report' : ' reports') : ''; }
  /* The width of every card of a chart: as wide as its longest name, title, role, team or
     location needs to stay on one line, within CWMIN and CWMAX; past that, words take a second line. */
  function cardWidth(A, th, o, S) {
    var K = cardType(th.big), mw = o.measure || estimate, P = A.m.people, tx = S.photo ? 60 : 14, need = 0;
    A.rows.forEach(function (r) {
      if (!r.on || !r.k) return;
      var p = P[r.i], rep = reportsOf(A, r.i, S), w = mw(tidy(p.name), K.fn, 700) + (p.lead && S.lead ? 40 : 0);
      if (S.title) w = Math.max(w, mw(tidy(p.title), K.ft, 400));
      if (S.role && !(S.title && key(p.role) === key(p.title))) w = Math.max(w, mw(tidy(p.role), K.f3, 600));
      if (S.team && !o.boxes) w = Math.max(w, mw(tidy(p.team), K.f3, 600));
      if (S.loc || rep) w = Math.max(w, (S.loc && tidy(p.loc) ? 12 + mw(tidy(p.loc), K.ff, 400) : 0) + (rep ? mw(rep, K.fr, 600) + 8 : 0));
      need = Math.max(need, w);
    });
    return Math.round(Math.max(tx + CWMIN, Math.min(tx + CWMAX, tx + 14 + need)));
  }
  /* A card's words, each broken into lines (up to three) rather than cut short, and the height they need. The rows of a
     card: the name; the title; the role and team (or, with no title, the role, then the team);
     then, at the foot, the location and the count of reports. */
  function cardText(i, A, th, o, S) {
    var p = A.m.people[i], measure = o.measure, mw = measure || estimate, K = cardType(th.big);
    var tx = S.photo ? 60 : 14, tw = CW - tx - 10;
    var lead = !!p.lead && S.lead;
    var title = S.title ? tidy(p.title) : '', role = S.role ? tidy(p.role) : '', team = S.team && !o.boxes ? tidy(p.team) : '';
    // A role in the same words as the title is said once.
    if (title && key(role) === key(title)) role = '';
    var b2 = title || role, b3 = title ? [role, team].filter(Boolean).join(' · ') : team;
    if (!b2) { b2 = b3; b3 = ''; }
    var rep = reportsOf(A, i, S);
    var T = { tx: tx, tw: tw, K: K, lead: lead, rep: rep };
    T.name = wrap(p.name, lead ? tw - 40 : tw, K.fn, 700, measure, 3);
    T.b2 = wrap(b2, tw, K.ft, 400, measure, 3);
    T.b3 = wrap(b3, tw, K.f3, 600, measure, 99);
    // A role and team too long to share two lines each take lines of their own.
    if (T.b3.length > 2 && title && role && team) T.b3 = wrap(role, tw, K.f3, 600, measure, 3).concat(wrap(team, tw, K.f3, 600, measure, 3));
    else if (T.b3.length > 3) T.b3 = wrap(b3, tw, K.f3, 600, measure, 3);
    // Where the role and team break at their dot, the line break parts them: no dot left at a line's end or start.
    T.b3 = T.b3.map(function (ln) { return ln.replace(/^·$/, '').replace(/ ·$/, '').replace(/^· /, ''); }).filter(Boolean);
    T.loc = S.loc ? wrap(p.loc, tw - 12 - (rep ? mw(rep, K.fr, 600) + 8 : 0), K.ff, 400, measure, 2) : [];
    var sl = cardSlots(o, S), y = K.y1 + K.ln * Math.max(0, T.name.length - 1);
    T.y2 = y + K.g2; if (T.b2.length) y = T.y2 + K.l2 * (T.b2.length - 1); else if (sl.text) y = T.y2;
    T.y3 = y + K.g3; if (T.b3.length) y = T.y3 + K.l3 * (T.b3.length - 1); else if (sl.text > 1) y = T.y3;
    if (sl.foot) y += K.gf + K.lf * Math.max(0, T.loc.length - 1);
    T.h = y + K.pad;
    return T;
  }
  /* The rows every card keeps room for, filled or not, so cards of one chart line up: those
     shown that at least one card fills. */
  function cardSlots(o, S) {
    var text = (S.title ? 1 : 0) + (S.role ? 1 : 0) + (S.team && !o.boxes ? 1 : 0);
    return { text: Math.min(2, text, o.used ? o.used.text : 2), foot: (S.loc || S.reports) && (!o.used || o.used.foot) };
  }
  function slotsUsed(texts) {
    var u = { text: 0, foot: false };
    Object.keys(texts).forEach(function (i) { var T = texts[i]; u.text = Math.max(u.text, (T.b2.length ? 1 : 0) + (T.b3.length ? 1 : 0)); if (T.loc.length || T.rep) u.foot = true; });
    return u;
  }
  function cardHeight(A, th, o, S, texts) {
    var sl = cardSlots(o, S), K = cardType(th.big), h = K.y1 + (sl.text ? K.g2 : 0) + (sl.text > 1 ? K.g3 : 0) + (sl.foot ? K.gf : 0) + K.pad;
    if (S.photo) h = Math.max(h, 56);
    Object.keys(texts).forEach(function (i) { h = Math.max(h, texts[i].h); });
    return Math.ceil(h);
  }
  function tree(A, th, o) {
    o = o || {};
    var P = A.m.people, keys = colourKeys(A, o.colour || 'team'), tkeys = colourKeys(A, 'team'), measure = o.measure;
    // Every card is as tall as the tallest one needs: a long title takes a second line rather than an ellipsis.
    var S = shows(o), texts = {};
    CW = cardWidth(A, th, o, S);
    A.rows.forEach(function (r) { if (r.on && r.k) texts[r.i] = cardText(r.i, A, th, o, S); });
    // Then again with room kept only for the rows some card fills.
    o = Object.assign({}, o, { used: slotsUsed(texts) });
    A.rows.forEach(function (r) { if (r.on && r.k) texts[r.i] = cardText(r.i, A, th, o, S); });
    CH = cardHeight(A, th, o, S, texts);
    o = Object.assign({}, o, { texts: texts, S: S });
    var sh = FITS[o.fit] && A.roots.length ? bestShape(A, th, o, keys) : baseShape(o);
    var G = geom(A, th, o, sh, keys), T = G.T, W = G.W, H = G.H, items = [];
    if (G.legH) legend(items, keys, th, 24, 24, Math.max(600, T.treeW), legendLabel(o.colour), measure);
    var out = [{ t: 'rect', x: 0, y: 0, w: W, h: H, fill: th.bg, k: 'bg' }].concat(items);
    // Every box, card and line where it is drawn.
    var pos = {}, segs = [], rects = [], att = {};
    (function flat(list, ox, oy) {
      list.forEach(function (k) {
        var B = k.B, fx = ox + k.dx, fy = oy + k.dy;
        if (T.boxed && B.t) rects.push({ t: B.t, l: fx + B.rect.l, r: fx + B.rect.r, y: fy + B.rect.t, b: fy + B.rect.b,
          label: B.label && { x: fx + B.label.x, y: fy + B.label.y, w: B.label.w, h: B.label.h, s: B.label.s, fs: B.label.fs } });
        B.cards.forEach(function (c) { pos[c.i] = { x: fx + c.x, y: fy + c.y, cx: fx + c.x + CW / 2 }; });
        B.segs.forEach(function (s) { segs.push([s[0] + fx, s[1] + fy, s[2] + fx, s[3] + fy]); });
        B.att.forEach(function (a) { (att[a[0]] = att[a[0]] || {})[a[1]] = 1; });
        flat(B.kids, fx, fy);
      });
    })(T.tops, G.x0, G.top0);
    // Team boxes: a dashed outline in the team's colour, its name on the top edge, over the lines
    // (a name on the line coming in hides that bit of it).
    var borders = [], labels = [], names = [];
    rects.forEach(function (b) {
      var c = tkeys.paint(tkeys.idx(b.t), th).c;
      out.push({ t: 'rect', x: b.l, y: b.y, w: b.r - b.l, h: b.b - b.y, rx: 14, fill: c, fo: 0.045, stroke: c, sw: 1.5, so: 0.75, dash: '9 6', k: 'box:' + b.t });
      borders.push([b.l, b.y, b.r, b.y], [b.l, b.b, b.r, b.b], [b.l, b.y, b.l, b.b], [b.r, b.y, b.r, b.b]);
      if (b.label) {
        var L = b.label;
        labels.push(L);
        names.push({ t: 'rect', x: L.x, y: L.y, w: L.w, h: L.h, rx: 9, fill: th.panel });
        names.push({ t: 'rect', x: L.x, y: L.y, w: L.w, h: L.h, rx: 9, fill: c, fo: 0.16, stroke: c, sw: 1, so: 0.55 });
        names.push({ t: 'text', x: L.x + 10, y: L.y + L.h / 2 + L.fs * 0.36, s: L.s, size: L.fs, weight: 700, fill: th.ink });
      }
    });
    if (segs.length) out.push({ t: 'path', d: segs.map(function (s) { return 'M' + r1(s[0]) + ' ' + r1(s[1]) + (Math.abs(s[0] - s[2]) < 0.05 ? 'V' + r1(s[3]) : 'H' + r1(s[2])); }).join(''), stroke: th.line, sw: 1.5, fill: 'none' });
    out = out.concat(names);
    Object.keys(pos).forEach(function (i) { out.push(card(+i, pos[i], A, keys, th, o, T.more[i], T.kidsOf[i].length > 0)); });
    // Coordination last, on top: elbow lines routed around every card and team name. A line that
    // goes round the outside of the tree widens the drawing, so it keeps a margin.
    var shiftX = 0;
    if (o.coord !== false && A.coords.length) {
      var opened = {};
      Object.keys(pos).forEach(function (i) { if (T.kidsOf[i].length) opened[i] = 1; });
      var routes = coordRoutes(A, { W: W, H: H, top: G.top0, pos: pos, more: T.more, open: opened, att: att, segs: segs, borders: borders, labels: labels });
      routes.forEach(function (rt) {
        out.push({ t: 'path', d: roundPath(rt.pts, 5), stroke: th.coord, sw: 1.6, dash: '5 4', fill: 'none', k: 'coord:' + P[rt.a].id + ':' + P[rt.b].id });
        [rt.pts[0], rt.pts[rt.pts.length - 1]].forEach(function (p) { out.push({ t: 'circle', cx: p[0], cy: p[1], r: 2.6, fill: th.coord }); });
      });
      var lo = Infinity, hi = -Infinity, low = -Infinity;
      routes.forEach(function (rt) { rt.pts.forEach(function (p) { lo = Math.min(lo, p[0]); hi = Math.max(hi, p[0]); low = Math.max(low, p[1]); }); });
      if (lo < 16) shiftX = 16 - lo;
      W = Math.max(W + shiftX, hi + shiftX + 16);
      H = Math.max(H, low + 16);
    }
    if (!A.roots.length) out.push({ t: 'text', x: W / 2, y: G.top0 + 30, s: 'Add people with a name to draw the chart', size: 13, weight: 500, fill: th.muted, anchor: 'middle' });
    var hid = 0; Object.keys(T.more).forEach(function (i) { hid += T.more[i]; });
    out[0].w = W; out[0].h = H;
    if (shiftX) {
      out = [out[0], { t: 'g', x: shiftX, y: 0, items: out.slice(1) }];
      Object.keys(pos).forEach(function (i) { pos[i].x += shiftX; pos[i].cx += shiftX; });
    }
    return { W: W, H: H, items: out, pos: pos, keys: keys, hidden: hid, shape: sh, tops: T.nTops, font: th.font, lv: T.lv.lv, minLv: T.lv.min, step: T.step, cw: CW, ch: CH };
  }
  // A person's circle: their picture over their initials. On the page it is a button that chooses a picture.
  function avatar(p, cx, cy, r, fs, dy, col, inv, o) {
    var g = { t: 'g', k: o.ui ? 'ph:' + p.id : '', items: [
      { t: 'circle', cx: cx, cy: cy, r: r, fill: col },
      { t: 'text', x: cx, y: cy + dy, s: initials(p.name), size: fs, weight: 700, fill: inv, anchor: 'middle' }] };
    var ph = safePhoto(p.photo);
    if (ph && o.photos !== false) g.items.push({ t: 'image', href: ph, cx: cx, cy: cy, r: r });
    return g;
  }
  function card(i, at, A, keys, th, o, more, open) {
    var p = A.m.people[i], pc = keys.paint(keys.of(i), th), col = pc.c, measure = o.measure, big = th.big;
    var g = { t: 'g', k: 'p:' + p.id, x: at.x, y: at.y, items: [] }, it = g.items;
    var S = o.S || shows(o), T = (o.texts && o.texts[i]) || cardText(i, A, th, o, S);
    it.push(cardShape(th, CW, CH, { fill: th.panel, stroke: col, sw: 1.5 }));
    if (th.tint) it.push(cardShape(th, CW, CH, { fill: col, fo: th.tint }));
    // The picture, or the initials: on the page, a click on it chooses a picture.
    if (S.photo) it.push(avatar(p, 30, CH / 2, 20, 13, 4.5, col, pc.inv, o));
    var tx = T.tx, K = T.K;
    T.name.forEach(function (s, j) { it.push({ t: 'text', x: tx, y: K.y1 + K.ln * j, s: s, size: K.fn, weight: 700, fill: th.ink }); });
    if (T.lead) {
      it.push({ t: 'rect', x: CW - 46, y: K.y1 - 13, w: 36, h: 16, rx: 8, fill: col });
      it.push({ t: 'text', x: CW - 28, y: K.y1 - 1.5, s: 'Lead', size: 10, weight: 700, fill: pc.inv, anchor: 'middle' });
    }
    T.b2.forEach(function (s, j) { it.push({ t: 'text', x: tx, y: T.y2 + K.l2 * j, s: s, size: K.ft, weight: 400, fill: th.muted }); });
    // With Team boxes on, the box names the team, so the card does not.
    T.b3.forEach(function (s, j) { it.push({ t: 'text', x: tx, y: T.y3 + K.l3 * j, s: s, size: K.f3, weight: 600, fill: th.ink, op: 0.82 }); });
    // The foot of the card: the location (its pin by its first line) and the count of reports.
    var foot = CH - K.pad, ly = foot - K.lf * Math.max(0, T.loc.length - 1);
    if (T.loc.length) {
      it.push({ t: 'path', d: 'M' + tx + ' ' + r1(ly - 3.8) + 'c0-2.3 1.8-4 4-4s4 1.7 4 4c0 3-4 6.3-4 6.3s-4-3.3-4-6.3z', fill: 'none', stroke: th.muted, sw: 1.1 });
      T.loc.forEach(function (s, j) { it.push({ t: 'text', x: tx + 12, y: ly + K.lf * j, s: s, size: K.ff, weight: 400, fill: th.muted }); });
    }
    if (T.rep) it.push({ t: 'text', x: CW - 10, y: foot, s: T.rep, size: K.fr, weight: 600, fill: th.muted, anchor: 'end' });
    // Hidden reports, as one count hanging under the card: a click on it shows them.
    if (more) {
      var mt = '+' + more + ' below', mw = Math.ceil((measure || estimate)(mt, 10, 700)) + 18;
      it.push({ t: 'g', k: 'fold:' + p.id, items: [
        { t: 'rect', x: (CW - mw) / 2, y: CH - PILL, w: mw, h: PILL * 2, rx: PILL, fill: col },
        { t: 'text', x: CW / 2, y: CH + 3.5, s: mt, size: 10, weight: 700, fill: pc.inv, anchor: 'middle' }] });
    } else if (open && o.ui) {
      // On the page only: a button on the line down that hides them.
      it.push({ t: 'g', k: 'fold:' + p.id, ui: true, items: [
        { t: 'circle', cx: CW / 2, cy: CH, r: 8, fill: th.panel, stroke: col, sw: 1.4 },
        { t: 'path', d: 'M' + (CW / 2 - 3.5) + ' ' + CH + 'H' + (CW / 2 + 3.5), stroke: col, sw: 1.6, fill: 'none' }] });
    }
    return g;
  }

  /* ── Coordination: elbow lines routed around the cards ──
     Each pair is the cheapest path on a grid drawn through the gaps between the cards (A*),
     from a side of one card to a side of the other. Cards, their pills and the team names are
     walls. A bend costs extra, and so does each stretch run along a reporting line, a box's edge
     or a coordination line already drawn, and each crossing of one, so a line keeps to open
     ground where it can be seen. Shorter pairs go first, and each line drawn is in the way of
     the next. A pair that finds no way round, or comes after the time allowed, takes a
     plain elbow. */
  var RM = 9, BEND = 30;
  function coordRoutes(A, ctx) {
    var hard = [], grid = {}, CELL = 96, stamp = 0, t0 = Date.now(), lim = { l: -36, r: ctx.W + 36, t: ctx.top - 20, b: ctx.H + 36 };
    // A card reaches down to its pill, or to the button on its line down (drawn on the page only, kept clear everywhere).
    function low(i) { return ctx.more[i] || ctx.open[i] ? PILL : 0; }
    Object.keys(ctx.pos).forEach(function (i) { var p = ctx.pos[i]; hard.push({ l: p.x, t: p.y, r: p.x + CW, b: p.y + CH + low(i) }); });
    ctx.labels.forEach(function (L) { hard.push({ l: L.x, t: L.y, r: L.x + L.w, b: L.y + L.h }); });
    function addSoft(s, w, c) {
      var o = { s: s, w: w, c: c, st: 0 };
      for (var gx = Math.floor((Math.min(s[0], s[2]) - 4) / CELL); gx <= Math.floor((Math.max(s[0], s[2]) + 4) / CELL); gx++)
        for (var gy = Math.floor((Math.min(s[1], s[3]) - 4) / CELL); gy <= Math.floor((Math.max(s[1], s[3]) + 4) / CELL); gy++)
          (grid[gx + ',' + gy] = grid[gx + ',' + gy] || []).push(o);
    }
    ctx.segs.forEach(function (s) { addSoft(s, 8, 12); });
    ctx.borders.forEach(function (s) { addSoft(s, 6, 10); });
    // What a straight stretch costs beyond its length.
    function extra(x1, y1, x2, y2) {
      var hz = Math.abs(y1 - y2) < 0.01, lo, hi, cost = 0;
      stamp++;
      for (var gx = Math.floor((x1 - 4) / CELL); gx <= Math.floor((x2 + 4) / CELL); gx++)
        for (var gy = Math.floor((y1 - 4) / CELL); gy <= Math.floor((y2 + 4) / CELL); gy++) {
          var list = grid[gx + ',' + gy];
          if (!list) continue;
          for (var q = 0; q < list.length; q++) {
            var o = list[q], s = o.s;
            if (o.st === stamp) continue;
            o.st = stamp;
            var sh = Math.abs(s[1] - s[3]) < 0.01;
            if (sh === hz) {
              if (hz && Math.abs(s[1] - y1) < 5.5) { lo = Math.max(x1, Math.min(s[0], s[2])); hi = Math.min(x2, Math.max(s[0], s[2])); if (hi > lo) cost += (hi - lo) * o.w; }
              else if (!hz && Math.abs(s[0] - x1) < 5.5) { lo = Math.max(y1, Math.min(s[1], s[3])); hi = Math.min(y2, Math.max(s[1], s[3])); if (hi > lo) cost += (hi - lo) * o.w; }
            } else if (hz) {
              if (s[0] > x1 + 0.5 && s[0] < x2 - 0.5 && y1 > Math.min(s[1], s[3]) + 0.5 && y1 < Math.max(s[1], s[3]) - 0.5) cost += o.c;
            } else if (s[1] > y1 + 0.5 && s[1] < y2 - 0.5 && x1 > Math.min(s[0], s[2]) + 0.5 && x1 < Math.max(s[0], s[2]) - 0.5) cost += o.c;
          }
        }
      return cost;
    }
    // A card's ports: two on the top, two on the bottom, and a side no reporting line uses.
    function ports(i) {
      var p = ctx.pos[i], a = ctx.att[i] || {}, bot = p.y + CH, ob = bot + low(i), out = [];
      [0.3, 0.7].forEach(function (f) {
        out.push({ x: p.x + CW * f, y: p.y, sx: p.x + CW * f, sy: p.y - RM - 1, d: 3 });
        out.push({ x: p.x + CW * f, y: bot, sx: p.x + CW * f, sy: ob + RM + 1, d: 1 });
      });
      if (!a.l) out.push({ x: p.x, y: p.y + CH / 2, sx: p.x - RM - 1, sy: p.y + CH / 2, d: 2 });
      if (!a.r) out.push({ x: p.x + CW, y: p.y + CH / 2, sx: p.x + CW + RM + 1, sy: p.y + CH / 2, d: 0 });
      return out;
    }
    function axis(list, lo, hi) {
      var v = list.filter(function (x) { return x >= lo - 0.01 && x <= hi + 0.01; }).sort(function (a, b) { return a - b; }), out = [];
      v.forEach(function (x) { if (!out.length || x - out[out.length - 1] > 0.5) out.push(x); });
      var full = [];
      out.forEach(function (x, j) { if (j && x - out[j - 1] > 2 * RM + 4) full.push((x + out[j - 1]) / 2); full.push(x); });
      return full;
    }
    function lb(arr, v) { var lo = 0, hi = arr.length; while (lo < hi) { var m = (lo + hi) >> 1; if (arr[m] < v) lo = m + 1; else hi = m; } return lo; }
    function find(S, T, reg) {
      // The region grows until no wall straddles its edge (a line along that edge would run behind it).
      for (var grew = true, pass = 0; grew && pass < 12; pass++) {
        grew = false;
        hard.forEach(function (o) {
          if (!(o.r + RM > reg.l && o.l - RM < reg.r && o.b + RM > reg.t && o.t - RM < reg.b)) return;
          var l = Math.max(lim.l, Math.min(reg.l, o.l - RM - 1)), r = Math.min(lim.r, Math.max(reg.r, o.r + RM + 1)), t = Math.max(lim.t, Math.min(reg.t, o.t - RM - 1)), b = Math.min(lim.b, Math.max(reg.b, o.b + RM + 1));
          if (l < reg.l || r > reg.r || t < reg.t || b > reg.b) { reg = { l: l, r: r, t: t, b: b }; grew = true; }
        });
      }
      var xs = [reg.l, reg.r], ys = [reg.t, reg.b], obs = [];
      hard.forEach(function (o) {
        if (o.r + RM > reg.l && o.l - RM < reg.r && o.b + RM > reg.t && o.t - RM < reg.b) { obs.push(o); xs.push(o.l - RM, o.r + RM); ys.push(o.t - RM, o.b + RM); }
      });
      S.concat(T).forEach(function (p) { xs.push(p.sx); ys.push(p.sy); });
      xs = axis(xs, reg.l, reg.r); ys = axis(ys, reg.t, reg.b);
      var nx = xs.length, ny = ys.length, cx = nx - 1;
      if (nx * ny > 160000) return null;
      var C = new Uint8Array(Math.max(1, (nx - 1) * (ny - 1)));
      obs.forEach(function (o) {
        var i0 = lb(xs, o.l - RM - 0.25), i1 = lb(xs, o.r + RM + 0.26) - 1, j0 = lb(ys, o.t - RM - 0.25), j1 = lb(ys, o.b + RM + 0.26) - 1;
        for (var j = j0; j < j1; j++) for (var i = i0; i < i1; i++) C[j * cx + i] = 1;
      });
      function cov(i, j) { return i >= 0 && j >= 0 && i < nx - 1 && j < ny - 1 && C[j * cx + i] === 1; }
      function free(i, j) { return !(cov(i - 1, j - 1) && cov(i, j - 1) && cov(i - 1, j) && cov(i, j)); }
      function at(arr, v) { var k = lb(arr, v - 0.3); return k < arr.length && Math.abs(arr[k] - v) < 0.3 ? k : -1; }
      var N = nx * ny, g = new Float64Array(N * 4).fill(Infinity), from = new Int32Array(N * 4).fill(-1), shut = new Uint8Array(N * 4);
      var goal = {}, gG = T.map(function () { return Infinity; }), gFrom = T.map(function () { return -1; });
      T.forEach(function (t, k) { var i = at(xs, t.sx), j = at(ys, t.sy); if (i >= 0 && j >= 0 && free(i, j)) (goal[j * nx + i] = goal[j * nx + i] || []).push(k); });
      var hf = [], hs = [];
      function push(f, s) {
        var n = hf.length; hf.push(f); hs.push(s);
        while (n) { var p = (n - 1) >> 1; if (hf[p] <= hf[n]) break; var tf = hf[p]; hf[p] = hf[n]; hf[n] = tf; var ts = hs[p]; hs[p] = hs[n]; hs[n] = ts; n = p; }
      }
      function pop() {
        var top = hs[0], lf = hf.pop(), ls = hs.pop(), n = 0, len = hf.length;
        if (len) {
          hf[0] = lf; hs[0] = ls;
          for (;;) { var a = 2 * n + 1, b = a + 1, m = n; if (a < len && hf[a] < hf[m]) m = a; if (b < len && hf[b] < hf[m]) m = b; if (m === n) break; var tf = hf[m]; hf[m] = hf[n]; hf[n] = tf; var ts = hs[m]; hs[m] = hs[n]; hs[n] = ts; n = m; }
        }
        return top;
      }
      function h(i, j) { var best = Infinity; T.forEach(function (t) { best = Math.min(best, Math.abs(xs[i] - t.sx) + Math.abs(ys[j] - t.sy)); }); return best; }
      S.forEach(function (p) {
        var i = at(xs, p.sx), j = at(ys, p.sy);
        if (i < 0 || j < 0 || !free(i, j)) return;
        var s = (j * nx + i) * 4 + p.d;
        if (RM + 1 < g[s]) { g[s] = RM + 1; from[s] = -2 - S.indexOf(p); push(RM + 1 + h(i, j), s); }
      });
      var DX = [1, 0, -1, 0], DY = [0, 1, 0, -1], GOAL = N * 4, count = 0;
      while (hf.length) {
        var s = pop();
        if (s >= GOAL) { var k = s - GOAL; return walkBack(gFrom[k], T[k]); }
        if (shut[s]) continue;
        shut[s] = 1;
        if (++count > 120000) return null;
        var nd = s >> 2, d = s & 3, i = nd % nx, j = (nd - i) / nx, gs = g[s];
        if (goal[nd]) goal[nd].forEach(function (k) {
          var c = gs + RM + 1 + (d !== (T[k].d + 2) % 4 ? BEND : 0);
          if (c < gG[k]) { gG[k] = c; gFrom[k] = s; push(c, GOAL + k); }
        });
        for (var q = 0; q < 4; q++) {
          if (q === (d + 2) % 4) continue;
          var ni = i + DX[q], nj = j + DY[q];
          if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
          var blocked = q === 0 ? cov(i, j - 1) && cov(i, j) : q === 2 ? cov(i - 1, j - 1) && cov(i - 1, j) : q === 1 ? cov(i - 1, j) && cov(i, j) : cov(i - 1, j - 1) && cov(i, j - 1);
          if (blocked || !free(ni, nj)) continue;
          var x1 = Math.min(xs[i], xs[ni]), x2 = Math.max(xs[i], xs[ni]), y1 = Math.min(ys[j], ys[nj]), y2 = Math.max(ys[j], ys[nj]);
          var ng = gs + (x2 - x1) + (y2 - y1) + extra(x1, y1, x2, y2) + (q !== d ? BEND : 0), ns = (nj * nx + ni) * 4 + q;
          if (ng < g[ns]) { g[ns] = ng; from[ns] = s; push(ng + h(ni, nj), ns); }
        }
      }
      return null;
      function walkBack(s, t) {
        var pts = [[t.x, t.y]];
        while (s >= 0) { var nd2 = s >> 2, ii = nd2 % nx; pts.push([xs[ii], ys[(nd2 - ii) / nx]]); s = from[s]; }
        var st = S[-2 - s];
        pts.push([st.x, st.y]);
        return pts.reverse();
      }
    }
    function simplify(pts) {
      var out = [];
      pts.forEach(function (p) {
        if (out.length && Math.abs(out[out.length - 1][0] - p[0]) < 0.05 && Math.abs(out[out.length - 1][1] - p[1]) < 0.05) return;
        if (out.length >= 2) {
          var a = out[out.length - 2], b = out[out.length - 1];
          if ((Math.abs(a[0] - b[0]) < 0.05 && Math.abs(b[0] - p[0]) < 0.05) || (Math.abs(a[1] - b[1]) < 0.05 && Math.abs(b[1] - p[1]) < 0.05)) { out[out.length - 1] = p; return; }
        }
        out.push(p);
      });
      return out;
    }
    // A plain elbow: down from the upper card, across, into the lower one.
    function plain(a, b) {
      var pa = ctx.pos[a], pb = ctx.pos[b];
      if (pa.y > pb.y) { var t = pa; pa = pb; pb = t; }
      var x1 = pa.x + CW * 0.7, y1 = pa.y + CH, x2 = pb.x + CW * 0.3, y2 = pb.y;
      if (y2 - y1 < 2 * RM) return [[pa.x + CW, pa.y + CH / 2], [(pa.x + CW + pb.x) / 2, pa.y + CH / 2], [(pa.x + CW + pb.x) / 2, pb.y + CH / 2], [pb.x, pb.y + CH / 2]];
      var my = (y1 + y2) / 2;
      return [[x1, y1], [x1, my], [x2, my], [x2, y2]];
    }
    var pairs = A.coords.filter(function (c) { return ctx.pos[c[0]] && ctx.pos[c[1]]; }).map(function (c) {
      var a = ctx.pos[c[0]], b = ctx.pos[c[1]];
      return { a: c[0], b: c[1], d: Math.abs(a.x - b.x) + Math.abs(a.y - b.y) };
    }).sort(function (p, q) { return p.d - q.d; });
    return pairs.map(function (pr) {
      var a = ctx.pos[pr.a], b = ctx.pos[pr.b], pts = null;
      if (Date.now() - t0 < 900) {
        var S = ports(pr.a), T = ports(pr.b), m = 150;
        var reg = { l: Math.max(lim.l, Math.min(a.x, b.x) - m), r: Math.min(lim.r, Math.max(a.x, b.x) + CW + m), t: Math.max(lim.t, Math.min(a.y, b.y) - m), b: Math.min(lim.b, Math.max(a.y, b.y) + CH + m) };
        pts = find(S, T, reg) || find(S, T, lim);
      }
      pts = simplify(pts || plain(pr.a, pr.b));
      for (var k = 1; k < pts.length; k++) addSoft([pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]], 8, 6);
      return { a: pr.a, b: pr.b, pts: pts };
    });
  }
  // A line of straight stretches with its bends rounded.
  function roundPath(pts, r) {
    var d = 'M' + r1(pts[0][0]) + ' ' + r1(pts[0][1]);
    for (var k = 1; k < pts.length - 1; k++) {
      var a = pts[k - 1], p = pts[k], b = pts[k + 1];
      var la = Math.abs(p[0] - a[0]) + Math.abs(p[1] - a[1]), lb2 = Math.abs(b[0] - p[0]) + Math.abs(b[1] - p[1]), rr = Math.min(r, la / 2, lb2 / 2);
      var p1 = [p[0] - Math.sign(p[0] - a[0]) * rr, p[1] - Math.sign(p[1] - a[1]) * rr], p2 = [p[0] + Math.sign(b[0] - p[0]) * rr, p[1] + Math.sign(b[1] - p[1]) * rr];
      d += 'L' + r1(p1[0]) + ' ' + r1(p1[1]) + 'Q' + r1(p[0]) + ' ' + r1(p[1]) + ' ' + r1(p2[0]) + ' ' + r1(p2[1]);
    }
    var e = pts[pts.length - 1];
    return d + 'L' + r1(e[0]) + ' ' + r1(e[1]);
  }

  /* ── Matrix: teams across, roles down (or turned), each person in their cell ── */
  var MCOL = 196, MHEAD = 176, MTOP = 50, CHIP = 36, CGAP = 6, GROUPH = 26;
  function matrix(A, th, o) {
    o = o || {};
    var P = A.m.people, by = o.colour || 'team', keys = colourKeys(A, by), measure = o.measure, turned = o.axis === 'roles', big = th.big;
    var teams = A.teamOrder.slice(), roles = A.roles.slice();
    var named = A.rows.filter(function (r) { return r.on && r.k; }).map(function (r) { return r.i; });
    // Entries with no team or no role still get a place: a last column or row.
    var noTeam = named.some(function (i) { return !key(P[i].team); }), noRole = named.some(function (i) { return !key(P[i].role); });
    if (noTeam) teams.push({ name: 'No team', k: '', listed: true });
    if (noRole) roles.push({ name: 'No role', k: '', group: '', count: 0, listed: true });
    var cols = turned ? roles : teams, rowsL = turned ? teams : roles;
    // Every chip is as tall as the tallest one needs, a long name or title on a second line.
    var S = shows(o), texts = {};
    named.forEach(function (i) { texts[i] = chipText(i, A, th, o, S); });
    CHIP = S.title || S.role ? 36 : S.photo ? 30 : 26;
    named.forEach(function (i) { CHIP = Math.max(CHIP, Math.ceil(texts[i].h)); });
    o = Object.assign({}, o, { texts: texts, S: S });
    function colOf(i) { return key(turned ? P[i].role : P[i].team); }
    function rowOf(i) { return key(turned ? P[i].team : P[i].role); }
    // A heading takes the colour of what it names, when the chart is coloured by that.
    var colBy = turned ? 'role' : 'team', rowBy = turned ? 'team' : 'role';
    function headCol(k, which) { return by === which && k !== '' ? keys.paint(keys.idx(k), th).c : ''; }
    var cell = {};
    named.forEach(function (i) { var c = rowOf(i) + '\u0001' + colOf(i); (cell[c] = cell[c] || []).push(i); });
    Object.keys(cell).forEach(function (c) { cell[c].sort(function (a, b) { return (P[b].lead ? 1 : 0) - (P[a].lead ? 1 : 0) || a - b; }); });
    var items = [], pad = 24, W = pad * 2 + MHEAD + cols.length * MCOL;
    var legH = o.legend === false ? 0 : legend(items, keys, th, pad, pad, W - pad * 2, legendLabel(by), measure);
    W = Math.max(W, legRight + pad);
    var y0 = pad + (legH ? legH + 18 : 0), x0 = pad + MHEAD, fh = big ? 13.5 : 12.5, fc = big ? 11.5 : 10.5;
    var out = [{ t: 'rect', x: 0, y: 0, w: W, h: 0, fill: th.bg, k: 'bg' }].concat(items);
    // Column headings: a long name takes a second line, and every heading grows with it.
    var heads = cols.map(function (c) { return wrap(c.name, MCOL - 20, fh, 700, measure, 3); }), hx = 0;
    heads.forEach(function (l) { hx = Math.max(hx, 15 * (l.length - 1)); });
    var mtop = MTOP + hx;
    cols.forEach(function (c, j) {
      var x = x0 + j * MCOL, count = turned ? c.count : (A.teams.filter(function (t) { return t.k === c.k; })[0] || { count: 0 }).count;
      if (!turned && c.k === '') count = named.filter(function (i) { return !key(P[i].team); }).length;
      var hc = headCol(c.k, colBy), lines = heads[j];
      out.push({ t: 'rect', x: x + 3, y: y0, w: MCOL - 6, h: mtop - 8, rx: 8, fill: th.head });
      if (hc) out.push({ t: 'rect', x: x + 3, y: y0 + mtop - 12, w: MCOL - 6, h: 4, rx: 2, fill: hc });
      lines.forEach(function (s, q) { out.push({ t: 'text', x: x + MCOL / 2, y: y0 + 19 + 15 * q, s: s, size: fh, weight: 700, fill: th.ink, anchor: 'middle', k: q ? '' : (turned ? 'role:' : 'team:') + c.k }); });
      out.push({ t: 'text', x: x + MCOL / 2, y: y0 + 34 + 15 * (lines.length - 1), s: count + (count === 1 ? ' person' : ' people'), size: fc, weight: 400, fill: th.muted, anchor: 'middle' });
    });
    // Per cell: at most o.perCell people in a cell, leaders first, and a count of the rest.
    var cap = o.perCell >= 1 ? Math.floor(o.perCell) : Infinity, hid = 0;
    function slots(n) { return n > cap ? cap + 1 : n; }
    var y = y0 + mtop, lastGroup = null;
    rowsL.forEach(function (r, ri) {
      var g = turned ? null : key(r.group);
      if (!turned && A.groups.length > 1 && g !== lastGroup) {
        out.push({ t: 'text', x: pad + 4, y: y + 17, s: fit(r.group || 'No role group', W - pad * 2, 11, 700, measure).toUpperCase(), size: 11, weight: 700, fill: th.muted, ls: 0.6 });
        out.push({ t: 'path', d: 'M' + pad + ' ' + r1(y + GROUPH - 2) + 'H' + (W - pad), stroke: th.grid, sw: 1, fill: 'none' });
        y += GROUPH;
      }
      lastGroup = g;
      var most = 1;
      cols.forEach(function (c) { most = Math.max(most, slots((cell[r.k + '\u0001' + c.k] || []).length)); });
      var rc = headCol(r.k, rowBy), rl = wrap(r.name, MHEAD - 16 - (rc ? 4 : 0), fh, 700, measure, 3), rx = 15 * (rl.length - 1);
      var h = Math.max(12 + most * (CHIP + CGAP), 54 + rx);
      if (ri % 2) out.push({ t: 'rect', x: pad, y: y, w: W - pad * 2, h: h, fill: th.ink, fo: 0.025 });
      if (rc) out.push({ t: 'rect', x: pad, y: y + 8, w: 3, h: 34 + rx, rx: 1.5, fill: rc });
      rl.forEach(function (s, q) { out.push({ t: 'text', x: pad + 6 + (rc ? 4 : 0), y: y + 22 + 15 * q, s: s, size: fh, weight: 700, fill: th.ink, k: q ? '' : (turned ? 'team:' : 'role:') + r.k }); });
      var count = turned ? (A.teams.filter(function (t) { return t.k === r.k; })[0] || { count: named.filter(function (i) { return !key(P[i].team); }).length }).count : r.k === '' ? named.filter(function (i) { return !key(P[i].role); }).length : r.count;
      out.push({ t: 'text', x: pad + 6 + (rc ? 4 : 0), y: y + 38 + rx, s: count + (count === 1 ? ' person' : ' people'), size: fc, weight: 400, fill: th.muted });
      cols.forEach(function (c, j) {
        var list = cell[r.k + '\u0001' + c.k] || [];
        list.forEach(function (i, q) { if (q < cap) out.push(chip(i, x0 + j * MCOL + 6, y + 6 + q * (CHIP + CGAP), A, keys, th, o)); });
        if (list.length > cap) {
          var left = list.length - cap, cy = y + 6 + cap * (CHIP + CGAP);
          hid += left;
          out.push({ t: 'rect', x: x0 + j * MCOL + 6, y: cy, w: MCOL - 12, h: CHIP, rx: 8, fill: 'none', stroke: th.grid, sw: 1, dash: '4 3' });
          out.push({ t: 'text', x: x0 + j * MCOL + MCOL / 2, y: cy + CHIP / 2 + 4, s: '+' + left + ' more', size: 11, weight: 600, fill: th.muted, anchor: 'middle' });
        }
      });
      y += h;
      out.push({ t: 'path', d: 'M' + pad + ' ' + r1(y) + 'H' + (W - pad), stroke: th.grid, sw: 1, fill: 'none' });
    });
    // Column rules over the rows, drawn under the chips (the chips come after in the list).
    var gridTop = y0 + mtop - 4, rules = [];
    for (var j = 0; j <= cols.length; j++) rules.push({ t: 'path', d: 'M' + (x0 + j * MCOL) + ' ' + gridTop + 'V' + r1(y), stroke: th.grid, sw: 1, fill: 'none' });
    var at = 1 + items.length;
    out.splice.apply(out, [at, 0].concat(rules));
    if (!named.length) { out.push({ t: 'text', x: W / 2, y: y + 30, s: 'Add people with a name, a role and a team to fill the matrix', size: 13, weight: 500, fill: th.muted, anchor: 'middle' }); y += 50; }
    var H = y + pad;
    out[0].h = H;
    return { W: W, H: H, items: out, keys: keys, hidden: hid, font: th.font };
  }
  // A chip's words: the name, then the title (or the role), each on as many lines as it needs, up to three.
  function chipText(i, A, th, o, S) {
    var p = A.m.people[i], measure = o.measure, big = th.big, w = MCOL - 12;
    var tx = S.photo ? 35 : 10, lead = !!p.lead && S.lead, fn = big ? 12.5 : 11.5, ft = big ? 10.5 : 10;
    var T = { tx: tx, fn: fn, ft: ft, lead: lead };
    T.name = wrap(p.name, w - tx - (lead ? 38 : 6), fn, 700, measure, 3);
    T.sub = wrap((S.title && tidy(p.title)) || (S.role ? tidy(p.role) : ''), w - tx - 7, ft, 400, measure, 3);
    T.ys = 15 + 13 * (T.name.length - 1) + 13;
    T.h = (T.sub.length ? T.ys + 12 * (T.sub.length - 1) : T.ys - 13) + 8;
    return T;
  }
  function chip(i, x, y, A, keys, th, o) {
    var p = A.m.people[i], pc = keys.paint(keys.of(i), th), col = pc.c, w = MCOL - 12;
    var S = o.S || shows(o), T = (o.texts && o.texts[i]) || chipText(i, A, th, o, S);
    var g = { t: 'g', k: 'p:' + p.id, x: x, y: y, items: [] }, it = g.items;
    it.push(cardShape(th, w, CHIP, { fill: th.panel, stroke: p.lead ? col : th.grid, sw: p.lead ? 1.4 : 1 }, 8));
    if (th.chipTint) it.push(cardShape(th, w, CHIP, { fill: col, fo: th.chipTint }, 8));
    if (S.photo) it.push(avatar(p, 17, CHIP / 2, 12, 9.5, 3.6, col, pc.inv, o));
    T.name.forEach(function (s, j) { it.push({ t: 'text', x: T.tx, y: 15 + 13 * j, s: s, size: T.fn, weight: 700, fill: th.ink }); });
    T.sub.forEach(function (s, j) { it.push({ t: 'text', x: T.tx, y: T.ys + 12 * j, s: s, size: T.ft, weight: 400, fill: th.muted }); });
    if (T.lead) {
      it.push({ t: 'rect', x: w - 38, y: 5, w: 32, h: 14, rx: 7, fill: col });
      it.push({ t: 'text', x: w - 22, y: 15, s: 'Lead', size: 8.5, weight: 700, fill: pc.inv, anchor: 'middle' });
    }
    return g;
  }

  /* ── Framing an export: a title over the drawing and the watermark under it ── */
  // The page's own buttons (a card's hide-reports button) stay off an export.
  function bare(list) { return list.filter(function (x) { return !x.ui; }).map(function (x) { return x.t === 'g' ? Object.assign({}, x, { items: bare(x.items) }) : x; }); }
  function framed(sc, th, o) {
    var title = tidy(o.title), top = title ? 40 : 0, wm = o.mark ? 26 : 0;
    var W = sc.W, H = sc.H + top + wm, items = [{ t: 'rect', x: 0, y: 0, w: W, h: H, fill: th.bg }];
    if (title) items.push({ t: 'text', x: 24, y: 32, s: title, size: 18, weight: 700, fill: th.ink });
    items.push({ t: 'g', x: 0, y: top, items: bare(sc.items.filter(function (x) { return x.k !== 'bg'; })) });
    if (o.mark) items.push({ t: 'text', x: W - 16, y: H - 10, s: o.mark, size: 10.5, weight: 500, fill: th.ink, op: 0.45, anchor: 'end' });
    return { W: W, H: H, items: items, font: sc.font };
  }

  /* ── Writing a scene: SVG markup ── */
  function esc(s) { return str(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function toSvg(sc, o) {
    o = o || {};
    var clip = 0, defs = [];
    function one(x) {
      var k = (x.k && o.keys !== false ? ' data-k="' + esc(x.k) + '"' : '') + (x.ui ? ' class="oc-ui"' : '');
      if (x.t === 'g') return '<g' + k + (x.x || x.y ? ' transform="translate(' + r1(x.x || 0) + ' ' + r1(x.y || 0) + ')"' : '') + '>' + x.items.map(one).join('') + '</g>';
      var paint = (x.fill != null ? ' fill="' + esc(x.fill) + '"' : '') + (x.fo != null ? ' fill-opacity="' + x.fo + '"' : '') +
        (x.stroke ? ' stroke="' + esc(x.stroke) + '" stroke-width="' + (x.sw || 1) + '"' + (x.so != null ? ' stroke-opacity="' + x.so + '"' : '') : '') + (x.dash ? ' stroke-dasharray="' + x.dash + '"' : '') + (x.op != null ? ' opacity="' + x.op + '"' : '');
      if (x.t === 'rect') return '<rect' + k + ' x="' + r1(x.x) + '" y="' + r1(x.y) + '" width="' + r1(x.w) + '" height="' + r1(x.h) + '"' + (x.rx ? ' rx="' + x.rx + '"' : '') + paint + '/>';
      if (x.t === 'circle') return '<circle' + k + ' cx="' + r1(x.cx) + '" cy="' + r1(x.cy) + '" r="' + x.r + '"' + paint + '/>';
      if (x.t === 'path') return '<path' + k + ' d="' + x.d + '"' + paint + (x.stroke ? ' stroke-linecap="round" stroke-linejoin="round"' : '') + '/>';
      if (x.t === 'text') return '<text' + k + ' x="' + r1(x.x) + '" y="' + r1(x.y) + '" font-size="' + x.size + '" font-weight="' + (x.weight || 400) + '"' +
        (x.anchor ? ' text-anchor="' + x.anchor + '"' : '') + (x.ls ? ' letter-spacing="' + x.ls + '"' : '') + paint + '>' + esc(x.s) + '</text>';
      if (x.t === 'image') {
        if (o.images === false) return '';
        var id = (o.idPrefix || 'oc') + '-c' + (++clip);
        defs.push('<clipPath id="' + id + '"><circle cx="' + r1(x.cx) + '" cy="' + r1(x.cy) + '" r="' + x.r + '"/></clipPath>');
        var href = o.photos && o.photos[x.href] ? o.photos[x.href] : x.href;
        return '<image href="' + esc(href) + '" x="' + r1(x.cx - x.r) + '" y="' + r1(x.cy - x.r) + '" width="' + x.r * 2 + '" height="' + x.r * 2 + '" preserveAspectRatio="xMidYMid slice" clip-path="url(#' + id + ')"/>';
      }
      return '';
    }
    var body = sc.items.map(one).join('');
    var W = r1(sc.W), H = r1(sc.H), size = o.size || 1;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + r1(W * size) + '" height="' + r1(H * size) + '" font-family="' + esc(sc.font || FONT) + '"' + (o.attrs || '') + '>' +
      (o.title ? '<title>' + esc(o.title) + '</title>' : '') + (defs.length ? '<defs>' + defs.join('') + '</defs>' : '') + body + '</svg>';
  }

  /* ── Painting a scene: a canvas, for the PNG (images given already loaded, by address) ── */
  function toCanvas(sc, scale, imgs, doc) {
    var d = doc || global.document, cv = d.createElement('canvas');
    cv.width = Math.ceil(sc.W * scale); cv.height = Math.ceil(sc.H * scale);
    var g = cv.getContext('2d');
    g.scale(scale, scale);
    g.textBaseline = 'alphabetic';
    var font = sc.font || FONT;
    function paint(x) {
      if (x.t === 'g') { g.save(); g.translate(x.x || 0, x.y || 0); x.items.forEach(paint); g.restore(); return; }
      g.save();
      if (x.op != null) g.globalAlpha = x.op;
      if (x.t === 'rect') {
        g.beginPath();
        if (x.rx && g.roundRect) g.roundRect(x.x, x.y, x.w, x.h, x.rx); else g.rect(x.x, x.y, x.w, x.h);
        fillStroke(x);
      } else if (x.t === 'circle') {
        g.beginPath(); g.arc(x.cx, x.cy, x.r, 0, Math.PI * 2); fillStroke(x);
      } else if (x.t === 'path') {
        var p = new Path2D(x.d);
        if (x.fill && x.fill !== 'none') { g.save(); if (x.fo != null) g.globalAlpha *= x.fo; g.fillStyle = x.fill; g.fill(p); g.restore(); }
        if (x.stroke) { g.strokeStyle = x.stroke; g.lineWidth = x.sw || 1; g.lineCap = 'round'; g.lineJoin = 'round'; if (x.dash) g.setLineDash(x.dash.split(' ').map(Number)); if (x.so != null) g.globalAlpha *= x.so; g.stroke(p); }
      } else if (x.t === 'text') {
        g.font = (x.weight || 400) + ' ' + x.size + 'px ' + font;
        g.fillStyle = x.fill;
        g.textAlign = x.anchor === 'middle' ? 'center' : x.anchor === 'end' ? 'right' : 'left';
        if (x.ls && 'letterSpacing' in g) g.letterSpacing = x.ls + 'px';
        g.fillText(x.s, x.x, x.y);
      } else if (x.t === 'image') {
        var im = imgs && imgs[x.href];
        if (im) {
          g.beginPath(); g.arc(x.cx, x.cy, x.r, 0, Math.PI * 2); g.clip();
          var s = Math.max(x.r * 2 / im.width, x.r * 2 / im.height), w = im.width * s, h = im.height * s;
          g.drawImage(im, x.cx - w / 2, x.cy - h / 2, w, h);
        }
      }
      g.restore();
    }
    function fillStroke(x) {
      if (x.fill && x.fill !== 'none') { g.save(); if (x.fo != null) g.globalAlpha *= x.fo; g.fillStyle = x.fill; g.fill(); g.restore(); }
      if (x.stroke) { g.strokeStyle = x.stroke; g.lineWidth = x.sw || 1; if (x.dash) g.setLineDash(x.dash.split(' ').map(Number)); if (x.so != null) g.globalAlpha *= x.so; g.stroke(); }
    }
    sc.items.forEach(paint);
    return cv;
  }
  // Every picture a scene draws, by address.
  function images(sc) {
    var out = {};
    (function walk(list) { list.forEach(function (x) { if (x.t === 'g') walk(x.items); else if (x.t === 'image') out[x.href] = 1; }); })(sc.items);
    return Object.keys(out);
  }

  var OC = {
    FIELDS: FIELDS, SHOW: SHOW, key: key, tidy: tidy, levelOf: levelOf, levelsOf: levelsOf, MAX_LEVEL: MAX_LEVEL, rowsFor: rowsFor, pickLabel: pickLabel, managerChoices: managerChoices, wrap: wrap, splitNames: splitNames, truthy: truthy, uid: uid, blank: blank, person: person, safePhoto: safePhoto,
    hex: hex, clean: clean, filled: filled, addMissing: addMissing, analyse: analyse, colourKeys: colourKeys, initials: initials, fit: fit,
    tree: tree, matrix: matrix, hiddenBelow: hiddenBelow, framed: framed, toSvg: toSvg, toCanvas: toCanvas, images: images,
    look: look, STYLES: STYLES, FONTS: FONTS, BROTOOLS: BROTOOLS, FITS: FITS,
    SIZE: { CW: CW, CH: CH }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = OC;
  else global.OC = OC;
})(typeof window !== 'undefined' ? window : globalThis);
