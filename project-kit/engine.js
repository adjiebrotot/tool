/* Project scheduling engine, shared by the Gantt Chart Maker, the Project
   Schedule Network Diagram Maker and the S-Curve Generator.

   Pure functions, no page: the pages, the file reader and the audit
   (_audit/run.mjs) all call the same code. Loaded in the browser as
   window.PSched, and in Node through module.exports.

   ── Days ──────────────────────────────────────────────────────────────────
   A date is a whole day number: days since 1 January 1970 (UTC), so there is
   no time zone and no daylight saving in the maths. A duration is a count of
   working days: every day in Calendar days, the days that are not weekend
   or holiday in Business days (see calendar()). Weekly and monthly views
   only change how the result is drawn, never what is stored.

   The schedule works on day BOUNDARIES. An activity that starts on working
   day s and lasts d working days runs from boundary s (the morning of day s)
   to boundary s + d (the morning after its last day). So its early start
   ES = s, its early finish EF = s + d, and the finish date a reader sees is
   the last working day before EF. A milestone lasts 0 days and sits on one
   boundary: it reads as the day before when it follows a task's finish (it
   happens at the end of that day), or a milestone that reads so, and as the
   day itself otherwise; never before the project start.

   ── Links (precedence) ────────────────────────────────────────────────────
   lag L in working days, negative for a lead:
     FS  successor ES >= predecessor EF + L
     SS  successor ES >= predecessor ES + L
     FF  successor EF >= predecessor EF + L
     SF  successor EF >= predecessor ES + L
   A link to or from a phase (a row with rows under it) stands for its
   activities: FS and FF from a phase wait for every activity in it, and FS
   and SS into a phase hold back every activity in it. SS and SF from a
   phase, and FF and SF into one, are refused: a phase's start is the first
   of its activities' starts, which a link cannot wait on.

   ── Critical path method (CPM) ────────────────────────────────────────────
   A task with no predecessor starts on the project start. Forward pass in
   topological order gives ES and EF; the project finishes at the latest EF.
   Backward pass from there gives LF (capped by any deadline) and LS = LF - d.
   Total float = LS - ES; an activity is critical when its total float is 0
   or less (less only when a deadline is missed). Free float is the slack
   before the earliest successor link binds.

   ── What a reader enters ──────────────────────────────────────────────────
   The plan: Duration, Milestone, Deadline, Predecessors and Resources; no
   dates, so the plan is only ever its logic. Deadline is the target, never
   a date the task is planned on: it caps the backward pass, so a task that
   runs past it is late by the days it does and its float goes negative.
   The actuals: Actual start, Actual finish, % complete and the Actual
   resources, true at the end of the status date (today when blank).      */
