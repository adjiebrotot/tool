/* Project Scheduler: the scheduling engine.

   Pure functions, no page: the page (script.js), the file reader and the
   audit (_audit/run.mjs) all call the same code. Loaded in the browser as
   window.PSched, and in Node through module.exports.

   ── Days ──────────────────────────────────────────────────────────────────
   A date is a whole day number: days since 1 January 1970 (UTC), so there is
   no time zone and no daylight saving in the maths. A duration is a count of
   calendar days, weekends included. Weekly and monthly views only change how
   the result is drawn, never what is stored.

   The schedule works on day BOUNDARIES. An activity that starts on day s and
   lasts d days runs from boundary s (the morning of day s) to boundary
   s + d (the morning after its last day). So its early start ES = s, its
   early finish EF = s + d, and the finish date a reader sees is EF - 1.
   A milestone lasts 0 days and sits on one boundary: it reads as the day
   before when it follows a finish (it happens at the end of that day), and
   as the day itself otherwise.

   ── Links (precedence) ────────────────────────────────────────────────────
   lag L in days, negative for a lead:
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
   Forward pass in topological order gives ES and EF; the project finishes
   at the latest EF. Backward pass from there gives LF (capped by any
   deadline) and LS = LF - d. Total float = LS - ES; an activity is critical
   when its total float is 0 or less (less only when a deadline is missed).
   Free float is the slack before the earliest successor link binds.

   ── The fields a reader enters ────────────────────────────────────────────
   Start: optional where predecessors set it; with predecessors it is a
   "start no earlier than" date. Finish is the day the task finishes, so it
   always agrees with the Duration: give any two of Start, Finish and
   Duration and the third follows.
     Start + Duration            Finish = Start + Duration - 1
     Start + Finish              Duration = Finish - Start + 1
     Finish + Duration           Start = Finish - Duration + 1: planned back
                                 from the Finish. With predecessors it is a
                                 "finish no earlier than" date, as a Start is
                                 a "start no earlier than" one.
     Finish only                 the activity runs from its start to Finish.
     All three                   Start and Duration are used, and a Finish
                                 that does not agree with them is flagged.
   A typed date the links do not keep is flagged on its cell (a problem of
   kind 'held', naming the predecessor that holds it), so a Start or Finish
   a reader sees beside the Scheduled start and finish never disagrees with
   them unsaid. agreeRow() settles a row that was given all three at once (a
   paste, a file, an AI link) the way the schedule reads it.
   Deadline: optional, the target, never a date the task is planned on. Once
   there, it caps the backward pass, so a task that runs past it is flagged
   late by the days it does and its float goes negative along its chain.

   A project saved before Deadline existed (v below 2) wrote a deadline as a
   Finish beside a Duration. migrateDeadline() reads such a project the way
   it was meant, and schedule() does so by itself for one handed to it.     */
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

  /* ══ Projects saved before Deadline ═════════════════════════════════════
     Until v 2 a Finish beside a Duration (or on a milestone) was the task's
     deadline. Read so, each such row's Finish becomes its Deadline, and the
     plan stays the plan it was: where the task has a Start or predecessors
     its Finish is cleared, as its length and links set its dates; where it
     has neither it was planned back from that Finish, so the Finish stays
     as well. A row that already has a Deadline is left as it is, and so is
     every other way of entering a task. Returns a new project, marked v 2;
     the one given is not changed.                                          */
  function migrateDeadline(project) {
    var p = {}, k;
    for (k in project) if (Object.prototype.hasOwnProperty.call(project, k)) p[k] = project[k];
    var rows = (project.rows || []).map(function (r) { var o = {}; for (var q in r) if (Object.prototype.hasOwnProperty.call(r, q)) o[q] = r[q]; return o; });
    p.rows = rows;
    p.v = 2;
    if (!rows.length) return p;
    var ol = outline(rows), idx = indexOf(rows), linked = {};
    expandLinks(p, ol, idx).list.forEach(function (e) { linked[e.b] = 1; });
    rows.forEach(function (r, i) {
      if (ol.isParent[i] || r.deadline || !r.finish) return;
      var f = parseDate(r.finish);
      if (f == null) return;
      var d = parseDays(r.dur), known = !!r.ms || (d != null && !isNaN(d) && d >= 0);
      if (!known) return;
      r.deadline = iso(f);
      if (r.start || linked[i]) r.finish = '';
    });
    return p;
  }

  /* ══ All three at once ══════════════════════════════════════════════════
     A row given Start, Finish and Duration together (a paste, a file, an AI
     link) that do not agree is settled the way schedule() reads it: Start
     and Duration stand and the Finish goes, so it follows them. Rows that
     agree, or lack one of the three, are left as they are. Changes the row;
     returns null, or { was, now }: the Finish dropped and the one that
     follows. A milestone's Finish is its Start.                            */
  function agreeRow(r) {
    if (!r || !r.start || !r.finish) return null;
    var s = parseDate(r.start), f = parseDate(r.finish);
    if (s == null || f == null) return null;
    var d = parseDays(r.dur), ms = !!r.ms || d === 0;
    if (!ms && (d == null || isNaN(d) || d < 0)) return null;
    var want = ms ? s : s + Math.round(d) - 1;
    if (want === f) return null;
    var was = r.finish;
    r.finish = '';
    return { was: was, now: iso(want) };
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
                schedule. Above 0: started, so a blank Actual start does.
                Below 100: not done, so the Actual finish goes.
       null     a row read whole (a file, a paste): an Actual finish wins,
                else % complete.
     x is the task as scheduled (schedule()'s row): a date the reader has not
     given is its start or finish as shown, and its days are what a date
     keeps when the other moves. Changes the row; returns what changed, in
     order, each { key, day, sched } (day: the date set, as a day number;
     sched: it is the scheduled one). Dates
     that are not dates, and phases, are left alone.                       */
  function agreeProgress(r, x, f) {
    var out = [];
    if (!r || (x && x.isParent)) return out;
    var s0 = x && x.es != null ? startShown(x) : null, f0 = x && x.es != null ? finishShown(x) : null;
    var len = Math.max(1, x && x.D > 0 ? x.D : 1);
    function day(v) { return v ? parseDate(v) : null; }
    var as = day(r.aStart), af = day(r.aFinish), bad = (r.aStart && as == null) || (r.aFinish && af == null);
    if (bad) return out;
    var p = parsePct(r.pct);
    if (p != null && isNaN(p)) return out;
    if (f == null) f = af != null ? 'aFinish' : p != null ? 'pct' : null;
    // sched: the date is the one the schedule gives, so the page can say so.
    function set(k, d, key) { r[k] = iso(d); out.push({ key: key, day: d, sched: d === (k === 'aStart' ? s0 : f0) }); }
    function done() {
      if (p !== 100) { r.pct = 100; p = 100; out.push({ key: 'pct100' }); }
    }
    // A blank Actual start for a task under way or done: the scheduled start, never after the Actual finish.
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
     project: { v: 2, rows:[{id, lvl, name, start, finish, deadline, dur, ms, asg:[{r, q}]}],
                links:[{from, to, type, lag}], res:[{id, name, type, cap, from, to}] }
     Returns everything the views draw; see the fields set below.           */
  function schedule(project, opts) {
    opts = opts || {};
    if (!(+project.v >= 2)) project = migrateDeadline(project);
    var rows = project.rows || [], n = rows.length;
    var ol = outline(rows), idx = indexOf(rows);
    var R = rows.map(function (r, i) {
      return {
        i: i, id: r.id, code: ol.code[i], level: ol.level[i], parent: ol.parent[i], isParent: ol.isParent[i],
        name: String(r.name == null ? '' : r.name), errors: [], warns: [],
        start: null, finish: null, dur: null, ms: !!r.ms,
        D: null, es: null, ef: null, ls: null, lf: null, tf: null, ff: null,
        critical: false, endSide: false, deadline: null, late: 0, anchored: false, finAt: false, fill: false,
        preds: [], succs: [], over: [], cost: 0, weight: 0, pctIn: null, pct: 0, aStart: null, aFinish: null
      };
    });
    var problems = [];
    function problem(i, col, msg, level, kind) {
      var it = { row: i, col: col, msg: msg, level: level || 'error' };
      if (kind) it.kind = kind;
      problems.push(it);
      if (i != null && R[i]) (level === 'warn' ? R[i].warns : R[i].errors).push({ col: col, msg: msg });
    }

    // Read the fields.
    rows.forEach(function (r, i) {
      var x = R[i];
      if (!x.name.trim()) problem(i, 'name', 'Give this row a name.', 'warn');
      if (x.isParent) return;
      var s = r.start ? parseDate(r.start) : null, f = r.finish ? parseDate(r.finish) : null;
      if (r.start && s == null) problem(i, 'start', 'Start "' + r.start + '" is not a date.');
      if (r.finish && f == null) problem(i, 'finish', 'Finish "' + r.finish + '" is not a date.');
      var dl = r.deadline ? parseDate(r.deadline) : null;
      if (r.deadline && dl == null) problem(i, 'deadline', 'Deadline "' + r.deadline + '" is not a date.');
      x.deadline = dl;
      var d = parseDays(r.dur);
      if (d != null && (isNaN(d) || d < 0)) { problem(i, 'dur', 'Duration must be a number of days, 0 or more.'); d = null; }
      else if (d != null && Math.round(d) !== d) { problem(i, 'dur', 'Duration is counted in whole days, so ' + d + ' was rounded to ' + Math.round(d) + '.', 'warn'); d = Math.round(d); }
      x.start = s; x.finish = f; x.dur = d;
      if (x.ms && d != null && d > 0) problem(i, 'dur', 'A milestone takes no time, so its duration of ' + d + ' days is not used.', 'warn');
      if (d === 0 && !x.ms) x.ms = true;            // a zero-length activity is a milestone
      // % complete, typed on a task; a phase's is worked out from the tasks under it.
      var pc = parsePct(r.pct);
      if (pc != null && isNaN(pc)) problem(i, 'pct', '% complete "' + r.pct + '" is not a number from 0 to 100.');
      else if (pc != null && (pc < 0 || pc > 100)) { problem(i, 'pct', '% complete ' + pc + ' was held between 0 and 100.', 'warn'); x.pctIn = Math.max(0, Math.min(100, pc)); }
      else x.pctIn = pc;
      // Actual start and Actual finish: when the work really began and ended. They never move
      // the plan; the S-Curve Generator draws its Actual line from them.
      var as = r.aStart ? parseDate(r.aStart) : null, af = r.aFinish ? parseDate(r.aFinish) : null;
      if (r.aStart && as == null) problem(i, 'aStart', 'Actual start "' + r.aStart + '" is not a date.');
      if (r.aFinish && af == null) problem(i, 'aFinish', 'Actual finish "' + r.aFinish + '" is not a date.');
      if (as != null && af != null && af < as) { problem(i, 'aFinish', 'Actual finish is before Actual start, so the two were swapped.', 'warn'); var tt = as; as = af; af = tt; }
      if (af != null && x.pctIn != null && x.pctIn < 100) problem(i, 'pct', 'The task has an Actual finish but is ' + x.pctIn + '% complete: is it done?', 'warn');
      x.aStart = as; x.aFinish = af;
    });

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
      // Drop the link that closes the loop, and every expansion of it.
      var a = cyc[cyc.length - 2], b = cyc[cyc.length - 1];
      var bad = elist.filter(function (e) { return e.a === a && e.b === b; })[0];
      var src = bad.src;
      dropped.push(src);
      elist = elist.filter(function (e) { return e.src !== src; });
      var Lk = project.links[src];
      problem(idx[Lk.to], 'pred', 'Links go in a circle (' + cyc.map(function (k) { return R[k].code; }).join(' → ') + '), so the link from ' + R[idx[Lk.from]].code + ' is ignored. Remove one link in the loop.');
    }
    elist.forEach(function (e) { R[e.a].succs.push(e); R[e.b].preds.push(e); });

    // Topological order of activities (parents left out).
    var acts = [], indeg = new Array(n).fill(0);
    for (var i0 = 0; i0 < n; i0++) if (!R[i0].isParent) acts.push(i0);
    elist.forEach(function (e) { indeg[e.b]++; });
    var queue = acts.filter(function (k) { return indeg[k] === 0; }), order = [];
    while (queue.length) {
      var u = queue.shift();
      order.push(u);
      R[u].succs.forEach(function (e) { if (--indeg[e.b] === 0) queue.push(e.b); });
    }

    // Duration where it is known before scheduling.
    acts.forEach(function (k) {
      var x = R[k];
      if (x.ms) { x.D = 0; return; }
      if (x.dur != null) { x.D = x.dur; return; }
      if (x.start != null && x.finish != null) {
        x.D = x.finish - x.start + 1;
        if (x.D < 1) { problem(k, 'finish', 'Finish is before Start.'); x.D = 1; }
        return;
      }
      if (x.finish != null) { x.fill = true; return; }      // from its start to Finish
      problem(k, 'dur', 'Enter a Finish date or a Duration.');
      x.D = 1;
    });
    // A Finish beside a known length: with a Start too it is checked against
    // them; without one the task is planned back from it.
    acts.forEach(function (k) {
      var x = R[k];
      if (x.finish == null || x.fill || (x.dur == null && !x.ms)) return;
      if (x.start != null) {
        var want = x.ms ? x.start : x.start + x.D - 1;
        if (want !== x.finish) { x.finOff = true; problem(k, 'finish', 'Finish, ' + fmt(x.finish) + ', does not agree with the Start and Duration, which finish on ' + fmt(want) +
          ', so the Start and Duration are used. Clear one of the three.', 'warn', 'agree'); }
        return;
      }
      x.finAt = true;
      if (!x.preds.length) x.anchored = true;     // planned back from Finish, with nothing before it
    });

    // Where an activity with nothing to start it from goes: the project start.
    var p0 = null;
    acts.forEach(function (k) {
      var x = R[k], s = x.start;
      if (s == null && x.anchored) s = x.ms ? x.finish : x.finish - x.D + 1;
      if (s == null && x.fill && !x.preds.length) s = null;
      if (s != null && (p0 == null || s < p0)) p0 = s;
    });
    if (opts.projectStart != null) p0 = opts.projectStart;
    if (p0 == null) p0 = opts.today != null ? opts.today : today();

    // Forward pass.
    order.forEach(function (k) {
      var x = R[k], cands = [];
      if (x.start != null) cands.push({ t: x.start, end: false, typed: true });
      if (x.finAt) cands.push(x.ms ? { t: x.finish + 1, end: true, typed: true } : { t: x.finish - x.D + 1, end: false, typed: true });
      x.preds.forEach(function (e) {
        var P = R[e.a];
        if (e.type === 'FS') cands.push({ t: P.ef + e.lag, end: true, by: e });
        else if (e.type === 'SS') cands.push({ t: P.es + e.lag, end: false, by: e });
      });
      var startOnly = cands.slice();
      if (!x.fill) {
        x.preds.forEach(function (e) {
          var P = R[e.a];
          if (e.type === 'FF') cands.push({ t: P.ef + e.lag - x.D, end: true, by: e });
          else if (e.type === 'SF') cands.push({ t: P.es + e.lag - x.D, end: false, by: e });
        });
      }
      if (!cands.length) {
        cands.push({ t: p0, end: false });
        if (!x.fill && !x.anchored) problem(k, 'start', 'No Start and no predecessor, so this starts on the project start, ' + fmt(p0) + '.', 'warn');
      } else if (x.start == null && !x.anchored) {
        // Nothing starts before the project does: a lead, or a finish-only
        // (FF, SF) link, never pulls an activity ahead of the project start.
        // A Start typed on the row is the reader's own date and stands.
        cands.push({ t: p0, end: false });
      }
      var best = cands[0];
      for (var c = 1; c < cands.length; c++) {
        var q = cands[c];
        if (q.t > best.t || (q.t === best.t && (q.typed || (q.end && !best.typed)))) best = q;
      }
      if (x.fill) {
        // From its start (its links, never before the project start) to the Finish.
        var es = Math.max.apply(null, startOnly.map(function (q) { return q.t; }).concat([p0]));
        var ef = x.finish + 1;
        x.preds.forEach(function (e) {
          var P = R[e.a];
          if (e.type === 'FF') ef = Math.max(ef, P.ef + e.lag);
          else if (e.type === 'SF') ef = Math.max(ef, P.es + e.lag);
        });
        if (ef <= es) {
          problem(k, 'finish', 'Its start, ' + fmt(es) + ', is after the Finish entered, so it is given 1 day. Enter a Duration instead.', 'warn', 'held');
          ef = es + 1;
        } else if (ef > x.finish + 1) {
          problem(k, 'finish', 'A predecessor holds its finish to ' + fmt(ef - 1) + ', past the Finish entered.', 'warn', 'held');
        }
        x.es = es; x.D = ef - es; x.ef = ef; x.endSide = false;
        return;
      }
      x.es = best.t; x.ef = best.t + x.D; x.endSide = x.D === 0 && best.end;
      if (x.finAt && finishShown(x) > x.finish) problem(k, 'finish', 'A predecessor holds its finish to ' + fmt(finishShown(x)) + ', past the Finish entered.', 'warn', 'held');
      // A typed Start the links push later: the Start cell and the Scheduled start would
      // disagree, so say which link holds it, and what that does to a Finish typed beside it.
      if (x.start != null && best.by && startShown(x) > x.start) {
        var who = linkWho(best.by), sh = startShown(x);
        problem(k, 'start', who + ' holds its start to ' + fmt(sh) + ', past the Start entered, ' + fmt(x.start) +
          '. Beside predecessors a Start is the earliest it may begin: clear it to let them set it.', 'warn', 'held');
        if (x.finish != null && !x.finOff && finishShown(x) !== x.finish) {
          problem(k, 'finish', x.dur == null && !x.ms
            ? 'Held to start on ' + fmt(sh) + ' by ' + who + ', it keeps the ' + x.D + ' day' + (x.D === 1 ? '' : 's') + ' from its Start to its Finish and finishes on ' + fmt(finishShown(x)) + ', not on the Finish entered, ' + fmt(x.finish) + '. Clear the Start and enter a Duration to keep the task to its links.'
            : 'Held to start on ' + fmt(sh) + ' by ' + who + ', it finishes on ' + fmt(finishShown(x)) + ', not on the Finish entered, ' + fmt(x.finish) + '. Clear the Finish: it follows the Start and Duration.', 'warn', 'held');
        }
      }
    });
    // "1.2 (Foundations)", or "1.2 (Foundations, start to start +2)": the link that holds a task.
    function linkWho(e) {
      var P = R[e.a], s = P.code + (P.name.trim() ? ' ' + P.name.trim() : '');
      if (e.type === 'FS' && !e.lag) return s;
      return s + ' (' + { FS: 'finish to start', SS: 'start to start', FF: 'finish to finish', SF: 'start to finish' }[e.type] + (e.lag ? (e.lag > 0 ? ' +' : ' −') + Math.abs(e.lag) + ' d' : '') + ')';
    }
    // An activity in a loop that was not broken (should not happen) still gets dates.
    acts.forEach(function (k) { var x = R[k]; if (x.es == null) { x.es = p0; x.D = x.D == null ? 1 : x.D; x.ef = x.es + x.D; } });

    // The project's extent.
    var pStart = null, pFinish = null;
    acts.forEach(function (k) {
      var x = R[k];
      if (pStart == null || x.es < pStart) pStart = x.es;
      if (pFinish == null || x.ef > pFinish) pFinish = x.ef;
    });
    if (pStart == null) { pStart = p0; pFinish = p0; }

    // Backward pass.
    for (var oi = order.length - 1; oi >= 0; oi--) {
      var k2 = order[oi], y = R[k2], lf = pFinish;
      if (y.deadline != null) lf = Math.min(lf, deadlineBoundary(y));
      y.succs.forEach(function (e) {
        var S = R[e.b];
        if (e.type === 'FS') lf = Math.min(lf, S.ls - e.lag);
        else if (e.type === 'SS') lf = Math.min(lf, S.ls - e.lag + y.D);
        else if (e.type === 'FF') lf = Math.min(lf, S.lf - e.lag);
        else lf = Math.min(lf, S.lf - e.lag + y.D);
      });
      y.lf = lf; y.ls = lf - y.D; y.tf = y.ls - y.es;
    }
    // Free float, critical, late.
    acts.forEach(function (k) {
      var x = R[k];
      if (x.ls == null) { x.ls = x.es; x.lf = x.ef; x.tf = 0; }
      var ff = x.succs.length ? Infinity : pFinish - x.ef;
      x.succs.forEach(function (e) {
        var S = R[e.b], sl;
        if (e.type === 'FS') sl = S.es - (x.ef + e.lag);
        else if (e.type === 'SS') sl = S.es - (x.es + e.lag);
        else if (e.type === 'FF') sl = S.ef - (x.ef + e.lag);
        else sl = S.ef - (x.es + e.lag);
        ff = Math.min(ff, sl);
      });
      x.ff = Math.max(0, Math.min(ff, Math.max(x.tf, 0)));
      x.critical = x.tf <= 0;
      if (x.deadline != null) {
        var shown = finishShown(x);
        x.late = Math.max(0, shown - x.deadline);
      }
    });
    // Links: slack, and on the critical path when both ends are and nothing gives.
    elist.forEach(function (e) {
      var P = R[e.a], S = R[e.b], sl;
      if (e.type === 'FS') sl = S.es - (P.ef + e.lag);
      else if (e.type === 'SS') sl = S.es - (P.es + e.lag);
      else if (e.type === 'FF') sl = S.ef - (P.ef + e.lag);
      else sl = S.ef - (P.es + e.lag);
      e.slack = sl;
      e.critical = P.critical && S.critical && sl <= 0;
      e.driving = sl === 0;
    });

    // Phases: the span of their activities.
    for (var pi = n - 1; pi >= 0; pi--) {
      var z = R[pi];
      if (!z.isParent) continue;
      var lv = ol.leaves[pi].map(function (k) { return R[k]; });
      z.es = Math.min.apply(null, lv.map(function (v) { return v.es; }));
      z.ef = Math.max.apply(null, lv.map(function (v) { return v.ef; }));
      z.ls = Math.min.apply(null, lv.map(function (v) { return v.ls; }));
      z.lf = Math.max.apply(null, lv.map(function (v) { return v.lf; }));
      z.D = z.ef - z.es;
      z.tf = Math.min.apply(null, lv.map(function (v) { return v.tf; }));
      z.critical = lv.some(function (v) { return v.critical; });
      z.late = Math.max.apply(null, lv.map(function (v) { return v.late; }));
      z.leafCount = lv.length;
    }
    if (pFinish - pStart > MAX_SPAN) problem(null, 'start', 'The project runs over 100 years. Check the dates for a typo.');

    // Resources, and what each task costs.
    var res = analyseResources(project, R, acts, problem);
    var prog = progress(R, ol, acts, n);

    var critical = acts.filter(function (k) { return R[k].critical; }).length;
    var late = acts.filter(function (k) { return R[k].late > 0; });
    return {
      rows: R, outline: ol, links: elist, dropped: dropped, order: order, acts: acts,
      start: pStart, finish: pFinish, span: pFinish - pStart, p0: p0,
      res: res.list, conflicts: res.conflicts,
      cost: prog.cost, weightBy: prog.by, pct: prog.pct, anyPct: prog.any,
      counts: { activities: acts.length, critical: critical, late: late.length, lateDays: late.reduce(function (s, k) { return Math.max(s, R[k].late); }, 0), conflicts: res.conflicts.length },
      problems: problems
    };
  }
  // The boundary a deadline caps: the end of the deadline day, or for a
  // milestone that reads as its own day (not the end of the one before), the
  // morning of it.
  function deadlineBoundary(x) {
    if (x.D === 0 && !x.endSide) return x.deadline;
    return x.deadline + 1;
  }
  function startShown(x) { return x.D === 0 ? finishShown(x) : x.es; }
  function finishShown(x) {
    if (x.D === 0) return x.endSide ? x.es - 1 : x.es;
    return x.ef - 1;
  }
  function msDate(x) { return finishShown(x); }

  /* ══ Resources ══════════════════════════════════════════════════════════
     Man and Machine: capacity is units a day, an assignment is units a day
     while the activity runs. Over-allocated on any day the assignments add
     up past capacity. Money: capacity is the budget, an assignment is the
     activity's cost, spread evenly over its days; over budget when the costs
     add up past it. Any use outside the availability window is flagged. */
  function analyseResources(project, R, acts, problem) {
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
      var x = R[k], asg = rows[k].asg || [];
      asg.forEach(function (a) {
        var r = byId[a.r];
        if (!r) return;
        var q = a.q;
        if (r.type === 'money') {
          if (q == null) { problem(k, 'res', r.name + ' is money: put the cost in brackets, e.g. ' + r.name + '[5000].', 'warn'); q = 0; }
          r.total += q;
          r.cost += q;
          x.cost += q;
          r.uses.push({ row: k, q: q });
          if (x.D > 0) for (var d = x.es; d < x.ef; d++) r.load[d] = (r.load[d] || 0) + q / x.D;
          else r.load[x.es] = (r.load[x.es] || 0) + q;
        } else {
          if (q == null) q = 1;
          r.uses.push({ row: k, q: q });
          for (var d2 = x.es; d2 < x.ef; d2++) r.load[d2] = (r.load[d2] || 0) + q;
          r.total += q * x.D;
          // Its cost: the amount a day, for each of its days, at the resource's unit price.
          if (r.price != null) { r.cost += q * x.D * r.price; x.cost += q * x.D * r.price; }
        }
        var first = x.es, last = x.D > 0 ? x.ef - 1 : x.es;
        if ((r.from != null && first < r.from) || (r.to != null && last > r.to)) r.outside.push(k);
      });
    });
    var conflicts = [];
    list.forEach(function (r) {
      var days = Object.keys(r.load).map(Number).sort(function (a, b) { return a - b; });
      r.days = days;
      days.forEach(function (d) { if (r.load[d] > r.peak) r.peak = r.load[d]; });
      if (r.type === 'money') {
        if (r.cap != null && r.total > r.cap + 1e-9) {
          r.issues.push({ kind: 'budget', msg: r.name + ' is over budget by ' + roundNice(r.total - r.cap) + '.' });
        }
      } else if (r.cap != null) {
        var over = days.filter(function (d) { return r.load[d] > r.cap + 1e-9; });
        r.overDays = over.length;
        r.overSet = {};
        over.forEach(function (d) { r.overSet[d] = 1; });
        if (over.length) {
          r.firstOver = over[0];
          r.issues.push({ kind: 'over', msg: r.name + ' is needed beyond its capacity of ' + roundNice(r.cap) + ' on ' + over.length + ' day' + (over.length === 1 ? '' : 's') + ', first on ' + fmt(over[0]) + '.' });
        }
      }
      if (r.outside.length) {
        r.issues.push({ kind: 'window', msg: r.name + ' is used outside its availability by ' + r.outside.map(function (k) { return R[k].code; }).join(', ') + '.' });
      }
      r.issues.forEach(function (is) { conflicts.push({ res: r.k, kind: is.kind, msg: is.msg }); });
      // Mark the activities that meet each issue.
      r.uses.forEach(function (u) {
        var x = R[u.row], why = [];
        if (r.type !== 'money' && r.overSet) {
          for (var d = x.es; d < x.ef; d++) if (r.overSet[d]) { why.push('over capacity'); break; }
        }
        if (r.type === 'money' && r.cap != null && r.total > r.cap + 1e-9) why.push('over budget');
        if (r.outside.indexOf(u.row) >= 0) why.push('outside its availability');
        if (why.length) x.over.push({ res: r.k, name: r.name, why: why });
      });
    });
    return { list: list, conflicts: conflicts };
  }
  /* ══ Progress ═══════════════════════════════════════════════════════════
     A task's weight is its share of the cost of every task: its Money
     amounts, plus each Man or Machine amount a day times its days times the
     resource's unit price. With no cost anywhere, the weight is its share of
     the days of every task instead. A task's % complete is what was typed
     (blank is 0); a phase's, and the project's, is the weighted average of
     the tasks under it: sum(weight x %) / sum(weight), or the plain average
     when none of them carries any weight (only milestones, say). */
  function progress(R, ol, acts, n) {
    var cost = 0, days = 0, any = false;
    acts.forEach(function (k) { cost += R[k].cost; days += R[k].D > 0 ? R[k].D : 0; if (R[k].pctIn != null) any = true; });
    var by = cost > 1e-9 ? 'cost' : 'days', tot = by === 'cost' ? cost : days;
    function wOf(x) { return by === 'cost' ? x.cost : (x.D > 0 ? x.D : 0); }
    acts.forEach(function (k) { var x = R[k]; x.weight = tot > 0 ? wOf(x) / tot : 0; x.pct = x.pctIn == null ? 0 : x.pctIn; });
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
      z.pctIn = lv.some(function (v) { return v.pctIn != null; }) ? z.pct : null;
    }
    return { cost: cost, by: by, pct: avg(acts.map(function (k) { return R[k]; })), any: any };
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

     Event times come from the schedule above, in days from the project
     start: earliest event time (EET) and latest event time (LET).           */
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
    var p0 = sched.start;
    // Start events.
    var startKey = {}, keys = {}, keyOrder = [];
    function addKey(key, req, own) {
      if (!keys[key]) { keys[key] = { key: key, req: req, own: own }; keyOrder.push(key); }
      return keys[key];
    }
    addKey('START', [], false);
    acts.forEach(function (k) {
      var x = R[k], pp = plainPred[k];
      var bind = pp.length ? Math.max.apply(null, pp.map(function (a) { return R[a].ef; })) : p0;
      var own = other[k].length > 0 || x.es > bind;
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
      if (!fed) arrow({ kind: 'dummy', from: 'START', to: key, delay: R[k].es - p0 });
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

    // Event times from the schedule, in days from the start.
    topo.forEach(function (N) {
      var leave = N.out.filter(function (a) { return a.kind === 'act'; });
      if (N.key === 'START') N.eet = 0;
      else if (leave.length) N.eet = Math.min.apply(null, leave.map(function (a) { return R[a.row].es - p0; }));
      else {
        var t = 0;
        N.inn.forEach(function (a) {
          if (a.kind === 'act') t = Math.max(t, R[a.row].ef - p0);
          else if (a.kind === 'dummy') t = Math.max(t, byKey[a.from].eet + (a.delay || 0));
        });
        N.eet = t;
      }
      if (N.key === 'END') N.eet = sched.finish - p0;
    });
    for (var ti = topo.length - 1; ti >= 0; ti--) {
      var M = topo[ti], let_ = M.key === 'END' ? sched.finish - p0 : Infinity;
      M.out.forEach(function (a) {
        if (a.kind === 'act') let_ = Math.min(let_, R[a.row].ls - p0);
        else if (a.kind === 'dummy') let_ = Math.min(let_, byKey[a.to].let - (a.delay || 0));
        else if (a.kind === 'link') let_ = Math.min(let_, byKey[a.to].let - (a.lag || 0));
      });
      // Of what arrives, only a deadline binds the event. An activity's own
      // late finish can be held back by a link on its start (SS, SF), which
      // is no limit on the event at its end.
      M.inn.forEach(function (a) { if (a.kind === 'act' && R[a.row].deadline != null) let_ = Math.min(let_, deadlineBoundary(R[a.row]) - p0); });
      if (!isFinite(let_)) let_ = M.eet;
      M.let = let_;
      M.critical = M.let - M.eet <= 0;
    }
    arrows.forEach(function (a) {
      if (a.kind === 'act') { a.critical = R[a.row].critical; a.dur = R[a.row].D; return; }
      if (a.kind === 'link') { a.critical = !!a.link.critical; return; }
      var T = byKey[a.from], H = byKey[a.to];
      a.critical = T.critical && H.critical && T.eet + (a.delay || 0) === H.eet;
    });
    // Number the events in order: by column, then time.
    var numbered = topo.slice().sort(function (a, b) { return a.rank - b.rank || a.eet - b.eet || topo.indexOf(a) - topo.indexOf(b); });
    numbered.forEach(function (N, i) { N.num = i + 1; });
    return { nodes: numbered, arrows: arrows, byKey: byKey };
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
    var nodes = sched.acts.map(function (k) { return { key: 'a' + k, row: k, rank: rank[k], critical: R[k].critical }; });
    var arrows = sched.links.map(function (e) {
      return { kind: 'link', from: 'a' + e.a, to: 'a' + e.b, type: e.type, lag: e.lag, src: e.src, critical: !!e.critical };
    });
    return { nodes: nodes, arrows: arrows };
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
    TYPES: TYPES, RES_TYPES: RES_TYPES, MONTHS: MONTHS,
    dayOf: dayOf, ymd: ymd, iso: iso, fmt: fmt, today: today, parseDate: parseDate, fromExcelSerial: fromExcelSerial,
    parseDays: parseDays, parseAmount: parseAmount, parsePct: parsePct,
    outline: outline, parseLinkText: parseLinkText, linkText: linkText, linkLabel: linkLabel,
    parseAssignText: parseAssignText, resType: resType,
    findCycle: findCycle, loopWith: loopWith, schedule: schedule, aoa: aoa, aon: aon,
    agreeRow: agreeRow, agreeProgress: agreeProgress, startShown: startShown, finishShown: finishShown, msDate: msDate, roundNice: roundNice, migrateDeadline: migrateDeadline
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.PSched = api;
})(typeof window !== 'undefined' ? window : globalThis);
