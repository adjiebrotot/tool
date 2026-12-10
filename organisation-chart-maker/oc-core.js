/* Organisation Chart Maker: the organisation, its checks, its two layouts and their drawing.

   An organisation is three lists, the same three sheets as its workbook (oc-file.js):

     people  a row per entry: { id, name, title, role, team, lead, mgr, coord, photo, loc }
             lead   true for a team leader of that entry's team
             mgr    the line manager's name, a name on another row
             coord  the names this entry coordinates with, separated by semicolons
             A person in two teams, or holding two roles, has a row for each.
     roles   { id, name, group }: the roles people hold, each in a role group
     teams   { id, name }: the teams; their leaders and members come from people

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
      mgr: str(o.mgr), coord: str(o.coord), photo: str(o.photo).trim().slice(0, 200000), loc: str(o.loc) };
  }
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
      m.roles.push(fresh({ id: str(r.id), name: str(r.name), group: str(r.group) }, 'r'));
    });
    (Array.isArray(o.teams) ? o.teams : []).forEach(function (r) {
      if (!r || typeof r !== 'object') { if (typeof r === 'string') r = { name: r }; else return; }
      m.teams.push(fresh({ id: str(r.id), name: str(r.name) }, 't'));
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
      if (rk && !r[rk]) { r[rk] = 1; m.roles.push({ id: uid('r'), name: tidy(p.role), group: '' }); added.roles.push(tidy(p.role)); }
      if (tk && !t[tk]) { t[tk] = 1; m.teams.push({ id: uid('t'), name: tidy(p.team) }); added.teams.push(tidy(p.team)); }
    });
    return added;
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
    m.roles.forEach(function (r, i) {
      var k = key(r.name);
      if (!k) return;
      if (nR[k] > 1) flag('roles', i, 'Role listed twice', 'name');
      if (roleAt[k] == null) roleAt[k] = i;
    });
    m.teams.forEach(function (t, i) {
      var k = key(t.name);
      if (!k) return;
      if (nT[k] > 1) flag('teams', i, 'Team listed twice', 'name');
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
    var seen3 = {};
    P.forEach(function (p, i) {
      if (!A.rows[i].on) return;
      var k = A.rows[i].k;
      if (!k) flag('people', i, 'Name is missing', 'name');
      if (!key(p.role)) flag('people', i, 'Role is missing', 'role');
      else if (roleAt[key(p.role)] == null) flag('people', i, 'Role "' + tidy(p.role) + '" is not on the Roles sheet', 'role');
      if (!key(p.team)) flag('people', i, 'Team is missing', 'team');
      else if (teamAt[key(p.team)] == null) flag('people', i, 'Team "' + tidy(p.team) + '" is not on the Team sheet', 'team');
      var mk = key(p.mgr);
      if (mk) {
        if (k && mk === k) flag('people', i, 'Is their own line manager', 'mgr');
        else if (!A.byName[mk]) flag('people', i, 'Line manager "' + tidy(p.mgr) + '" is not in People', 'mgr');
      }
      splitNames(p.coord).forEach(function (c) {
        if (!A.byName[key(c)]) flag('people', i, 'Coordinates with "' + c + '", who is not in People', 'coord');
      });
      if (str(p.photo).trim() && !safePhoto(p.photo)) flag('people', i, 'Photo is not a web address (https://…) or a picture', 'photo');
      if (k) {
        var three = k + '\u0001' + key(p.role) + '\u0001' + key(p.team);
        if (seen3[three] != null) { flag('people', i, 'Same name, role and team as row ' + (seen3[three] + 1), 'name'); }
        else seen3[three] = i;
      }
    });
    // Who reports to whom: under the manager's entry in the same team, else under their first.
    named.forEach(function (i) {
      var p = P[i], mk = key(p.mgr);
      if (!mk || mk === A.rows[i].k || !A.byName[mk]) return;
      var c = A.byName[mk], tk = key(p.team), at = c[0];
      for (var j = 0; j < c.length; j++) if (key(P[c[j]].team) === tk) { at = c[j]; break; }
      A.parent[i] = at;
    });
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
        var to = A.byName[key(c)];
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

  /* ── Colour: each team, role group or location takes the next colour of the palette ── */
  function colourKeys(A, by) {
    var P = A.m.people, out = [], at = {};
    function add(name) { var k = key(name); if (at[k] != null) return; at[k] = out.length; out.push({ k: k, name: tidy(name) }); }
    if (by === 'team') A.teamOrder.forEach(function (t) { add(t.name); });
    else if (by === 'group') A.groups.forEach(function (g) { add(g.name); });
    else if (by === 'loc') A.rows.forEach(function (r) { if (r.on && r.k) add(P[r.i].loc); });
    return { list: out, of: function (i) {
      if (by === 'none') return -1;
      var v = by === 'team' ? P[i].team : by === 'group' ? A.groupOf(i) : P[i].loc;
      var j = at[key(v)];
      return j == null ? -1 : j;
    } };
  }

  /* ── Text ── */
  var FONT = "'DM Sans', sans-serif";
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
  function initials(name) {
    var w = tidy(name).split(' ').filter(function (x) { return /[\p{L}\p{N}]/u.test(x); });
    if (!w.length) return '?';
    var a = w[0].match(/[\p{L}\p{N}]/u)[0], b = w.length > 1 ? w[w.length - 1].match(/[\p{L}\p{N}]/u)[0] : '';
    return (a + b).toUpperCase();
  }

  /* ── The legend, drawn above either chart ── */
  // Its right edge, for a chart narrower than its key.
  var legRight = 0;
  function legend(items, keys, th, x0, y0, maxW, label, measure) {
    legRight = 0;
    if (!keys.list.length) return 0;
    var x = x0, y = y0 + 12, mw = measure || estimate;
    items.push({ t: 'text', x: x, y: y + 4, s: label, size: 11.5, weight: 700, fill: th.muted });
    x += mw(label, 11.5, 700) + 12;
    keys.list.forEach(function (k, j) {
      var name = k.name || 'None', w = 16 + Math.min(mw(name, 11.5, 500), 180) + 16;
      if (x + w > x0 + maxW && x > x0 + 120) { x = x0 + mw(label, 11.5, 700) + 12; y += 20; }
      items.push({ t: 'rect', x: x, y: y - 5, w: 10, h: 10, rx: 3, fill: th.pal[j % th.pal.length] });
      items.push({ t: 'text', x: x + 15, y: y + 4, s: fit(name, 180, 11.5, 500, measure), size: 11.5, weight: 500, fill: th.ink });
      legRight = Math.max(legRight, x + w - 16);
      x += w;
    });
    return y + 14 - y0;
  }

  /* ── Hierarchy: a tree of cards, each reporting to its line manager ── */
  var CW = 212, CH = 84, HG = 22, VG = 46, TICK = 14, ROWG = 12;
  function tree(A, th, o) {
    o = o || {};
    var P = A.m.people, keys = colourKeys(A, o.colour || 'team'), measure = o.measure;
    var lay = {};
    // Levels: the top o.levels levels are drawn, and everyone below a card at the last level is counted on it.
    var levels = o.levels >= 1 ? Math.floor(o.levels) : Infinity, depth = {}, more = {};
    function shown(i) { return depth[i] < levels ? A.kids[i] : []; }
    function below(i) { var n = 0; A.kids[i].forEach(function (k) { n += 1 + below(k); }); return n; }
    // Each subtree's extent left and right of its card's centre, and its height.
    function measureSub(i, d) {
      depth[i] = d || 1;
      if (depth[i] >= levels && A.kids[i].length) more[i] = below(i);
      var kids = shown(i), L = { mode: 'leaf', l: -CW / 2, r: CW / 2, h: CH, kx: [], ky: [] };
      lay[i] = L;
      if (!kids.length) return L;
      kids.forEach(function (k) { depth[k] = depth[i] + 1; });
      var leaves = kids.every(function (k) { return !shown(k).length; });
      if (o.stack !== false && leaves && kids.length >= 2) {
        if (kids.length <= 4) {
          L.mode = 'col';
          var spine = -CW / 2 + TICK, cx = spine + TICK + CW / 2;
          kids.forEach(function (k, j) { measureSub(k, depth[i] + 1); L.kx.push(cx); L.ky.push(CH + VG * 0.55 + j * (CH + ROWG)); });
          L.spine = spine; L.r = cx + CW / 2;
        } else {
          L.mode = 'two';
          var half = TICK + CW / 2;
          kids.forEach(function (k, j) { measureSub(k, depth[i] + 1); L.kx.push(j % 2 ? half : -half); L.ky.push(CH + VG * 0.55 + Math.floor(j / 2) * (CH + ROWG)); });
          L.spine = 0; L.l = -half - CW / 2; L.r = half + CW / 2;
        }
        L.h = L.ky[L.ky.length - 1] + CH;
        return L;
      }
      L.mode = 'row';
      var subs = kids.map(function (k) { return measureSub(k, depth[i] + 1); }), x = 0, cxs = [];
      subs.forEach(function (s, j) { if (j) x += HG; cxs.push(x - s.l); x += s.r - s.l; });
      var mid = (cxs[0] + cxs[cxs.length - 1]) / 2, l = -CW / 2, r = CW / 2, h = 0;
      cxs.forEach(function (c, j) { var cx = c - mid; L.kx.push(cx); L.ky.push(CH + VG); l = Math.min(l, cx + subs[j].l); r = Math.max(r, cx + subs[j].r); h = Math.max(h, subs[j].h); });
      L.l = l; L.r = r; L.h = CH + VG + h;
      return L;
    }
    var roots = A.roots, pos = {}, links = [], x = 0, H = 0;
    var subs = roots.map(function (r) { return measureSub(r, 1); });
    function place(i, cx, top) {
      pos[i] = { x: cx - CW / 2, y: top, cx: cx };
      var L = lay[i], kids = shown(i);
      kids.forEach(function (k, j) { place(k, cx + L.kx[j], top + L.ky[j]); });
      if (!kids.length) return;
      var bot = top + CH;
      if (L.mode === 'row') {
        var bus = bot + VG / 2, a = cx + L.kx[0], b = cx + L.kx[L.kx.length - 1];
        var d = 'M' + r1(cx) + ' ' + r1(bot) + 'V' + r1(bus);
        if (kids.length > 1 || Math.abs(a - cx) > 0.5) d += 'M' + r1(Math.min(a, cx)) + ' ' + r1(bus) + 'H' + r1(Math.max(b, cx));
        kids.forEach(function (k, j) { d += 'M' + r1(cx + L.kx[j]) + ' ' + r1(bus) + 'V' + r1(top + L.ky[j]); });
        links.push(d);
      } else {
        var sx = cx + L.spine, lastY = top + L.ky[L.ky.length - 1] + CH / 2;
        var dd = 'M' + r1(sx) + ' ' + r1(bot) + 'V' + r1(lastY);
        kids.forEach(function (k, j) {
          var ky = top + L.ky[j] + CH / 2, kx = cx + L.kx[j];
          dd += 'M' + r1(sx) + ' ' + r1(ky) + 'H' + r1(kx > sx ? kx - CW / 2 : kx + CW / 2);
        });
        links.push(dd);
      }
    }
    var items = [], pad = 24, top0 = pad;
    var treeW = 0; subs.forEach(function (s, j) { treeW += (j ? HG * 2 : 0) + s.r - s.l; });
    var legH = o.legend === false ? 0 : legend(items, keys, th, pad, pad, Math.max(600, treeW), legendLabel(o.colour), measure);
    if (legH) top0 = pad + legH + 18;
    // A tree narrower than its key sits in the middle under it.
    var W = Math.max(pad * 2 + treeW, 320, legRight + pad), x0 = (W - treeW) / 2;
    subs.forEach(function (s, j) {
      if (j) x += HG * 2;
      place(roots[j], x0 + x - s.l, top0);
      x += s.r - s.l;
      H = Math.max(H, s.h);
    });
    var Hall = roots.length ? top0 + H + pad : top0 + pad;
    var out = [{ t: 'rect', x: 0, y: 0, w: W, h: Hall, fill: th.bg, k: 'bg' }].concat(items);
    // Coordination first, under the reporting lines and the cards.
    if (o.coord !== false) A.coords.forEach(function (c) {
      var a = pos[c[0]], b = pos[c[1]];
      if (!a || !b) return;
      var ax = a.cx, ay = a.y + CH / 2, bx = b.cx, by = b.y + CH / 2;
      var dy = Math.abs(ay - by) < 1 ? -Math.max(40, Math.abs(ax - bx) * 0.18) : 0;
      var d = 'M' + r1(ax) + ' ' + r1(ay) + 'C' + r1(ax) + ' ' + r1(ay + dy + (by - ay) * 0.45) + ' ' + r1(bx) + ' ' + r1(by + dy - (by - ay) * 0.45) + ' ' + r1(bx) + ' ' + r1(by);
      out.push({ t: 'path', d: d, stroke: th.coord, sw: 1.4, dash: '5 4', op: 0.8, fill: 'none', k: 'coord:' + P[c[0]].id + ':' + P[c[1]].id });
    });
    links.forEach(function (d) { out.push({ t: 'path', d: d, stroke: th.line, sw: 1.5, fill: 'none' }); });
    Object.keys(pos).forEach(function (i) { out.push(card(+i, pos[i], A, keys, th, o, more[i])); });
    if (!roots.length) out.push({ t: 'text', x: W / 2, y: top0 + 30, s: 'Add people with a name to draw the chart', size: 13, weight: 500, fill: th.muted, anchor: 'middle' });
    var hid = 0; Object.keys(more).forEach(function (i) { hid += more[i]; });
    return { W: W, H: Hall, items: out, pos: pos, keys: keys, hidden: hid };
  }
  function legendLabel(by) { return by === 'group' ? 'Role group' : by === 'loc' ? 'Location' : 'Team'; }
  function r1(v) { return Math.round(v * 10) / 10; }
  function card(i, at, A, keys, th, o, more) {
    var p = A.m.people[i], ci = keys.of(i), col = ci < 0 ? th.muted : th.pal[ci % th.pal.length], measure = o.measure;
    var g = { t: 'g', k: 'p:' + p.id, x: at.x, y: at.y, items: [] }, it = g.items;
    it.push({ t: 'rect', x: 0, y: 0, w: CW, h: CH, rx: 10, fill: th.panel, stroke: col, sw: 1.5 });
    it.push({ t: 'rect', x: 0, y: 0, w: CW, h: CH, rx: 10, fill: col, fo: 0.08 });
    var ax = 30, ay = CH / 2, r = 20;
    it.push({ t: 'circle', cx: ax, cy: ay, r: r, fill: col });
    it.push({ t: 'text', x: ax, y: ay + 4.5, s: initials(p.name), size: 13, weight: 700, fill: th.inv, anchor: 'middle' });
    var ph = safePhoto(p.photo);
    if (ph && o.photos !== false) it.push({ t: 'image', href: ph, cx: ax, cy: ay, r: r });
    var tx = 60, tw = CW - tx - 10, lead = !!p.lead;
    var nameW = lead ? tw - 38 : tw;
    it.push({ t: 'text', x: tx, y: 23, s: fit(p.name, nameW, 13, 700, measure), size: 13, weight: 700, fill: th.ink });
    if (lead) {
      it.push({ t: 'rect', x: CW - 44, y: 11, w: 36, h: 16, rx: 8, fill: col });
      it.push({ t: 'text', x: CW - 26, y: 22.5, s: 'Lead', size: 9.5, weight: 700, fill: th.inv, anchor: 'middle' });
    }
    it.push({ t: 'text', x: tx, y: 40, s: fit(p.title || p.role, tw, 11.5, 400, measure), size: 11.5, weight: 400, fill: th.muted });
    var team = tidy(p.team), role = tidy(p.role), line3 = p.title && role ? role + (team ? ' · ' + team : '') : team;
    it.push({ t: 'text', x: tx, y: 57, s: fit(line3, tw, 11, 600, measure), size: 11, weight: 600, fill: th.ink, op: 0.82 });
    if (tidy(p.loc)) {
      it.push({ t: 'path', d: 'M' + tx + ' 70.2c0-2.3 1.8-4 4-4s4 1.7 4 4c0 3-4 6.3-4 6.3s-4-3.3-4-6.3z', fill: 'none', stroke: th.muted, sw: 1.1 });
      it.push({ t: 'text', x: tx + 11, y: 74, s: fit(p.loc, tw - 11, 10.5, 400, measure), size: 10.5, weight: 400, fill: th.muted });
    }
    var reports = A.kids[i].length;
    if (reports) it.push({ t: 'text', x: CW - 10, y: 74, s: reports + (reports === 1 ? ' report' : ' reports'), size: 10, weight: 600, fill: th.muted, anchor: 'end' });
    // Everyone below a card at the last level drawn, as one count hanging under it.
    if (more) {
      var mt = '+' + more + ' below', mw = Math.ceil((measure || estimate)(mt, 10, 700)) + 18;
      it.push({ t: 'rect', x: (CW - mw) / 2, y: CH - 8, w: mw, h: 16, rx: 8, fill: col });
      it.push({ t: 'text', x: CW / 2, y: CH + 3.5, s: mt, size: 10, weight: 700, fill: th.inv, anchor: 'middle' });
    }
    return g;
  }

  /* ── Matrix: teams across, roles down (or turned), each person in their cell ── */
  var MCOL = 196, MHEAD = 176, MTOP = 50, CHIP = 36, CGAP = 6, GROUPH = 26;
  function matrix(A, th, o) {
    o = o || {};
    var P = A.m.people, keys = colourKeys(A, o.colour || 'team'), measure = o.measure, turned = o.axis === 'roles';
    var teams = A.teamOrder.slice(), roles = A.roles.slice();
    var named = A.rows.filter(function (r) { return r.on && r.k; }).map(function (r) { return r.i; });
    // Entries with no team or no role still get a place: a last column or row.
    var noTeam = named.some(function (i) { return !key(P[i].team); }), noRole = named.some(function (i) { return !key(P[i].role); });
    if (noTeam) teams.push({ name: 'No team', k: '', listed: true });
    if (noRole) roles.push({ name: 'No role', k: '', group: '', count: 0, listed: true });
    var cols = turned ? roles : teams, rowsL = turned ? teams : roles;
    function colOf(i) { return key(turned ? P[i].role : P[i].team); }
    function rowOf(i) { return key(turned ? P[i].team : P[i].role); }
    var cell = {};
    named.forEach(function (i) { var c = rowOf(i) + '\u0001' + colOf(i); (cell[c] = cell[c] || []).push(i); });
    Object.keys(cell).forEach(function (c) { cell[c].sort(function (a, b) { return (P[b].lead ? 1 : 0) - (P[a].lead ? 1 : 0) || a - b; }); });
    var items = [], pad = 24, W = pad * 2 + MHEAD + cols.length * MCOL;
    var legH = o.legend === false ? 0 : legend(items, keys, th, pad, pad, W - pad * 2, legendLabel(o.colour), measure);
    W = Math.max(W, legRight + pad);
    var y0 = pad + (legH ? legH + 18 : 0), x0 = pad + MHEAD;
    var out = [{ t: 'rect', x: 0, y: 0, w: W, h: 0, fill: th.bg, k: 'bg' }].concat(items);
    // Column headings.
    cols.forEach(function (c, j) {
      var x = x0 + j * MCOL, count = turned ? c.count : (A.teams.filter(function (t) { return t.k === c.k; })[0] || { count: 0 }).count;
      if (!turned && c.k === '') count = named.filter(function (i) { return !key(P[i].team); }).length;
      var ci = !turned && (o.colour || 'team') === 'team' ? keys.of(firstIn(c.k, 'team')) : -1;
      out.push({ t: 'rect', x: x + 3, y: y0, w: MCOL - 6, h: MTOP - 8, rx: 8, fill: th.head });
      if (ci >= 0) out.push({ t: 'rect', x: x + 3, y: y0 + MTOP - 12, w: MCOL - 6, h: 4, rx: 2, fill: th.pal[ci % th.pal.length] });
      out.push({ t: 'text', x: x + MCOL / 2, y: y0 + 19, s: fit(c.name, MCOL - 20, 12.5, 700, measure), size: 12.5, weight: 700, fill: th.ink, anchor: 'middle', k: (turned ? 'role:' : 'team:') + c.k });
      out.push({ t: 'text', x: x + MCOL / 2, y: y0 + 34, s: count + (count === 1 ? ' person' : ' people'), size: 10.5, weight: 400, fill: th.muted, anchor: 'middle' });
    });
    function firstIn(k, f) { for (var q = 0; q < named.length; q++) if (key(P[named[q]][f]) === k) return named[q]; return -1; }
    // Per cell: at most o.perCell people in a cell, leaders first, and a count of the rest.
    var cap = o.perCell >= 1 ? Math.floor(o.perCell) : Infinity, hid = 0;
    function slots(n) { return n > cap ? cap + 1 : n; }
    var y = y0 + MTOP, lastGroup = null, bands = [];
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
      var h = 12 + most * (CHIP + CGAP);
      bands.push({ y: y, h: h, odd: ri % 2 });
      if (ri % 2) out.push({ t: 'rect', x: pad, y: y, w: W - pad * 2, h: h, fill: th.ink, fo: 0.025 });
      out.push({ t: 'text', x: pad + 6, y: y + 22, s: fit(r.name, MHEAD - 16, 12.5, 700, measure), size: 12.5, weight: 700, fill: th.ink, k: (turned ? 'team:' : 'role:') + r.k });
      var count = turned ? (A.teams.filter(function (t) { return t.k === r.k; })[0] || { count: named.filter(function (i) { return !key(P[i].team); }).length }).count : r.k === '' ? named.filter(function (i) { return !key(P[i].role); }).length : r.count;
      out.push({ t: 'text', x: pad + 6, y: y + 38, s: count + (count === 1 ? ' person' : ' people'), size: 10.5, weight: 400, fill: th.muted });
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
    var gridTop = y0 + MTOP - 4, rules = [];
    for (var j = 0; j <= cols.length; j++) rules.push({ t: 'path', d: 'M' + (x0 + j * MCOL) + ' ' + gridTop + 'V' + r1(y), stroke: th.grid, sw: 1, fill: 'none' });
    var at = 1 + items.length;
    out.splice.apply(out, [at, 0].concat(rules));
    if (!named.length) { out.push({ t: 'text', x: W / 2, y: y + 30, s: 'Add people with a name, a role and a team to fill the matrix', size: 13, weight: 500, fill: th.muted, anchor: 'middle' }); y += 50; }
    var H = y + pad;
    out[0].h = H;
    return { W: W, H: H, items: out, keys: keys, hidden: hid };
  }
  function chip(i, x, y, A, keys, th, o) {
    var p = A.m.people[i], ci = keys.of(i), col = ci < 0 ? th.muted : th.pal[ci % th.pal.length], w = MCOL - 12, measure = o.measure;
    var g = { t: 'g', k: 'p:' + p.id, x: x, y: y, items: [] }, it = g.items;
    it.push({ t: 'rect', x: 0, y: 0, w: w, h: CHIP, rx: 8, fill: th.panel, stroke: p.lead ? col : th.grid, sw: p.lead ? 1.4 : 1 });
    it.push({ t: 'circle', cx: 17, cy: CHIP / 2, r: 12, fill: col });
    it.push({ t: 'text', x: 17, y: CHIP / 2 + 3.6, s: initials(p.name), size: 9.5, weight: 700, fill: th.inv, anchor: 'middle' });
    var ph = safePhoto(p.photo);
    if (ph && o.photos !== false) it.push({ t: 'image', href: ph, cx: 17, cy: CHIP / 2, r: 12 });
    var tw = w - 36 - (p.lead ? 36 : 6);
    it.push({ t: 'text', x: 35, y: 15, s: fit(p.name, tw, 11.5, 700, measure), size: 11.5, weight: 700, fill: th.ink });
    it.push({ t: 'text', x: 35, y: 28, s: fit(p.title || p.role, w - 42, 10, 400, measure), size: 10, weight: 400, fill: th.muted });
    if (p.lead) {
      it.push({ t: 'rect', x: w - 38, y: 5, w: 32, h: 14, rx: 7, fill: col });
      it.push({ t: 'text', x: w - 22, y: 15, s: 'Lead', size: 8.5, weight: 700, fill: th.inv, anchor: 'middle' });
    }
    return g;
  }

  /* ── Framing an export: a title over the drawing and the watermark under it ── */
  function framed(sc, th, o) {
    var title = tidy(o.title), top = title ? 40 : 0, wm = o.mark ? 26 : 0;
    var W = sc.W, H = sc.H + top + wm, items = [{ t: 'rect', x: 0, y: 0, w: W, h: H, fill: th.bg }];
    if (title) items.push({ t: 'text', x: 24, y: 32, s: title, size: 18, weight: 700, fill: th.ink });
    items.push({ t: 'g', x: 0, y: top, items: sc.items.filter(function (x) { return x.k !== 'bg'; }) });
    if (o.mark) items.push({ t: 'text', x: W - 16, y: H - 10, s: o.mark, size: 10.5, weight: 500, fill: th.ink, op: 0.45, anchor: 'end' });
    return { W: W, H: H, items: items };
  }

  /* ── Writing a scene: SVG markup ── */
  function esc(s) { return str(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function toSvg(sc, o) {
    o = o || {};
    var clip = 0, defs = [];
    function one(x) {
      var k = x.k && o.keys !== false ? ' data-k="' + esc(x.k) + '"' : '';
      if (x.t === 'g') return '<g' + k + (x.x || x.y ? ' transform="translate(' + r1(x.x || 0) + ' ' + r1(x.y || 0) + ')"' : '') + '>' + x.items.map(one).join('') + '</g>';
      var paint = (x.fill != null ? ' fill="' + esc(x.fill) + '"' : '') + (x.fo != null ? ' fill-opacity="' + x.fo + '"' : '') +
        (x.stroke ? ' stroke="' + esc(x.stroke) + '" stroke-width="' + (x.sw || 1) + '"' : '') + (x.dash ? ' stroke-dasharray="' + x.dash + '"' : '') + (x.op != null ? ' opacity="' + x.op + '"' : '');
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
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + r1(W * size) + '" height="' + r1(H * size) + '" font-family="' + esc(FONT) + '"' + (o.attrs || '') + '>' +
      (o.title ? '<title>' + esc(o.title) + '</title>' : '') + (defs.length ? '<defs>' + defs.join('') + '</defs>' : '') + body + '</svg>';
  }

  /* ── Painting a scene: a canvas, for the PNG (images given already loaded, by address) ── */
  function toCanvas(sc, scale, imgs, doc) {
    var d = doc || global.document, cv = d.createElement('canvas');
    cv.width = Math.ceil(sc.W * scale); cv.height = Math.ceil(sc.H * scale);
    var g = cv.getContext('2d');
    g.scale(scale, scale);
    g.textBaseline = 'alphabetic';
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
        if (x.fill && x.fill !== 'none') { g.fillStyle = x.fill; g.fill(p); }
        if (x.stroke) { g.strokeStyle = x.stroke; g.lineWidth = x.sw || 1; g.lineCap = 'round'; g.lineJoin = 'round'; if (x.dash) g.setLineDash(x.dash.split(' ').map(Number)); g.stroke(p); }
      } else if (x.t === 'text') {
        g.font = (x.weight || 400) + ' ' + x.size + 'px ' + FONT;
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
      if (x.stroke) { g.strokeStyle = x.stroke; g.lineWidth = x.sw || 1; if (x.dash) g.setLineDash(x.dash.split(' ').map(Number)); g.stroke(); }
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
    FIELDS: FIELDS, key: key, tidy: tidy, splitNames: splitNames, truthy: truthy, uid: uid, blank: blank, person: person, safePhoto: safePhoto,
    clean: clean, filled: filled, addMissing: addMissing, analyse: analyse, colourKeys: colourKeys, initials: initials, fit: fit,
    tree: tree, matrix: matrix, framed: framed, toSvg: toSvg, toCanvas: toCanvas, images: images,
    SIZE: { CW: CW, CH: CH }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = OC;
  else global.OC = OC;
})(typeof window !== 'undefined' ? window : globalThis);