(function (global) {
  'use strict';

  var MS_DAY = 86400000;
  var MAX_SPAN = 36600;          // 100 years of days: past that a date is a typo
  var TYPES = ['FS', 'SS', 'FF', 'SF'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS_LC = MONTHS.map(function (m) { return m.toLowerCase(); });
  var MONTH_RE = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?$/i;

  /* ══ Dates ══════════════════════════════════════════════════════════════ */
  function dayOf(y, m, d) {                       // m is 1-12
    var t = Date.UTC(y, m - 1, d);
    var back = new Date(t);
    if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return null;
    return Math.round(t / MS_DAY);
  }
  function ymd(day) {
    var dt = new Date(day * MS_DAY);
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate(), w: dt.getUTCDay() };
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(day) {
    if (day == null || !isFinite(day)) return '';
    var p = ymd(day);
    return p.y + '-' + pad(p.m) + '-' + pad(p.d);
  }
  // "3 Mar 2027"; short: "3 Mar"
  function fmt(day, short) {
    if (day == null || !isFinite(day)) return '';
    var p = ymd(day);
    return p.d + ' ' + MONTHS[p.m - 1] + (short ? '' : ' ' + p.y);
  }
  function today() {
    var n = new Date();
    return dayOf(n.getFullYear(), n.getMonth() + 1, n.getDate());
  }
  // Days since 1899-12-30, the day Excel counts its serial dates from.
  var EXCEL_EPOCH = -25569;
  function fromExcelSerial(n) { return Math.floor(n) + EXCEL_EPOCH; }

  /* Reads what a person types: 2027-03-04, 4/3/2027 (day first, as in most of
     the world; 3/14/2027 is read month first because 14 cannot be a month),
     4-3-2027, 4 Mar 2027, Mar 4 2027, 4 March, March 4 (this year), or a Date.
     Returns a day number, or null. opts.serial accepts an Excel serial. */
  function parseDate(v, opts) {
    if (v == null) return null;
    if (v instanceof Date) {
      if (isNaN(v.getTime())) return null;
      // A spreadsheet date arrives as local midnight: read its calendar day.
      return dayOf(v.getFullYear(), v.getMonth() + 1, v.getDate());
    }
    if (typeof v === 'number') {
      if (opts && opts.serial && v > 1 && v < 200000) return fromExcelSerial(v);
      return null;
    }
    var s = String(v).trim().replace(/,/g, ' ').replace(/\s+/g, ' ');
    if (!s) return null;
    var m;
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(s))) return dayOf(+m[1], +m[2], +m[3]);
    if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(s))) {
      var a = +m[1], b = +m[2], y = +m[3];
      if (y < 100) y += 2000;
      if (b > 12 && a <= 12) return dayOf(y, a, b);     // 3/14/2027
      return dayOf(y, b, a);
    }
    if (opts && opts.serial && /^\d{5}(\.\d+)?$/.test(s)) return fromExcelSerial(parseFloat(s));
    var parts = s.split(' '), yr = null, mo = null, dd = null;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (MONTH_RE.test(p)) { if (mo != null) return null; mo = MONTHS_LC.indexOf(p.slice(0, 3).toLowerCase()) + 1; }
      else if (/^\d{4}$/.test(p)) { if (yr != null) return null; yr = +p; }
      else if (/^\d{1,2}(st|nd|rd|th)?$/i.test(p)) { if (dd != null) return null; dd = parseInt(p, 10); }
      else return null;
    }
    if (!mo || !dd) return null;
    if (yr == null) yr = (opts && opts.year) || new Date().getFullYear();
    return dayOf(yr, mo, dd);
  }

  /* ══ Numbers ════════════════════════════════════════════════════════════ */
  // A whole number of days, or null when blank. NaN marks something unreadable.
  function parseDays(v) {
    if (v == null) return null;
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = String(v).trim().replace(/,/g, '');
    if (!s) return null;
    var m = /^(-?\d+(?:\.\d+)?)\s*(d|day|days|w|wk|wks|week|weeks)?$/i.exec(s);
    if (!m) return NaN;
    var n = parseFloat(m[1]);
    if (m[2] && /^w/i.test(m[2])) n *= 7;
    return n;
  }
  function parseAmount(v) {
    if (v == null) return null;
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = String(v).trim().replace(/[,\s]/g, '').replace(/^(?:[$€£¥₹₩₱฿]|Rp|RM|[A-Z]{0,3}\$)/i, '');
    if (!s) return null;
    var m = /^(-?\d+(?:\.\d+)?)(k|m)?$/i.exec(s);
    if (!m) return NaN;
    var n = parseFloat(m[1]);
    if (m[2]) n *= /k/i.test(m[2]) ? 1e3 : 1e6;
    return n;
  }
  // A percent complete: 45, "45" or "45%", null when blank. NaN marks something unreadable.
  function parsePct(v) {
    if (v == null) return null;
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = String(v).trim().replace(/,/g, '').replace(/\s*%$/, '');
    if (!s) return null;
    return /^-?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
  }

  /* ══ The outline (WBS) ══════════════════════════════════════════════════
     rows are in outline order, each with a level (0 = top). A row's parent is
     the nearest row above it one level up; a row with rows under it is a
     phase (a summary), the others are activities. Levels are repaired so
     none jumps more than one deeper than the row above. */
  function outline(rows) {
    var n = rows.length, lv = [], code = [], parent = [], kids = [], counters = [], stack = [];
    for (var i = 0; i < n; i++) {
      var want = Math.max(0, Math.floor(+rows[i].lvl || 0));
      var max = i === 0 ? 0 : lv[i - 1] + 1;
      var l = Math.min(want, max);
      lv.push(l);
      counters = counters.slice(0, l + 1);
      counters[l] = (counters[l] || 0) + 1;
      code.push(counters.join('.'));
      stack = stack.slice(0, l);
      parent.push(l > 0 ? stack[l - 1] : -1);
      stack[l] = i;
      kids.push([]);
      if (l > 0) kids[stack[l - 1]].push(i);
    }
    var isParent = kids.map(function (k) { return k.length > 0; });
    // Every activity under a row, at any depth.
    var leaves = [];
    for (var j = n - 1; j >= 0; j--) {
      if (!isParent[j]) { leaves[j] = [j]; continue; }
      var acc = [];
      kids[j].forEach(function (k) { acc = acc.concat(leaves[k]); });
      leaves[j] = acc;
    }
    return { level: lv, code: code, parent: parent, kids: kids, isParent: isParent, leaves: leaves };
  }

  /* ══ Link text ══════════════════════════════════════════════════════════
     "1.2, 2FS+3, 3.1 SS-2d, 4FF+1w": a WBS code, an optional type (FS when
     left out) and an optional lag (+) or lead (-) in days or weeks. */
  var LINK_RE = /^([0-9]+(?:\.[0-9]+)*)\s*(FS|SS|FF|SF)?\s*(?:([+-])\s*(\d+(?:\.\d+)?)\s*(d|day|days|w|wk|wks|week|weeks)?)?$/i;
  function parseLinkText(text) {
    var out = [], errs = [];
    String(text == null ? '' : text).split(/[,;]+/).forEach(function (tok) {
      var t = tok.trim();
      if (!t) return;
      var m = LINK_RE.exec(t);
      if (!m) { errs.push('"' + t + '" is not a link. Write a WBS code, then FS, SS, FF or SF, then a lag such as +2 (e.g. 1.2FS+2).'); return; }
      var lag = m[4] ? parseFloat(m[4]) * (m[5] && /^w/i.test(m[5]) ? 7 : 1) : 0;
      if (Math.round(lag) !== lag) { errs.push('"' + t + '": a lag is a whole number of days.'); return; }
      out.push({ code: m[1], type: (m[2] || 'FS').toUpperCase(), lag: m[3] === '-' ? -lag : lag, text: t });
    });
    return { links: out, errors: errs };
  }
  function linkLabel(type, lag) {
    var s = type === 'FS' && !lag ? '' : type;
    if (lag) s += (lag > 0 ? '+' : '-') + Math.abs(lag) + (s ? '' : '');
    return s;
  }
  // "1.2", "2SS+3", "4FS-2" as the cells show them.
  function linkText(code, type, lag) {
    if (type === 'FS' && !lag) return code;
    return code + type + (lag ? (lag > 0 ? '+' : '-') + Math.abs(lag) : '');
  }

  /* ══ Resources ══════════════════════════════════════════════════════════
     Assignments are written "Crew[2], Crane, Budget[12000]": a resource name
     and, in brackets, units a day (people, machines) or the activity's cost
     (money). Units default to 1; money has no default. */
  var ASG_RE = /^([^\[\]]+?)\s*(?:\[\s*([^\]]*)\s*\])?$/;
  // Split on commas and semicolons outside brackets, so Budget[12,000] stays whole.
  function splitTop(text) {
    var out = [], cur = '', depth = 0, s = String(text == null ? '' : text);
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (c === '[') depth++;
      else if (c === ']') depth = Math.max(0, depth - 1);
      if ((c === ',' || c === ';') && depth === 0) { out.push(cur); cur = ''; continue; }
      cur += c;
    }
    out.push(cur);
    return out;
  }
  function parseAssignText(text) {
    var out = [], errs = [];
    splitTop(text).forEach(function (tok) {
      var t = tok.trim();
      if (!t) return;
      var m = ASG_RE.exec(t);
      if (!m) { errs.push('"' + t + '" is not an assignment. Write a resource name, then the amount in brackets, e.g. Crew[2].'); return; }
      var q = m[2] == null || m[2] === '' ? null : parseAmount(m[2]);
      if (q != null && (isNaN(q) || q < 0)) { errs.push('"' + t + '": the amount in brackets must be a number of 0 or more.'); return; }
      out.push({ name: m[1].trim(), q: q });
    });
    return { items: out, errors: errs };
  }
  var RES_TYPES = { man: 'Man', money: 'Money', machine: 'Machine' };
  function resType(v) {
    var s = String(v == null ? '' : v).trim().toLowerCase();
    if (/^(man|men|people|person|labou?r|staff|crew|human|worker|workers|team)$/.test(s)) return 'man';
    if (/^(money|budget|cost|costs|cash|fund|funds|finance)$/.test(s)) return 'money';
    if (/^(machine|machines|equipment|plant|tool|tools|machinery|vehicle)$/.test(s)) return 'machine';
    return null;
  }

  /* ══ Cycles ═════════════════════════════════════════════════════════════
     edges: [[from, to]] on node indices. Returns the first loop found as a
     list of nodes [a, b, …, a], or null. */
  function findCycle(n, edges) {
    var adj = [], i;
    for (i = 0; i < n; i++) adj.push([]);
    edges.forEach(function (e) { adj[e[0]].push(e[1]); });
    var state = new Array(n).fill(0), stackArr = [], found = null;
    function dfs(u) {
      state[u] = 1; stackArr.push(u);
      for (var k = 0; k < adj[u].length && !found; k++) {
        var v = adj[u][k];
        if (state[v] === 1) { var at = stackArr.indexOf(v); found = stackArr.slice(at).concat([v]); return; }
        if (state[v] === 0) dfs(v);
      }
      stackArr.pop(); state[u] = 2;
    }
    for (i = 0; i < n && !found; i++) if (state[i] === 0) dfs(i);
    return found;
  }

  /* ══ Expand the links onto activities ═══════════════════════════════════
     Returns { list: [{a, b, type, lag, src}], errors: [{link, msg}] } on row
     indices, every end an activity. src is the stored link's index. */
  function expandLinks(project, ol, idx) {
    var list = [], errors = [];
    (project.links || []).forEach(function (L, li) {
      var a = idx[L.from], b = idx[L.to];
      if (a == null || b == null) { errors.push({ link: li, msg: 'A link names a row that is gone.' }); return; }
      if (a === b) { errors.push({ link: li, msg: 'A row cannot be linked to itself.' }); return; }
      var type = TYPES.indexOf(L.type) >= 0 ? L.type : 'FS';
      var lag = Math.round(+L.lag || 0);
      var pa = ol.isParent[a], pb = ol.isParent[b];
      if (pa && (type === 'SS' || type === 'SF')) { errors.push({ link: li, msg: ol.code[a] + ' is a phase: a link from a phase can only be FS or FF.' }); return; }
      if (pb && (type === 'FF' || type === 'SF')) { errors.push({ link: li, msg: ol.code[b] + ' is a phase: a link into a phase can only be FS or SS.' }); return; }
      // A row inside a phase cannot wait on, or hold back, its own phase.
      if (isWithin(ol, a, b) || isWithin(ol, b, a)) { errors.push({ link: li, msg: ol.code[a] + ' and ' + ol.code[b] + ' are a phase and a row inside it, so they cannot be linked.' }); return; }
      var froms = pa ? ol.leaves[a] : [a], tos = pb ? ol.leaves[b] : [b];
      froms.forEach(function (x) { tos.forEach(function (y) { list.push({ a: x, b: y, type: type, lag: lag, src: li }); }); });
    });
    return { list: list, errors: errors };
  }
  function isWithin(ol, child, anc) {
    var p = ol.parent[child];
    while (p >= 0) { if (p === anc) return true; p = ol.parent[p]; }
    return false;
  }

  /* Would adding these links (on row ids) close a loop? Returns the loop as
     WBS codes ['1.2', '1.3', '1.2'], or null. Used to refuse an edit. */
  function loopWith(project, extra) {
    var probe = { rows: project.rows, links: (project.links || []).concat(extra || []) };
    var ol = outline(probe.rows), idx = indexOf(probe.rows);
    var ex = expandLinks(probe, ol, idx);
    var cyc = findCycle(probe.rows.length, ex.list.map(function (e) { return [e.a, e.b]; }));
    return cyc ? cyc.map(function (i) { return ol.code[i]; }) : null;
  }
  function indexOf(rows) {
    var idx = {};
    rows.forEach(function (r, i) { idx[r.id] = i; });
    return idx;
  }

  /* ══ The working calendar ═══════════════════════════════════════════════
     cal: { mode: 'calendar' | 'business', weekend: [5, 6, 0], hol: [{date, name}], lieu }
     In Calendar days every day is worked. In Business days the weekend (one
     to three of Friday, Saturday and Sunday) and the holidays are not, and
     with lieu a holiday that falls on the weekend is taken on the next
     working day that is not already a holiday (Christmas on a Saturday is
     taken on the Monday, Boxing Day on the Sunday on the Tuesday).

     The schedule is worked out in working days: a working-day index i counts
     the working days before a date, so idx(d + 1) - idx(d) is 1 on a working
     day and 0 on a day off, and day(i) is the date of working day i. Every
     duration, lag and float is a number of working days; dates are only
     turned back into calendar days to be shown and drawn. In Calendar days
     idx and day are the date itself, so nothing changes.                     */
  var WEEKEND_OK = [5, 6, 0];                         // Friday, Saturday, Sunday
  var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function dow(day) { return ((day + 4) % 7 + 7) % 7; }   // day 0, 1 Jan 1970, was a Thursday
  function normCal(c) {
    c = c || {};
    var we = (Array.isArray(c.weekend) ? c.weekend : [6, 0]).map(Number).filter(function (w, i, a) { return WEEKEND_OK.indexOf(w) >= 0 && a.indexOf(w) === i; });
    if (!we.length) we = [6, 0];
    we.sort(function (a, b) { return WEEKEND_OK.indexOf(a) - WEEKEND_OK.indexOf(b); });
    var hol = [];
    (Array.isArray(c.hol) ? c.hol : []).forEach(function (h) {
      if (!h) return;
      var d = parseDate(h.date);
      if (d == null) return;
      hol.push({ date: iso(d), name: String(h.name == null ? '' : h.name).trim() });
    });
    hol.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return { mode: c.mode === 'business' ? 'business' : 'calendar', weekend: we, hol: hol, lieu: !!c.lieu };
  }
  function calendar(cal) {
    var c = normCal(cal);
    if (c.mode !== 'business') {
      var same = function (d) { return d; };
      return { biz: false, cal: c, nW: 7, isWork: function () { return true; }, idx: same, day: same,
               bnd: same, off: function () { return null; }, offDays: [], lieu: [] };
    }
    var we = [0, 0, 0, 0, 0, 0, 0];
    c.weekend.forEach(function (w) { we[w] = 1; });
    var hol = {}, list = [];
    c.hol.forEach(function (h) { var d = parseDate(h.date); if (hol[d] == null) { hol[d] = h.name || 'Holiday'; list.push(d); } });
    var lieu = {}, lieuList = [];
    if (c.lieu) list.forEach(function (d) {
      if (!we[dow(d)]) return;
      var t = d + 1;
      while (we[dow(t)] || hol[t] != null || lieu[t]) t++;
      lieu[t] = { of: d, name: hol[d] };
      lieuList.push({ day: t, of: d, name: hol[d] });
    });
    var offDays = [];
    list.forEach(function (d) { if (!we[dow(d)]) offDays.push(d); });
    lieuList.forEach(function (l) { offDays.push(l.day); });
    offDays.sort(function (a, b) { return a - b; });
    var nW = 7 - c.weekend.length, pre = [0];
    for (var r = 0; r < 7; r++) pre.push(pre[r] + (we[dow(r)] ? 0 : 1));
    function before(d) {
      var lo = 0, hi = offDays.length;
      while (lo < hi) { var m = (lo + hi) >> 1; if (offDays[m] < d) lo = m + 1; else hi = m; }
      return lo;
    }
    function isWork(d) { return !we[dow(d)] && hol[d] == null && !lieu[d]; }
    function idx(d) { var q = Math.floor(d / 7); return q * nW + pre[d - 7 * q] - before(d); }
    function day(i) {
      var q = Math.floor(i / nW), rem = i - q * nW, d = 7 * q;
      for (var k = 0; k < 7; k++) { if (we[dow(d + k)]) continue; if (rem === 0) { d += k; break; } rem--; }
      for (var guard = 0; guard < 100000; guard++) {
        var j = idx(d);
        if (j === i && isWork(d)) return d;
        d += Math.max(1, i - j);
      }
      return d;
    }
    // The calendar day a working-day boundary falls on: the morning of working
    // day i, or (end) the morning after working day i - 1, its evening.
    function bnd(i, end) { return end ? day(i - 1) + 1 : day(i); }
    function off(d) {
      if (hol[d] != null) return hol[d];
      if (lieu[d]) return (lieu[d].name || 'Holiday') + ' (in lieu)';
      return null;
    }
    return { biz: true, cal: c, nW: nW, isWork: isWork, idx: idx, day: day, bnd: bnd, off: off, weekend: we, offDays: offDays, lieu: lieuList };
  }

  /* ══ Progress: % complete, Actual start and Actual finish agree ══════════
     A task is not started (no Actual start), under way (an Actual start, and
     less than 100%) or done (an Actual finish, and 100%), as in a scheduling
     app. What the reader gave last, f, sets the other two:
       aFinish  a date: the task is done, so 100%; a blank or later Actual
                start is set from it. Cleared on a task that was 100%: it is
                not done, so % complete goes too.
       aStart   a date after the Actual finish moves the finish, the task
                keeping its days. Cleared: not started, so % complete and the
                Actual finish go.
       pct      100: done, so a blank Actual finish (and start) comes from the
                schedule, never after the status date. Above 0: started, so a
                blank Actual start does.
                Below 100: not done, so the Actual finish goes.
       null     a row read whole (a file, a paste): an Actual finish wins,
                else % complete.
     x is the task as scheduled (schedule()'s row): a date the reader has not
     given is its Scheduled start or finish (x.s, the dates it could have had
     given its predecessors), and its days are what a date keeps when the
     other moves. sd is the status date. Changes the row; returns what
     changed, in order, each { key, day, sched } (day: the date set, as a day
     number; sched: it is the scheduled one). Dates that are not dates, and
     phases, are left alone.                                                 */
  function agreeProgress(r, x, f, sd) {
    var out = [];
    if (!r || (x && x.isParent)) return out;
    var sx = x && x.s && x.s.es != null ? x.s : x && x.es != null ? x : null;
    var s0 = sx ? startShown(sx) : null, f0 = sx ? finishShown(sx) : null;
    if (sd != null) { if (s0 != null && s0 > sd) s0 = sd; if (f0 != null && f0 > sd) f0 = sd; }
    var len = Math.max(1, sx && sx.ef - sx.es > 0 ? sx.ef - sx.es : 1);
    function day(v) { return v ? parseDate(v) : null; }
    var as = day(r.aStart), af = day(r.aFinish), bad = (r.aStart && as == null) || (r.aFinish && af == null);
    if (bad) return out;
    var p = parsePct(r.pct);
    if (p != null && isNaN(p)) return out;
    if (f == null) f = af != null ? 'aFinish' : p != null ? 'pct' : null;
    function set(k, d, key) { r[k] = iso(d); out.push({ key: key, day: d, sched: d === (k === 'aStart' ? s0 : f0) }); }
    function done() {
      if (p !== 100) { r.pct = 100; p = 100; out.push({ key: 'pct100' }); }
    }
    function startFrom(limit) {
      if (as != null) return;
      var d = s0 != null ? s0 : limit != null ? limit - len + 1 : null;
      if (d == null) return;
      if (limit != null && d > limit) d = limit - len + 1;
      set('aStart', d, 'aStartFilled'); as = d;
    }
    if (f === 'aFinish') {
      if (af != null) {
        done();
        if (as != null && as > af) { set('aStart', af - len + 1, 'aStartMoved'); as = af - len + 1; }
        startFrom(af);
      } else if (p === 100) { delete r.pct; out.push({ key: 'pctCleared' }); }
    } else if (f === 'aStart') {
      if (as != null) {
        if (af != null && af < as) set('aFinish', as + len - 1, 'aFinishMoved');
      } else if ((p != null && p > 0) || af != null) {
        if (r.pct != null) delete r.pct;
        if (r.aFinish) delete r.aFinish;
        out.push({ key: 'reset' });
      }
    } else if (f === 'pct') {
      if (p != null && p >= 100) {
        if (af == null) {
          var d = f0 != null ? f0 : as;
          if (d != null && as != null && d < as) d = as + len - 1;
          if (d != null) { set('aFinish', d, 'aFinishFilled'); af = d; }
        }
        startFrom(af);
      } else {
        if (af != null) { delete r.aFinish; af = null; out.push({ key: 'aFinishCleared' }); }
        if (p != null && p > 0) startFrom(null);
      }
    }
    return out;
  }

  /* ══ The schedule ═══════════════════════════════════════════════════════
     project: { v: 3, name, start, status, cal, weightBy, etcBy (the forecast method: budget, cpi or
                cpispi), cur (the currency symbol, '' for none),
                rows:[{id, lvl, name, dur, ms, deadline, asg:[{r, q}], pct, aStart, aFinish, aAsg:[{r, q}]}],
                links:[{from, to, type, lag}], res:[{id, name, type, cap, price, from, to}] }
     opts: { today } (the status date when the project has none).
     Returns everything the views draw; see the fields set below.

     Three schedules come out of one call, each on every row:
       plan      x.es, x.ef, x.ls, x.lf, x.tf (and esW … in working days):
                 the plan, from Duration and links alone, as if no work had
                 been done. The Plan table and the plain charts show it.
       expected  x.s: when the task could have started and finished, given
                 when its predecessors really did (or now will). Once any
                 task has an actual, a task not started cannot start before
                 the status date is over (before that the project is a plan,
                 with nothing reported late). The
                 Actuals table shows it as Scheduled start and finish, beside
                 the Actual start and finish, so the two compare.
       updated   x.u: the schedule as it stands on the status date: a done
                 task where it really ran, a task under way from its Actual
                 start with its remaining days after the status date, the
                 rest at their expected dates. The charts with Actual on draw
                 it, its backward pass gives the float left, and its finish is
                 the forecast finish.                                        */
  function schedule(project, opts) {
    opts = opts || {};
    var C = calendar(project.cal);
    var rows = project.rows || [], n = rows.length;
    var ol = outline(rows), idx = indexOf(rows);
    var td = opts.today != null ? opts.today : today();
    var problems = [];
    var R = rows.map(function (r, i) {
      return {
        i: i, id: r.id, code: ol.code[i], level: ol.level[i], parent: ol.parent[i], isParent: ol.isParent[i],
        name: String(r.name == null ? '' : r.name), errors: [], warns: [],
        dur: null, ms: !!r.ms, D: null,
        esW: null, efW: null, lsW: null, lfW: null,
        es: null, ef: null, ls: null, lf: null, tf: null, ff: null,
        critical: false, endSide: false, deadline: null, late: 0,
        preds: [], succs: [], over: [], cost: 0, weight: 0, pctIn: null, pct: 0, aStart: null, aFinish: null,
        st: 'todo', s: null, u: null, vari: null, flags: [], problem: false,
        bac: 0, ac: 0, ev: 0, etc: 0, eac: 0, pv: 0, acRes: []
      };
    });
    function problem(i, col, msg, level, kind) {
      var it = { row: i, col: col, msg: msg, level: level || 'error' };
      if (kind) it.kind = kind;
      problems.push(it);
      if (i != null && R[i]) (level === 'warn' ? R[i].warns : R[i].errors).push({ col: col, msg: msg });
    }

    // The status date: the day the actuals are true to the end of. Blank is today.
    var SD = null;
    if (project.status) {
      SD = parseDate(project.status);
      if (SD == null) problem(null, 'status', 'Status date "' + project.status + '" is not a date, so today is used.');
    }
    if (SD == null) SD = td;
    var ddW = C.idx(SD + 1);           // the data date: the morning after the status date, in working days

    // Read the fields.
    rows.forEach(function (r, i) {
      var x = R[i];
      if (!x.name.trim()) problem(i, 'name', 'Give this row a name.', 'warn');
      if (x.isParent) return;
      var dl = r.deadline ? parseDate(r.deadline) : null;
      if (r.deadline && dl == null) problem(i, 'deadline', 'Deadline "' + r.deadline + '" is not a date.');
      x.deadline = dl;
      var d = parseDays(r.dur);
      if (d != null && (isNaN(d) || d < 0)) { problem(i, 'dur', 'Duration must be a number of days, 0 or more.'); d = null; }
      else if (d != null && Math.round(d) !== d) { problem(i, 'dur', 'Duration is counted in whole days, so ' + d + ' was rounded to ' + Math.round(d) + '.', 'warn'); d = Math.round(d); }
      x.dur = d;
      if (x.ms && d != null && d > 0) problem(i, 'dur', 'A milestone takes no time, so its duration of ' + d + ' days is not used.', 'warn');
      if (d === 0 && !x.ms) x.ms = true;            // a zero-length activity is a milestone
      if (x.ms) x.D = 0;
      else if (d != null) x.D = d;
      else { problem(i, 'dur', 'Enter a Duration.'); x.D = 1; }
      var pc = parsePct(r.pct);
      if (pc != null && isNaN(pc)) problem(i, 'pct', '% complete "' + r.pct + '" is not a number from 0 to 100.');
      else if (pc != null && (pc < 0 || pc > 100)) { problem(i, 'pct', '% complete ' + pc + ' was held between 0 and 100.', 'warn'); x.pctIn = Math.max(0, Math.min(100, pc)); }
      else x.pctIn = pc;
      var as = r.aStart ? parseDate(r.aStart) : null, af = r.aFinish ? parseDate(r.aFinish) : null;
      if (r.aStart && as == null) problem(i, 'aStart', 'Actual start "' + r.aStart + '" is not a date.');
      if (r.aFinish && af == null) problem(i, 'aFinish', 'Actual finish "' + r.aFinish + '" is not a date.');
      if (as != null && af != null && af < as) { problem(i, 'aFinish', 'Actual finish is before Actual start, so the two were swapped.', 'warn'); var tt = as; as = af; af = tt; }
      if (af != null && x.pctIn != null && x.pctIn < 100) problem(i, 'pct', 'The task has an Actual finish but is ' + x.pctIn + '% complete: is it done?', 'warn');
      if (as != null && as > SD) { problem(i, 'aStart', 'Actual start, ' + fmt(as) + ', is after the status date, ' + fmt(SD) + '. An actual has happened: move the status date or the date.', 'error', 'future'); x.flags.push({ k: 'future', msg: 'Actual date after the status date' }); }
      else if (af != null && af > SD) { problem(i, 'aFinish', 'Actual finish, ' + fmt(af) + ', is after the status date, ' + fmt(SD) + '. An actual has happened: move the status date or the date.', 'error', 'future'); x.flags.push({ k: 'future', msg: 'Actual date after the status date' }); }
      x.aStart = as; x.aFinish = af;
      if (x.ms) x.st = as != null || af != null || (x.pctIn != null && x.pctIn > 0) ? 'done' : 'todo';
      else x.st = af != null || (x.pctIn != null && x.pctIn >= 100) ? 'done' : as != null || (x.pctIn != null && x.pctIn > 0) ? 'run' : 'todo';
    });

    // Until a task has an actual (a % complete or an actual date), the project is a plan: nothing has been
    // reported yet, so no task is late to start and none is pushed past the status date.
    var anyActual = R.some(function (x) { return !x.isParent && (x.pctIn != null || x.aStart != null || x.aFinish != null); });
    var pushW = anyActual ? ddW : -Infinity;

    // Links onto activities, then any loop broken (and reported).
    var ex = expandLinks(project, ol, idx);
    ex.errors.forEach(function (e) {
      var L = project.links[e.link];
      problem(idx[L.to] != null ? idx[L.to] : null, 'pred', e.msg);
    });
    var elist = ex.list, guard = 0, dropped = [];
    for (;;) {
      var cyc = findCycle(n, elist.map(function (e) { return [e.a, e.b]; }));
      if (!cyc || guard++ > 500) break;
      var a = cyc[cyc.length - 2], b = cyc[cyc.length - 1];
      var bad = elist.filter(function (e) { return e.a === a && e.b === b; })[0];
      var src = bad.src;
      dropped.push(src);
      elist = elist.filter(function (e) { return e.src !== src; });
      var Lk = project.links[src];
      problem(idx[Lk.to], 'pred', 'Links go in a circle (' + cyc.map(function (k) { return R[k].code; }).join(' → ') + '), so the link from ' + R[idx[Lk.from]].code + ' is ignored. Remove one link in the loop.');
    }
    elist.forEach(function (e) { R[e.a].succs.push(e); R[e.b].preds.push(e); });

    // Topological order of activities (phases left out).
    var acts = [], indeg = new Array(n).fill(0);
    for (var i0 = 0; i0 < n; i0++) if (!R[i0].isParent) acts.push(i0);
    elist.forEach(function (e) { indeg[e.b]++; });
    var queue = acts.filter(function (k) { return indeg[k] === 0; }), order = [];
    while (queue.length) {
      var u0 = queue.shift();
      order.push(u0);
      R[u0].succs.forEach(function (e) { if (--indeg[e.b] === 0) queue.push(e.b); });
    }

    // The project start: every task with nothing before it starts there.
    var p0 = project.start ? parseDate(project.start) : null;
    if (project.start && p0 == null) problem(null, 'start', 'Project start "' + project.start + '" is not a date, so today is used.');
    if (opts.projectStart != null) p0 = opts.projectStart;
    if (p0 == null) p0 = td;
    var P0W = C.idx(p0);

    // The earliest a task can start, given its predecessors' dates (pick: the plan or the update).
    // end: a milestone set there reads at the end of the day before (it follows a finish). A
    // predecessor's finish is the end of a day when it is a task, or a milestone that itself reads
    // so; a milestone that reads as its own day passes that day on. On a tie the end of a day wins,
    // except at the project start, which nothing reads before.
    function earliest(x, pick, floor) {
      var best = { t: floor, end: false };
      x.preds.forEach(function (e) {
        var P = pick(R[e.a]), fin = R[e.a].D > 0 || !!P.endSide, q;
        if (e.type === 'FS') q = { t: P.efW + e.lag, end: fin, by: e };
        else if (e.type === 'SS') q = { t: P.esW + e.lag, end: false, by: e };
        else if (e.type === 'FF') q = { t: P.efW + e.lag - x.D, end: fin, by: e };
        else q = { t: P.esW + e.lag - x.D, end: false, by: e };
        if (q.t > best.t || (q.t === best.t && q.end && !best.end && q.t > floor)) best = q;
      });
      return best;
    }
    function plan(x) { return x; }
    function upd(x) { return x.u; }
    // Calendar days from working-day boundaries.
    function dress(o, D) {
      if (D === 0) { o.es = o.ef = C.bnd(o.esW, o.endSide); }
      else { o.es = C.bnd(o.esW, false); o.ef = C.bnd(o.efW, true); }
      if (o.lsW != null) {
        if (D === 0) o.ls = o.lf = C.bnd(o.lsW, o.endSide);
        else { o.ls = C.bnd(o.lsW, false); o.lf = C.bnd(o.lfW, true); }
      }
      return o;
    }

    // Forward pass: the plan.
    order.forEach(function (k) {
      var x = R[k], best = earliest(x, plan, P0W);
      x.esW = best.t; x.efW = best.t + x.D; x.endSide = x.D === 0 && best.end; x.by = best.by || null;
    });
    acts.forEach(function (k) { var x = R[k]; if (x.esW == null) { x.esW = P0W; x.efW = P0W + x.D; } });
    var startW = null, finishW = null;
    acts.forEach(function (k) {
      var x = R[k];
      if (startW == null || x.esW < startW) startW = x.esW;
      if (finishW == null || x.efW > finishW) finishW = x.efW;
    });
    if (startW == null) { startW = P0W; finishW = P0W; }

    // A deadline's working-day boundary: the evening of the deadline day, or
    // for a milestone that reads as its own day, the morning of it.
    function capW(o, D, dl) {
      var c = C.idx(dl + 1);
      return D === 0 && !o.endSide ? c - 1 : c;
    }
    // Backward pass: the plan.
    for (var oi = order.length - 1; oi >= 0; oi--) {
      var y = R[order[oi]], lf = finishW;
      if (y.deadline != null) lf = Math.min(lf, capW(y, y.D, y.deadline));
      y.succs.forEach(function (e) {
        var S = R[e.b];
        if (e.type === 'FS') lf = Math.min(lf, S.lsW - e.lag);
        else if (e.type === 'SS') lf = Math.min(lf, S.lsW - e.lag + y.D);
        else if (e.type === 'FF') lf = Math.min(lf, S.lfW - e.lag);
        else lf = Math.min(lf, S.lfW - e.lag + y.D);
      });
      y.lfW = lf; y.lsW = lf - y.D; y.tf = y.lsW - y.esW;
    }
    // Free float, critical, late.
    acts.forEach(function (k) {
      var x = R[k];
      if (x.lsW == null) { x.lsW = x.esW; x.lfW = x.efW; x.tf = 0; }
      var ff = x.succs.length ? Infinity : finishW - x.efW;
      x.succs.forEach(function (e) { ff = Math.min(ff, slackOf(e, x, R[e.b])); });
      x.ff = Math.max(0, Math.min(ff, Math.max(x.tf, 0)));
      x.critical = x.tf <= 0;
      if (x.deadline != null) x.late = Math.max(0, x.efW - capW(x, x.D, x.deadline));
      dress(x, x.D);
    });
    function slackOf(e, P, S) {
      if (e.type === 'FS') return S.esW - (P.efW + e.lag);
      if (e.type === 'SS') return S.esW - (P.esW + e.lag);
      if (e.type === 'FF') return S.efW - (P.efW + e.lag);
      return S.efW - (P.esW + e.lag);
    }
    elist.forEach(function (e) {
      var P = R[e.a], S = R[e.b], sl = slackOf(e, P, S);
      e.slack = sl;
      e.critical = P.critical && S.critical && sl <= 0;
      e.driving = sl === 0;
    });

    /* ── The update: what the actuals do to the schedule ─────────────────── */
    order.forEach(function (k) {
      var x = R[k];
      // Expected: from the predecessors as they really ran (or now will).
      var best = earliest(x, upd, P0W);
      var s = { D: x.D, esW: best.t, endSide: x.D === 0 && best.end };
      // When it should start, before the status date pushes a task not started past it.
      x.should = s.esW; x.shouldEnd = s.endSide;
      if (x.st === 'todo' && (s.esW < pushW || (s.esW === pushW && s.endSide))) { s.esW = pushW; s.endSide = false; }
      s.efW = s.esW + x.D;
      x.s = dress(s, x.D);
      var u = { D: x.D, endSide: x.D === 0 };
      var as = x.aStart, af = x.aFinish;
      if (x.st === 'todo') {
        u.esW = s.esW; u.efW = s.efW; u.endSide = s.endSide;
        dress(u, x.D);
      } else if (x.st === 'done') {
        // A milestone happens once: on its Actual finish, else the date typed as its Actual start.
        if (af == null && x.D === 0 && as != null) af = as;
        if (af == null) { af = Math.min(finishShown(x.s), SD); problem(x.i, 'aFinish', 'The task is 100% complete: enter its Actual finish.', 'warn'); }
        if (as == null) as = x.D === 0 ? af : Math.min(af, C.day(Math.max(C.idx(af + 1) - x.D, -1e9)));
        u.esW = C.idx(as); u.efW = Math.max(u.esW, C.idx(af + 1));
        if (x.D === 0) { u.esW = u.efW; u.endSide = true; u.es = u.ef = af + 1; }
        else { u.es = as; u.ef = af + 1; }
      } else {
        if (as == null) { as = Math.min(startShown(x.s), SD); problem(x.i, 'aStart', 'The task has a % complete: enter its Actual start.', 'warn'); }
        var p = x.pctIn == null ? 0 : x.pctIn;
        if (x.pctIn == null) problem(x.i, 'pct', 'Under way with no % complete, so it counts as 0% done.', 'warn', 'noPct');
        var rem = Math.max(1, Math.round(x.D * (1 - p / 100)));
        u.esW = C.idx(as);
        u.efW = Math.max(ddW, u.esW) + rem;
        x.preds.forEach(function (e) {
          var P = R[e.a].u;
          if (e.type === 'FF') u.efW = Math.max(u.efW, P.efW + e.lag);
          else if (e.type === 'SF') u.efW = Math.max(u.efW, P.esW + e.lag);
        });
        u.rem = u.efW - Math.max(ddW, u.esW);
        u.es = as; u.ef = C.bnd(u.efW, true);
      }
      u.dW = u.efW - u.esW;
      x.u = u;
      x.shouldDay = x.D === 0 ? C.bnd(x.should, x.shouldEnd) - (x.shouldEnd ? 1 : 0) : C.bnd(x.should, false);
    });
    acts.forEach(function (k) { var x = R[k]; if (!x.u) { x.u = { D: x.D, esW: x.esW, efW: x.efW, endSide: x.endSide, dW: x.D }; dress(x.u, x.D); x.s = x.u; } });
    var fW = null;
    acts.forEach(function (k) { var u = R[k].u; if (fW == null || u.efW > fW) fW = u.efW; });
    if (fW == null) fW = finishW;
    // Backward pass on the update: the float left. A done task has none, and a
    // task under way is past its start, so only links on its finish bind.
    for (var ui = order.length - 1; ui >= 0; ui--) {
      var z = R[order[ui]], zu = z.u;
      if (z.st === 'done') { zu.lsW = zu.esW; zu.lfW = zu.efW; zu.tf = null; zu.critical = false; continue; }
      var lf2 = fW;
      if (z.deadline != null) lf2 = Math.min(lf2, capW(zu, z.D, z.deadline));
      z.succs.forEach(function (e) {
        var S = R[e.b], Su = S.u;
        if (S.st === 'done') return;
        if (S.st === 'run' && (e.type === 'FS' || e.type === 'SS')) return;
        if (e.type === 'FS') lf2 = Math.min(lf2, Su.lsW - e.lag);
        else if (e.type === 'SS') lf2 = Math.min(lf2, Su.lsW - e.lag + zu.dW);
        else if (e.type === 'FF') lf2 = Math.min(lf2, Su.lfW - e.lag);
        else lf2 = Math.min(lf2, Su.lfW - e.lag + zu.dW);
      });
      zu.lfW = lf2; zu.lsW = lf2 - zu.dW; zu.tf = lf2 - zu.efW; zu.critical = zu.tf <= 0;
    }
    acts.forEach(function (k) {
      var x = R[k], u = x.u;
      if (x.st === 'done') { u.ls = u.es; u.lf = u.ef; }
      else if (u.lsW != null) {
        if (x.D === 0) u.ls = u.lf = C.bnd(u.lsW, u.endSide);
        else { u.ls = C.bnd(u.lsW, false); u.lf = C.bnd(u.lfW, true); }
      }
      u.late = x.deadline != null ? Math.max(0, u.efW - capW(u, x.D, x.deadline)) : 0;
      // Finish variance: the finish now against the planned one, in working days (+ is later).
      x.vari = finW(u, x.D) - finW(x, x.D);
      x.svar = x.st === 'todo' ? null : u.esW - x.s.esW;
      // What needs a look.
      if (x.st !== 'todo' && u.esW > x.should) x.flags.push({ k: 'lateStart', msg: 'Started ' + days(u.esW - x.should) + ' after it could' });
      if (x.st === 'todo' && (x.D === 0 && x.shouldEnd ? x.should <= pushW : x.should < pushW)) x.flags.push({ k: 'notStarted', msg: (x.D === 0 ? 'Should have happened by ' + fmt(C.bnd(x.should, x.shouldEnd) - (x.shouldEnd ? 1 : 0)) : 'Should have started by ' + fmt(C.bnd(x.should, false))) });
      if (x.D > 0 && x.st === 'done' && u.dW > x.D) x.flags.push({ k: 'overrun', msg: 'Took ' + days(u.dW - x.D) + ' more than its ' + days(x.D) });
      if (x.D > 0 && x.st === 'run' && u.dW > x.D) x.flags.push({ k: 'overrun', msg: 'Forecast to take ' + days(u.dW - x.D) + ' more than its ' + days(x.D) });
      if (u.late > 0) x.flags.push({ k: 'deadline', msg: (x.st === 'done' ? 'Finished ' : 'Forecast to finish ') + days(u.late) + ' past its deadline' });
      if (x.st !== 'todo') {
        var early = x.preds.filter(function (e) { var P = R[e.a]; return (e.type === 'FS' && P.st !== 'done') || (e.type === 'SS' && P.st === 'todo'); });
        if (early.length) x.flags.push({ k: 'seq', msg: 'Started before ' + early.map(function (e) { return R[e.a].code; }).join(', ') + (early[0].type === 'FS' ? ' finished' : ' started') + ' (out of sequence)' });
      }
      x.problem = x.flags.length > 0;
    });
    elist.forEach(function (e) {
      var P = R[e.a], S = R[e.b];
      e.slackU = slackOf(e, P.u, S.u);
      e.criticalU = !!(P.u.critical && S.u.critical && e.slackU <= 0);
    });

    // Phases: the span of their activities.
    for (var pi = n - 1; pi >= 0; pi--) {
      var ph = R[pi];
      if (!ph.isParent) continue;
      var lv = ol.leaves[pi].map(function (k) { return R[k]; });
      rollup(ph, lv, function (v) { return v; });
      ph.D = ph.efW - ph.esW;
      ph.late = Math.max.apply(null, lv.map(function (v) { return v.late; }));
      ph.leafCount = lv.length;
      ph.s = rollup({}, lv, function (v) { return v.s; });
      ph.u = rollup({}, lv, function (v) { return v.u; });
      ph.u.D = ph.u.efW - ph.u.esW; ph.u.dW = ph.u.D;
      ph.u.late = Math.max.apply(null, lv.map(function (v) { return v.u.late; }));
      ph.vari = finW(ph.u, 1) - finW(ph, 1);
      ph.st = lv.every(function (v) { return v.st === 'done'; }) ? 'done' : lv.some(function (v) { return v.st !== 'todo'; }) ? 'run' : 'todo';
      var a0 = null, f0 = null;
      // Its Actual start: the earliest start its tasks ran from (as typed, or taken from the schedule).
      lv.forEach(function (v) {
        var a1 = v.st === 'todo' || !v.u ? null : v.D === 0 ? v.u.ef - 1 : v.u.es;
        if (a1 != null && (a0 == null || a1 < a0)) a0 = a1;
        if (v.u.ef != null && (f0 == null || v.u.ef - 1 > f0)) f0 = v.u.ef - 1;
      });
      ph.aStart = a0; ph.aFinish = ph.st === 'done' ? f0 : null;
      ph.problem = lv.some(function (v) { return v.problem; });
      // The dates a phase shows: its first item's shown start to its last's shown finish.
      shownSpan(ph, lv, function (v) { return v; });
      shownSpan(ph.s, lv, function (v) { return v.s; });
      shownSpan(ph.u, lv, function (v) { return v.u; });
      // As the Actuals table shows it: a done item where it was due, the rest as they stand now.
      ph.sched = shownSpan({}, lv, function (v) { return v.st === 'done' ? v.s : v.u; });
      ph.sched.shS = ph.s.shS;
    }
    function shownSpan(o, lv, g) {
      var a = null, b = null;
      lv.forEach(function (v) {
        var w = g(v);
        if (!w || w.es == null) return;
        var q = Object.assign({}, w, { D: v.D }), s0 = startShown(q), f0 = finishShown(q);
        if (a == null || s0 < a) a = s0;
        if (b == null || f0 > b) b = f0;
      });
      o.shS = a; o.shF = b;
      return o;
    }
    function rollup(o, lv, g) {
      function ext(f, lo) {
        var vs = lv.map(function (v) { return g(v)[f]; }).filter(function (q) { return q != null; });
        o[f] = vs.length ? (lo ? Math.min : Math.max).apply(null, vs) : null;
      }
      ['esW', 'es', 'lsW', 'ls'].forEach(function (f) { ext(f, true); });
      ['efW', 'ef', 'lfW', 'lf'].forEach(function (f) { ext(f, false); });
      var tfs = lv.map(function (v) { return g(v).tf; }).filter(function (t) { return t != null; });
      o.tf = tfs.length ? Math.min.apply(null, tfs) : null;
      o.critical = lv.some(function (v) { return g(v).critical; });
      return o;
    }

    var pStart = C.bnd(startW, false), pFinish = C.bnd(finishW, true);
    if (!acts.length) { pStart = p0; pFinish = p0; }
    if (pFinish - pStart > MAX_SPAN) problem(null, 'start', 'The project runs over 100 years. Check the durations for a typo.');

    // Resources, and what each task costs.
    var res = analyseResources(project, R, acts, problem, C, plan);
    var resU = anyActual ? analyseResources(project, R, acts, function () {}, C, upd) : res;
    var prog = progress(R, ol, acts, n, project.weightBy);
    var evm = earnedValue(project, R, ol, acts, n, C, ddW, res.list);

    var critical = acts.filter(function (k) { return R[k].critical; }).length;
    var late = acts.filter(function (k) { return R[k].late > 0; });
    var uStart = acts.length ? Math.min.apply(null, acts.map(function (k) { return R[k].u.es; })) : pStart;
    var uFinish = acts.length ? Math.max.apply(null, acts.map(function (k) { return R[k].u.ef; })) : pFinish;
    var flagged = acts.filter(function (k) { return R[k].problem; });
    return {
      rows: R, outline: ol, links: elist, dropped: dropped, order: order, acts: acts, cal: C,
      start: pStart, finish: pFinish, span: pFinish - pStart, startW: startW, finishW: finishW, spanW: finishW - startW, p0: p0,
      status: SD, statusToday: !project.status || SD === td, ddW: ddW, dd: SD + 1,
      upd: { start: uStart, finish: uFinish, finishW: fW, vari: fW - finishW, spanW: fW - (acts.length ? Math.min.apply(null, acts.map(function (k) { return R[k].u.esW; })) : startW) },
      res: res.list, resU: resU.list, conflicts: res.conflicts,
      cost: prog.cost, cur: curText(project.cur), weightBy: prog.by, weightAsked: prog.asked, pct: prog.pct, anyPct: prog.any, anyActual: anyActual,
      evm: evm,
      counts: {
        activities: acts.length, critical: critical, late: late.length, lateDays: late.reduce(function (s, k) { return Math.max(s, R[k].late); }, 0), conflicts: res.conflicts.length,
        done: acts.filter(function (k) { return R[k].st === 'done'; }).length, run: acts.filter(function (k) { return R[k].st === 'run'; }).length,
        flagged: flagged.length, lateU: acts.filter(function (k) { return R[k].u.late > 0; }).length
      },
      problems: problems
    };
  }
  function days(n) { return n + ' day' + (n === 1 ? '' : 's'); }
  // A finish as a working-day index: the last working day, or a milestone's own.
  function finW(o, D) { return D === 0 && !o.endSide ? o.efW : o.efW - 1; }
  // A phase (or one of its views) carries its own: the span of its items' shown dates.
  function startShown(x) { return x.shS !== undefined ? x.shS : x.D === 0 ? finishShown(x) : x.es; }
  function finishShown(x) {
    if (x.shF !== undefined) return x.shF;
    if (x.D === 0) return x.endSide ? x.es - 1 : x.es;
    return x.ef - 1;
  }
  function msDate(x) { return finishShown(x); }

  /* ══ Resources ══════════════════════════════════════════════════════════
     Man and Machine: capacity is units a day, an assignment is units a day
     on each working day the activity runs. Over-allocated on any day the
     assignments add up past capacity. Money: capacity is the budget, an
     assignment is the activity's cost, spread evenly over its working days;
     over budget when the costs add up past it. Any use outside the
     availability window is flagged. pick gives the dates: the plan, or the
     update (for the histogram drawn with actuals).                         */
  function analyseResources(project, R, acts, problem, C, pick) {
    var list = (project.res || []).map(function (r, k) {
      var from = r.from ? parseDate(r.from) : null, to = r.to ? parseDate(r.to) : null;
      var cap = parseAmount(r.cap);
      var type = RES_TYPES[r.type] ? r.type : 'man';
      var price = type === 'money' ? null : parseAmount(r.price);
      return { k: k, id: r.id, name: String(r.name || ''), type: type, cap: cap != null && !isNaN(cap) ? cap : null,
               price: price != null && !isNaN(price) && price >= 0 ? price : null, cost: 0,
               from: from, to: to, uses: [], load: {}, peak: 0, total: 0, overDays: 0, outside: [], issues: [] };
    });
    var byId = {};
    list.forEach(function (r) { byId[r.id] = r; });
    var rows = project.rows || [];
    acts.forEach(function (k) {
      var x = R[k], o = pick(x), asg = rows[k].asg || [];
      var workDays = [];
      for (var d = o.es; d < o.ef; d++) if (C.isWork(d)) workDays.push(d);
      if (o.ef > o.es && !workDays.length) workDays.push(o.es);
      asg.forEach(function (a) {
        var r = byId[a.r];
        if (!r) return;
        var q = a.q;
        if (r.type === 'money') {
          if (q == null) { problem(k, 'res', r.name + ' is money: put the cost in brackets, e.g. ' + r.name + '[5000].', 'warn'); q = 0; }
          r.total += q;
          r.cost += q;
          if (pick(x) === x) x.cost += q;
          r.uses.push({ row: k, q: q });
          if (workDays.length) workDays.forEach(function (d) { r.load[d] = (r.load[d] || 0) + q / workDays.length; });
          else r.load[o.es] = (r.load[o.es] || 0) + q;
        } else {
          if (q == null) q = 1;
          r.uses.push({ row: k, q: q });
          workDays.forEach(function (d) { r.load[d] = (r.load[d] || 0) + q; });
          r.total += q * x.D;
          if (r.price != null) { r.cost += q * x.D * r.price; if (pick(x) === x) x.cost += q * x.D * r.price; }
        }
        var first = o.es, last = o.ef > o.es ? o.ef - 1 : o.es;
        if ((r.from != null && first < r.from) || (r.to != null && last > r.to)) r.outside.push(k);
      });
    });
    var conflicts = [];
    list.forEach(function (r) {
      var ds = Object.keys(r.load).map(Number).sort(function (a, b) { return a - b; });
      r.days = ds;
      ds.forEach(function (d) { if (r.load[d] > r.peak) r.peak = r.load[d]; });
      if (r.type === 'money') {
        if (r.cap != null && r.total > r.cap + 1e-9) r.issues.push({ kind: 'budget', msg: 'Spending on ' + r.name + ' runs ' + moneyWrap(roundNice(r.total - r.cap), project.cur, false) + ' past its budget.' });
      } else if (r.cap != null) {
        var over = ds.filter(function (d) { return r.load[d] > r.cap + 1e-9; });
        r.overDays = over.length;
        r.overSet = {};
        over.forEach(function (d) { r.overSet[d] = 1; });
        if (over.length) {
          r.firstOver = over[0];
          r.issues.push({ kind: 'over', msg: 'Demand for ' + r.name + ' passes the capacity of ' + roundNice(r.cap) + ' on ' + over.length + ' day' + (over.length === 1 ? '' : 's') + ', first on ' + fmt(over[0]) + '.' });
        }
      }
      if (r.outside.length) r.issues.push({ kind: 'window', msg: r.name + ' is used outside its availability by ' + r.outside.map(function (k) { return R[k].code; }).join(', ') + '.' });
      r.issues.forEach(function (is) { conflicts.push({ res: r.k, kind: is.kind, msg: is.msg }); });
      r.uses.forEach(function (u) {
        var x = R[u.row], o = pick(x), why = [];
        if (r.type !== 'money' && r.overSet) {
          for (var d = o.es; d < o.ef; d++) if (r.overSet[d]) { why.push('over capacity'); break; }
        }
        if (r.type === 'money' && r.cap != null && r.total > r.cap + 1e-9) why.push('over budget');
        if (r.outside.indexOf(u.row) >= 0) why.push('outside its availability');
        if (why.length && o === x) x.over.push({ res: r.k, name: r.name, why: why });
      });
    });
    return { list: list, conflicts: conflicts };
  }

  /* ══ Progress ═══════════════════════════════════════════════════════════
     A task's weight is its share of the whole, by Cost or by Duration, as
     the project asks (weightBy). By Cost: its Money amounts, plus each Man or
     Machine amount a day times its days times the resource's unit price;
     with no cost anywhere it falls back to Duration. By Duration: its share
     of the working days of every task (a milestone weighs nothing). A task's
     % complete is what was typed (blank is 0, done is 100); a phase's, and
     the project's, is the weighted average of the tasks under it:
     sum(weight x %) / sum(weight), or the plain average when none of them
     carries any weight (only milestones, say).                              */
  function progress(R, ol, acts, n, asked) {
    var cost = 0, dsum = 0, any = false;
    acts.forEach(function (k) { cost += R[k].cost; dsum += R[k].D > 0 ? R[k].D : 0; if (R[k].pctIn != null || R[k].st !== 'todo') any = true; });
    asked = asked === 'duration' ? 'duration' : 'cost';
    var by = asked === 'cost' && cost > 1e-9 ? 'cost' : 'days', tot = by === 'cost' ? cost : dsum;
    function wOf(x) { return by === 'cost' ? x.cost : (x.D > 0 ? x.D : 0); }
    acts.forEach(function (k) {
      var x = R[k];
      x.weight = tot > 0 ? wOf(x) / tot : 0;
      x.pct = x.st === 'done' ? 100 : x.pctIn == null ? 0 : x.pctIn;
    });
    function avg(list) {
      var sw = 0, sp = 0, sa = 0;
      list.forEach(function (x) { sw += x.weight; sp += x.weight * x.pct; sa += x.pct; });
      return sw > 1e-12 ? sp / sw : list.length ? sa / list.length : 0;
    }
    for (var pi = 0; pi < n; pi++) {
      var z = R[pi];
      if (!z.isParent) continue;
      var lv = ol.leaves[pi].map(function (k) { return R[k]; });
      z.cost = lv.reduce(function (s, v) { return s + v.cost; }, 0);
      z.weight = lv.reduce(function (s, v) { return s + v.weight; }, 0);
      z.pct = avg(lv);
      z.pctIn = lv.some(function (v) { return v.pctIn != null || v.st !== 'todo'; }) ? z.pct : null;
    }
    return { cost: cost, by: by, asked: asked, pct: avg(acts.map(function (k) { return R[k]; })), any: any };
  }

  /* ══ Earned value ═══════════════════════════════════════════════════════
     In the money the Resources give, per task and summed up the outline:
       BAC  budget at completion: the task's planned cost.
       PV   planned value: the share of BAC the plan had done by the end of
            the status date (its planned working days so far over its days).
       EV   earned value: BAC x % complete.
       AC   actual cost: what was really spent, from the Actual resources.
            Money: the amount spent so far. Man and Machine: units a day x
            the working days it has run so far x the unit price. A resource
            the Actual resources leave out is taken as planned: a Money
            amount in step with % complete, Man and Machine at the planned
            units a day; a task not started has spent nothing.
       SV   schedule variance: EV - PV.      SPI  schedule performance index: EV / PV.
       CV   cost variance: EV - AC.          CPI  cost performance index: EV / AC.
       ETC  estimate to complete: the work left (BAC - EV) divided by the
            index the project's forecast method names (project.etcBy):
              budget  1: the work left costs what was planned (the overrun
                      so far is not repeated);
              cpi     the project's CPI: it runs as efficiently as so far
                      (PMBOK's usual forecast, and the default);
              cpispi  the project's CPI x SPI: being late costs too.
            The index is the whole project's, so the tasks' ETCs add up to
            the project's. With no index yet (no EV, no AC or no PV), the
            work left is costed as planned (fallback).
       EAC  estimate at completion: AC + ETC.   VAC  BAC - EAC.
       TCPI to-complete performance index: (BAC - EV) / (BAC - AC), the
            efficiency the work left needs to finish on budget.        */
  var ETC_BY = ['budget', 'cpi', 'cpispi'];
  function etcByOf(v) { return ETC_BY.indexOf(v) >= 0 ? v : 'cpi'; }
  function ratio(a, b) { return b > 1e-9 ? a / b : null; }
  function earnedValue(project, R, ol, acts, n, C, ddW, resList) {
    var byId = {};
    resList.forEach(function (r) { byId[r.id] = r; });
    var rows = project.rows || [];
    acts.forEach(function (k) {
      var x = R[k], r = rows[k], u = x.u;
      x.bac = x.cost;
      var doneW = x.D > 0 ? Math.max(0, Math.min(x.D, ddW - x.esW)) : (finW(x, 0) < ddW ? 1 : 0);
      x.pv = x.D > 0 ? x.bac * doneW / x.D : x.bac * doneW;
      x.ev = x.bac * x.pct / 100;
      var ranW = x.st === 'todo' ? 0 : x.st === 'done' ? u.dW : Math.max(0, ddW - u.esW);
      var explicit = [], seen = {}, list = [];
      (r.aAsg || []).forEach(function (a) { if (a && byId[a.r]) explicit.push(a); });
      function given(id) { for (var j = 0; j < explicit.length; j++) if (String(explicit[j].r) === String(id)) return explicit[j]; return null; }
      (r.asg || []).forEach(function (a) { if (a && byId[a.r] && !seen[a.r]) { seen[a.r] = 1; list.push({ r: a.r, plan: a.q }); } });
      explicit.forEach(function (a) { if (!seen[a.r]) { seen[a.r] = 1; list.push({ r: a.r, plan: null, extra: true }); } });
      var ac = 0;
      x.acRes = list.map(function (it) {
        var res = byId[it.r], ex = given(it.r), has = !!ex, cost = 0;
        if (res.type === 'money') {
          var amt = has ? (ex.q == null ? 0 : ex.q) : x.st === 'todo' ? 0 : (it.plan || 0) * x.pct / 100;
          cost = amt;
          it.q = amt;
        } else {
          var rate = has ? (ex.q == null ? 1 : ex.q) : (it.plan == null ? 1 : it.plan);
          it.q = rate;
          cost = res.price != null ? rate * ranW * res.price : 0;
          it.units = rate * ranW;
        }
        ac += cost;
        return { r: res.id, name: res.name, type: res.type, plan: it.plan, q: it.q, units: it.units, given: has, extra: !!it.extra, cost: cost };
      });
      x.ac = ac;
    });
    // The project's indices, then the work left costed by the forecast method.
    var tot = { bac: 0, pv: 0, ev: 0, ac: 0 };
    acts.forEach(function (k) { ['bac', 'pv', 'ev', 'ac'].forEach(function (f) { tot[f] += R[k][f]; }); });
    var by = etcByOf(project.etcBy), cpi = ratio(tot.ev, tot.ac), spi = ratio(tot.ev, tot.pv);
    var div = 1, fallback = false;
    if (by !== 'budget') {
      if (!(cpi > 1e-9) || (by === 'cpispi' && !(spi > 1e-9))) fallback = tot.bac > 1e-9;
      else div = by === 'cpi' ? cpi : cpi * spi;
    }
    function derive(x) {
      x.sv = x.ev - x.pv; x.cv = x.ev - x.ac;
      x.spi = ratio(x.ev, x.pv); x.cpi = ratio(x.ev, x.ac);
      x.vac = x.bac - x.eac;
    }
    acts.forEach(function (k) {
      var x = R[k];
      x.etc = Math.max(0, x.bac - x.ev) / div;
      x.eac = x.ac + x.etc;
      derive(x);
    });
    for (var pi = n - 1; pi >= 0; pi--) {
      var z = R[pi];
      if (!z.isParent) continue;
      var lv = ol.leaves[pi].map(function (k) { return R[k]; });
      ['bac', 'pv', 'ev', 'ac', 'etc', 'eac'].forEach(function (f) { z[f] = lv.reduce(function (s, v) { return s + v[f]; }, 0); });
      derive(z);
    }
    tot.etc = 0; tot.eac = 0;
    acts.forEach(function (k) { tot.etc += R[k].etc; tot.eac += R[k].eac; });
    derive(tot);
    tot.etcBy = by; tot.div = div; tot.fallback = fallback;
    tot.left = Math.max(0, tot.bac - tot.ev);
    tot.tcpi = tot.bac - tot.ac > 1e-9 ? tot.left / (tot.bac - tot.ac) : null;
    return tot;
  }
  /* The project's currency (project.cur): a symbol the reader picked ($, A$, S$, €, £, ¥, Rp, ₹, RM) or
     typed (CHF), or none (''). ONE rule for writing an amount with it, whatever shows the amount:
     a sign symbol sits tight before the figure (A$12,000), a letters code is spaced (Rp 12,000,
     RM 12,000), a symbol the reader typed follows it (12,000 CHF) and a negative leads with a
     minus (−A$1,200). numStr is the figure already formatted without its sign. */
  var CUR_TIGHT = { '$': 1, 'A$': 1, 'S$': 1, '€': 1, '£': 1, '¥': 1, '₹': 1 }, CUR_SPACED = { 'Rp': 1, 'RM': 1 };
  function curText(cur) { return typeof cur === 'string' ? cur.trim().slice(0, 16) : ''; }
  function moneyWrap(numStr, cur, neg) {
    var c = curText(cur), sign = neg ? '\u2212' : '';
    if (!c) return sign + numStr;
    if (CUR_TIGHT[c]) return sign + c + numStr;
    if (CUR_SPACED[c]) return sign + c + '\u00a0' + numStr;
    return sign + numStr + '\u00a0' + c;
  }
  function moneyText(v, cur) {
    if (v == null || !isFinite(v)) return '';
    var a = Math.abs(v);
    if (a < 0.5) return moneyWrap('0', cur, false);
    return moneyWrap(Math.round(a).toLocaleString('en-US'), cur, v < 0);
  }
  function roundNice(v) {
    var a = Math.abs(v);
    var d = a >= 100 ? 0 : a >= 10 ? 1 : 2;
    return Number(v.toFixed(d)).toLocaleString('en-AU', { maximumFractionDigits: d });
  }

  /* ══ The arrow diagram (activity on arrow, AOA) ═════════════════════════
     Each activity is an arrow from a start event to a finish event. Events
     are merged where the logic allows: activities with the same set of
     finish-to-start predecessors leave one event, and an activity whose only
     successors leave one event ends on it. Elsewhere a dashed dummy arrow
     (no time, no work) carries the logic. A link that is not a plain
     finish-to-start (SS, FF, SF, or any lag) is drawn as a labelled dummy
     between the events it ties: a start for S, a finish for F.

     Event times come from the schedule above, in working days from the
     project start: earliest event time (EET) and latest event time (LET),
     for the plan (eet, let) and for the update with the actuals (eetU, letU),
     on the same events and arrows: the logic does not change with progress. */
  function aoa(sched) {
    var R = sched.rows, acts = sched.acts;
    if (!acts.length) return { nodes: [], arrows: [] };
    var inc = {}, plainPred = {}, other = {}, outFromEnd = {}, isAct = {};
    acts.forEach(function (k) { inc[k] = []; plainPred[k] = []; other[k] = []; outFromEnd[k] = false; isAct[k] = true; });
    sched.links.forEach(function (e) {
      if (e.type === 'FS' && !e.lag) plainPred[e.b].push(e.a);
      else {
        other[e.b].push(e);
        if (e.type === 'FS' || e.type === 'FF') outFromEnd[e.a] = true;
      }
    });
    acts.forEach(function (k) {
      var seen = {};
      plainPred[k] = plainPred[k].filter(function (a) { if (seen[a]) return false; seen[a] = 1; return true; }).sort(function (a, b) { return a - b; });
    });
    var p0 = sched.startW;
    // Start events.
    var startKey = {}, keys = {}, keyOrder = [];
    function addKey(key, req, own) {
      if (!keys[key]) { keys[key] = { key: key, req: req, own: own }; keyOrder.push(key); }
      return keys[key];
    }
    addKey('START', [], false);
    acts.forEach(function (k) {
      var x = R[k], pp = plainPred[k];
      var bind = pp.length ? Math.max.apply(null, pp.map(function (a) { return R[a].efW; })) : p0;
      var own = other[k].length > 0 || x.esW > bind;
      var key = own ? 'own:' + k : pp.length ? 'grp:' + pp.join(',') : 'START';
      addKey(key, pp, own);
      startKey[k] = key;
    });
    // Which start events wait on each activity's finish.
    var waits = {};
    acts.forEach(function (k) { waits[k] = []; });
    keyOrder.forEach(function (key) { keys[key].req.forEach(function (a) { if (waits[a].indexOf(key) < 0) waits[a].push(key); }); });
    var needOwnEnd = {};
    acts.forEach(function (k) {
      needOwnEnd[k] = outFromEnd[k] || other[k].some(function (e) { return e.type === 'FF' || e.type === 'SF'; });
    });
    var endKey = {};
    acts.forEach(function (k) {
      if (needOwnEnd[k]) { endKey[k] = 'end:' + k; return; }
      var w = waits[k];
      if (!w.length) { endKey[k] = 'END'; return; }
      var solo = w.filter(function (key) { return keys[key].req.length === 1 && !keys[key].own; })[0];
      if (solo) { endKey[k] = solo; return; }
      if (w.length === 1 && !keys[w[0]].own) { endKey[k] = w[0]; return; }
      endKey[k] = 'end:' + k;
    });

    // Nodes and arrows on keys first.
    var nodes = {}, nodeList = [];
    function node(key) { if (!nodes[key]) { nodes[key] = { key: key, out: [], inn: [] }; nodeList.push(nodes[key]); } return nodes[key]; }
    node('START');
    var arrows = [];
    function arrow(o) { arrows.push(o); return o; }
    acts.forEach(function (k) {
      node(startKey[k]); node(endKey[k]);
      arrow({ kind: 'act', row: k, from: startKey[k], to: endKey[k] });
    });
    node('END');
    // Start events wait on their predecessors' finishes.
    keyOrder.forEach(function (key) {
      var K = keys[key], R0 = K.req;
      if (!R0.length) return;
      var uncovered = R0.filter(function (a) { return endKey[a] !== key; });
      if (!uncovered.length) return;
      // Cover with other events that already mean "these are all done".
      var subs = keyOrder.filter(function (k2) {
        var S = keys[k2];
        if (k2 === key || S.own || S.req.length < 2 || S.req.length > R0.length || (S.req.length === R0.length && !K.own)) return false;
        return S.req.every(function (a) { return R0.indexOf(a) >= 0; });
      }).sort(function (a, b) { return keys[b].req.length - keys[a].req.length; });
      subs.forEach(function (k2) {
        var S = keys[k2], hit = S.req.filter(function (a) { return uncovered.indexOf(a) >= 0; });
        if (hit.length < 2) return;
        arrow({ kind: 'dummy', from: k2, to: key });
        uncovered = uncovered.filter(function (a) { return S.req.indexOf(a) < 0; });
      });
      uncovered.forEach(function (a) { if (endKey[a] !== key) arrow({ kind: 'dummy', from: endKey[a], to: key }); });
    });
    // The other links, as labelled dummies.
    sched.links.forEach(function (e) {
      if (e.type === 'FS' && !e.lag) return;
      var from = e.type === 'FS' || e.type === 'FF' ? endKey[e.a] : startKey[e.a];
      var to = e.type === 'FS' || e.type === 'SS' ? startKey[e.b] : endKey[e.b];
      arrow({ kind: 'link', from: from, to: to, type: e.type, lag: e.lag, link: e, label: e.type + (e.lag ? (e.lag > 0 ? '+' : '−') + Math.abs(e.lag) : '') });
    });
    // An own start event that nothing else feeds hangs off the project start,
    // its delay as the label (a start date, or a predecessor's lead).
    acts.forEach(function (k) {
      var key = startKey[k];
      if (key === 'START') return;
      var fed = arrows.some(function (a) { return a.to === key; });
      if (!fed) arrow({ kind: 'dummy', from: 'START', to: key, delay: R[k].esW - p0 });
    });
    // Two activities between the same two events: the second gets its own finish.
    var pairSeen = {};
    arrows.forEach(function (a) {
      if (a.kind !== 'act') return;
      var pk = a.from + '>' + a.to;
      if (!pairSeen[pk]) { pairSeen[pk] = 1; return; }
      var nk = 'end:' + a.row + ':p';
      node(nk);
      var old = a.to;
      a.to = nk;
      arrows.push({ kind: 'dummy', from: nk, to: old });
      // Its other links from the finish now leave the new event.
      arrows.forEach(function (b) {
        if (b !== a && b.kind === 'link' && b.from === old && b.link && b.link.a === a.row && (b.type === 'FS' || b.type === 'FF')) b.from = nk;
      });
    });
    // Every event but the project's own start and end leads somewhere and comes from somewhere.
    arrows.forEach(function (a) { node(a.from); node(a.to); });
    nodeList.forEach(function (N) {
      if (N.key === 'END') return;
      if (!arrows.some(function (a) { return a.from === N.key; })) arrows.push({ kind: 'dummy', from: N.key, to: 'END' });
    });
    // Drop repeats and self-loops among plain dummies.
    var seenD = {};
    arrows = arrows.filter(function (a) {
      if (a.from === a.to) return false;
      if (a.kind !== 'dummy' || a.delay) return true;
      var k = a.from + '>' + a.to;
      if (seenD[k]) return false;
      seenD[k] = 1; return true;
    });
    // A plain dummy implied by a longer path of plain dummies and activities adds nothing.
    arrows = pruneDummies(arrows);
    nodeList = nodeList.filter(function (N) { return arrows.some(function (a) { return a.from === N.key || a.to === N.key; }) || N.key === 'START' || N.key === 'END'; });
    if (!arrows.some(function (a) { return a.to === 'END'; })) nodeList = nodeList.filter(function (N) { return N.key !== 'END'; });

    // Topological order and numbering.
    var byKey = {};
    nodeList.forEach(function (N) { N.out = []; N.inn = []; byKey[N.key] = N; });
    arrows.forEach(function (a) { byKey[a.from].out.push(a); byKey[a.to].inn.push(a); });
    var indeg = {}, topo = [], q = [];
    nodeList.forEach(function (N) { indeg[N.key] = N.inn.length; if (!N.inn.length) q.push(N); });
    while (q.length) {
      var N = q.shift();
      topo.push(N);
      N.out.forEach(function (a) { if (--indeg[a.to] === 0) q.push(byKey[a.to]); });
    }
    // Rank: the longest run of arrows from the start.
    topo.forEach(function (N) { N.rank = 0; });
    topo.forEach(function (N) { N.out.forEach(function (a) { var M = byKey[a.to]; M.rank = Math.max(M.rank, N.rank + 1); }); });
    // The project end sits alone in the last column.
    var endN = byKey.END;
    if (endN) { var maxR = 0; topo.forEach(function (N) { if (N !== endN) maxR = Math.max(maxR, N.rank); }); endN.rank = Math.max(endN.rank, maxR + 1); }
    // An event that only waits on the project start (a start date, or a task
    // tied by its finish alone) sits just before what leaves it, so the long
    // arrow is its dashed wait and not its work.
    for (var ri = topo.length - 1; ri >= 0; ri--) {
      var W = topo[ri];
      if (W.key === 'START' || W === endN || !W.out.length || !W.inn.length) continue;
      if (!W.inn.every(function (a) { return a.from === 'START'; })) continue;
      var lim = Math.min.apply(null, W.out.map(function (a) { return byKey[a.to].rank; })) - 1;
      if (lim > W.rank) W.rank = lim;
    }

    // Event times, in working days from the start: the plan, then the update.
    function times(pick, finW0, eetK, letK, critK) {
      topo.forEach(function (N) {
        var leave = N.out.filter(function (a) { return a.kind === 'act'; });
        if (N.key === 'START') N[eetK] = 0;
        else if (leave.length) N[eetK] = Math.min.apply(null, leave.map(function (a) { return pick(R[a.row]).esW - p0; }));
        else {
          var t = 0;
          N.inn.forEach(function (a) {
            if (a.kind === 'act') t = Math.max(t, pick(R[a.row]).efW - p0);
            else if (a.kind === 'dummy') t = Math.max(t, byKey[a.from][eetK] + (a.delay || 0));
          });
          N[eetK] = t;
        }
        if (N.key === 'END') N[eetK] = finW0 - p0;
      });
      for (var ti = topo.length - 1; ti >= 0; ti--) {
        var M = topo[ti], let_ = M.key === 'END' ? finW0 - p0 : Infinity;
        M.out.forEach(function (a) {
          if (a.kind === 'act') { var o = pick(R[a.row]); let_ = Math.min(let_, (o.lsW == null ? o.esW : o.lsW) - p0); }
          else if (a.kind === 'dummy') let_ = Math.min(let_, byKey[a.to][letK] - (a.delay || 0));
          else if (a.kind === 'link') let_ = Math.min(let_, byKey[a.to][letK] - (a.lag || 0));
        });
        // Of what arrives, only a deadline binds the event. An activity's own
        // late finish can be held back by a link on its start (SS, SF), which
        // is no limit on the event at its end.
        M.inn.forEach(function (a) {
          var x = R[a.row];
          if (a.kind === 'act' && x.deadline != null) {
            var o = pick(x), c = sched.cal.idx(x.deadline + 1) - (x.D === 0 && !o.endSide ? 1 : 0);
            let_ = Math.min(let_, c - p0);
          }
        });
        if (!isFinite(let_)) let_ = M[eetK];
        M[letK] = let_;
        M[critK] = M[letK] - M[eetK] <= 0;
      }
    }
    times(function (x) { return x; }, sched.finishW, 'eet', 'let', 'critical');
    times(function (x) { return x.u; }, sched.upd.finishW, 'eetU', 'letU', 'criticalU');
    arrows.forEach(function (a) {
      if (a.kind === 'act') { var x = R[a.row]; a.critical = x.critical; a.dur = x.D; a.criticalU = !!x.u.critical; a.durU = x.u.dW; return; }
      if (a.kind === 'link') { a.critical = !!a.link.critical; a.criticalU = !!a.link.criticalU; return; }
      var T = byKey[a.from], H = byKey[a.to];
      a.critical = T.critical && H.critical && T.eet + (a.delay || 0) === H.eet;
      a.criticalU = T.criticalU && H.criticalU && T.eetU + (a.delay || 0) === H.eetU;
    });
    // Number the events in order: by column, then time.
    var numbered = topo.slice().sort(function (a, b) { return a.rank - b.rank || a.eet - b.eet || topo.indexOf(a) - topo.indexOf(b); });
    numbered.forEach(function (N, i) { N.num = i + 1; });
    return { nodes: numbered, arrows: arrows, byKey: byKey, nW: sched.cal.nW };
  }
  /* ══ The node diagram (activity on node, AON) ═══════════════════════════
     Each activity is a node and each link an arrow between two of them, as
     the schedule expanded it (a link to a phase reaches every task in it).
     A node's rank is the longest chain of links before it, so every arrow
     runs from a lower rank to a higher one.                                */
  function aon(sched) {
    var R = sched.rows, rank = {};
    sched.acts.forEach(function (k) { rank[k] = 0; });
    sched.order.forEach(function (k) { R[k].succs.forEach(function (e) { rank[e.b] = Math.max(rank[e.b], rank[k] + 1); }); });
    var nodes = sched.acts.map(function (k) { return { key: 'a' + k, row: k, rank: rank[k], critical: R[k].critical, criticalU: !!R[k].u.critical }; });
    var arrows = sched.links.map(function (e) {
      return { kind: 'link', from: 'a' + e.a, to: 'a' + e.b, type: e.type, lag: e.lag, src: e.src, critical: !!e.critical, criticalU: !!e.criticalU };
    });
    return { nodes: nodes, arrows: arrows, nW: sched.cal.nW };
  }

  // Drop a plain dummy a->b when b can be reached from a another way.
  function pruneDummies(arrows) {
    var keep = arrows.slice();
    for (var i = keep.length - 1; i >= 0; i--) {
      var d = keep[i];
      if (d.kind !== 'dummy' || d.delay) continue;
      var rest = keep.filter(function (a, j) { return j !== i; });
      if (reach(rest, d.from, d.to)) keep = rest;
    }
    return keep;
  }
  function reach(arrows, from, to) {
    var adj = {};
    arrows.forEach(function (a) { if (a.kind !== 'link') (adj[a.from] = adj[a.from] || []).push(a.to); });
    var seen = {}, st = [from];
    while (st.length) {
      var u = st.pop();
      if (u === to) return true;
      if (seen[u]) continue;
      seen[u] = 1;
      (adj[u] || []).forEach(function (v) { st.push(v); });
    }
    return false;
  }

  var api = {
    TYPES: TYPES, RES_TYPES: RES_TYPES, MONTHS: MONTHS, DOW: DOW, WEEKEND_OK: WEEKEND_OK,
    dayOf: dayOf, ymd: ymd, iso: iso, fmt: fmt, today: today, parseDate: parseDate, fromExcelSerial: fromExcelSerial,
    parseDays: parseDays, parseAmount: parseAmount, parsePct: parsePct, dow: dow, normCal: normCal, calendar: calendar, etcByOf: etcByOf, ETC_BY: ETC_BY,
    outline: outline, parseLinkText: parseLinkText, linkText: linkText, linkLabel: linkLabel,
    parseAssignText: parseAssignText, resType: resType,
    findCycle: findCycle, loopWith: loopWith, schedule: schedule, aoa: aoa, aon: aon,
    agreeProgress: agreeProgress, startShown: startShown, finishShown: finishShown, finW: finW, msDate: msDate, roundNice: roundNice,
    curText: curText, moneyWrap: moneyWrap, moneyText: moneyText
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.PSched = api;
})(typeof window !== 'undefined' ? window : globalThis);
