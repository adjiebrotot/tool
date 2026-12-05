/* Project workspace: the page the Gantt Chart Maker, the Network Diagram
   Maker and the S-Curve Generator share (it was the Project Scheduler's).

   One project, held in P and saved by the mini cache (Persist) as it changes:
     { v, name, start, rows:[{ id, lvl, name, start, finish, deadline, dur, ms, asg:[{r, q}], col, pct }],
       links:[{ from, to, type, lag }], res:[{ id, name, type, cap, price, from, to }], nextId,
       lay: { arrow, node, fit } }
   Finish is the day a task finishes, and agrees with its Duration;
   deadline is the target, apart from it (engine.js). A project saved before
   v 2 kept a deadline as a Finish beside a Duration: clean() reads it so
   (PSched.migrateDeadline), whether it comes from the cache, a file or a link.
   pct (a task's % complete, 0 to 100) and price (a Man or Machine
   resource's unit price) are there only once entered: a project saved
   before them has neither, and reads as nothing done and nothing priced.
   lay is there only once the reader has moved a node of the arrow or the
   node diagram, or pressed Compact: where each node stands (arrange.js). A
   project without it draws its diagrams as they always were drawn.
   Rows, links and resources refer to each other by id, never by WBS code, so
   a code can change (a row indented, moved, deleted) and every link still
   points where it did. Dates are kept as YYYY-MM-DD, durations in days.

   Every edit goes: P changes, the engine schedules it (PSched.schedule), and
   the table, the summary and the open view are drawn from that schedule. A
   link drawn by dragging on a chart, a bar moved or stretched on the Gantt
   chart, a task edited in the box a click on a chart opens, and the whole
   schedule moved from the toolbar's Start, are edits like any other: they
   change P, so the four views always show the same project.              */
(function () {
  'use strict';
  var PS = window.PSched, D = window.PSDraw, F = window.PSFile, Q = window.PSPresets, Arr = window.PSArrange;
  /* The page this runs on (window.PS_PAGE, set by the page before this file):
       tool     its folder: gantt-chart-maker, network-diagram-maker or s-curve-generator
       ns       its mini cache (Persist) namespace; the Gantt Chart Maker keeps the
                Project Scheduler's, so a reader's work from before the split opens there
       summary  'gantt', 'network' or false (the page draws its own answer)
       views    extra views the page adds beside the four built in: { name: { draw(P, S, api) } }
       onRefresh(P, S, api), extraSave(P), extraRestore(o) (returns the project) optional.
     The views a page has are the options of its View switch. A part of the page
     that belongs to a view this page does not have is a stand-in (ghost): it
     takes every call and shows nothing, so one script serves the three tools. */
  var PAGE = window.PS_PAGE || {};
  var TOOL = PAGE.tool || 'gantt-chart-maker';
  var ghosts = {};
  function ghost() { var g = document.createElement('div'); g.checked = false; g.value = ''; g.__ghost = true; return g; }
  var $ = function (id) { return document.getElementById(id) || ghosts[id] || (ghosts[id] = ghost()); };
  function has(id) { return !!document.getElementById(id); }
  var NS = PAGE.ns || TOOL;
  var XVIEWS = PAGE.views || {};

  var P = null;        // the project
  var S = null;        // its schedule
  var AOA = null;      // its arrow network, built when the arrow view is drawn
  var AON = null;      // its node network, built when the node view is drawn
  var sel = null;      // the id of the selected row
  var hist = [], fut = [];
  var persist = null;
  var gZoom = { day: 1, week: 1, month: 1 }, nZoom = { arrow: null, node: null };
  var lastA = null;    // the arrow diagram as last drawn: { A: its network, R: its drawing }
  var lastN = null;    // the node diagram as last drawn: { A: its network, R: its drawing }
  var pin = null;      // a link or an event clicked on a chart: { view, link: { from, to } } or { view, ev: number }
  var pop = null;      // the task open in the editor over a chart: { view, id }
  var hov = null;      // the task or event under the pointer on a chart: { view, k, ev, zone }
  var drag = null;     // a drag on a chart: panning, drawing a link, moving or stretching a bar
  var NSVG = 'http://www.w3.org/2000/svg';

  function blank() { return { v: 2, name: '', start: '', rows: [], links: [], res: [], nextId: 1 }; }
  function newRow(lvl) { return { id: P.nextId++, lvl: lvl || 0, name: '', start: '', finish: '', deadline: '', dur: 1, ms: false, asg: [], col: false }; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  /* ── Dates the reader types or picks ──
     A date cell is a text box that shows the date the way the page writes it
     (3 Mar 2027), or, blank, the date the schedule gives it in italics. The
     reader types a day they know in SharedDate's DD/MM/YYYY mask
     (data-date-mask, shared.js: 2D/MM/YYYY ... 25/05/2027, never free text),
     read when they press Enter or leave the cell (readDateInput),
     or picks it on the calendar its button opens (the browser's own picker, a
     hidden input type=date). Either way the project keeps YYYY-MM-DD. A value
     from an old file or link that is no date at all is shown as it was
     typed, marked to fix. The project's fields above the table (Project
     start, the toolbar's Start) are SharedDate's typed dates (shared.js),
     whose value is YYYY-MM-DD as well. */
  var DMIN = '1900-01-01', DMAX = '2199-12-31';
  function dateVal(v) { if (!v) return ''; var d = PS.parseDate(v); return d == null ? '' : PS.iso(d); }
  // A whole day within the picker's years: a year still being typed (0002, 0020, 0202) is not one yet.
  function plausible(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= DMIN && v <= DMAX; }
  function dateField(attr, v, label, wrapCls, after) {
    return '<div class="dpick' + (wrapCls ? ' ' + wrapCls : '') + '" data-date-text><input class="cell date" ' + attr + ' value="' + esc(dateShown(v)) + '" aria-label="' + esc(label) + '" autocomplete="off" spellcheck="false" inputmode="numeric" data-date-mask>' +
      '<input type="date" class="dnat" data-date-native tabindex="-1" aria-hidden="true" value="' + esc(dateVal(v)) + '" min="' + DMIN + '" max="' + DMAX + '">' +
      '<button type="button" class="dcal" tabindex="-1" title="Pick on a calendar" aria-label="' + esc(label) + ': pick on a calendar">' + SharedIcon.svg('calendar') + '</button>' + (after || '') + '</div>';
  }
  // A date field as it shows: its date (left alone while it is being typed in), or the hint when blank.
  function paintDate(inp, stored, hint) {
    if (!inp) return;
    if (inp.type === 'date') {
      // A field of the page's (Project start, the toolbar's Start): SharedDate shows it.
      var pv = dateVal(stored);
      if (inp.value !== pv) inp.value = pv;
      if (window.SharedDate) SharedDate.hint(inp, hint || '');
      return;
    }
    if (inp !== document.activeElement) { var txt = dateShown(stored); if (inp.value !== txt) inp.value = txt; }
    if (inp.placeholder !== (hint || '')) inp.placeholder = hint || '';
    var nat = inp.parentNode.querySelector('.dnat'), dv = dateVal(stored);
    if (nat && nat.value !== dv) nat.value = dv;
  }
  /* The calendar button: the picker opens on the day the cell holds, and a
     day picked is written into the cell and read as one typed there. */
  function openCal(btn) {
    var wrap = btn.closest('.dpick'), inp = wrap && wrap.querySelector('.cell.date'), nat = wrap && wrap.querySelector('.dnat');
    if (!inp || !nat || inp.disabled || !nat.showPicker) { if (inp) inp.focus(); return; }
    var dv = readDateInput(window.SharedDate && SharedDate.unmask ? SharedDate.unmask(inp.value) : inp.value) || dateVal(inp.placeholder);
    nat.value = plausible(dv) ? dv : '';
    try { nat.showPicker(); } catch (e) { inp.focus(); }
  }
  function calPicked(nat) {
    var wrap = nat.closest('.dpick'), inp = wrap && wrap.querySelector('.cell.date');
    if (!inp || !plausible(nat.value)) return;
    var mine = document.activeElement === inp;
    // A cell with the focus keeps its history when it is let go of; one without takes it now.
    if (!mine) pushHist();
    inp.value = dateShown(nat.value);
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    if (mine) focusVal = inp.value;
  }
  function gran() { return $('scaleSel').value || 'day'; }
  function view() { return $('viewSel').value || 'table'; }

  /* ── Reading a project from anywhere (cache, link, file): never throws ── */
  function clean(o) {
    var p = blank();
    if (!o || typeof o !== 'object') return p;
    p.name = typeof o.name === 'string' ? o.name.slice(0, 120) : '';
    p.start = typeof o.start === 'string' ? o.start : '';
    var ids = {}, max = 0;
    (Array.isArray(o.rows) ? o.rows : []).forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      var id = +r.id;
      if (!isFinite(id) || ids[id]) return;
      ids[id] = 1; max = Math.max(max, id);
      var dur = r.dur;
      if (dur != null && dur !== '' && typeof dur !== 'number') dur = String(dur);
      if (dur === '') dur = null;
      p.rows.push({ id: id, lvl: Math.max(0, Math.min(12, Math.floor(+r.lvl || 0))), name: String(r.name == null ? '' : r.name),
        start: r.start ? String(r.start) : '', finish: r.finish ? String(r.finish) : '', deadline: r.deadline ? String(r.deadline) : '', dur: dur == null ? null : dur,
        ms: !!r.ms, asg: Array.isArray(r.asg) ? r.asg.filter(function (a) { return a && a.r != null; }).map(function (a) { return { r: +a.r, q: a.q == null || a.q === '' || !isFinite(+a.q) ? null : +a.q }; }) : [],
        col: !!r.col });
      var pc = PS.parsePct(r.pct), last = p.rows[p.rows.length - 1];
      if (pc != null && !isNaN(pc)) last.pct = Math.max(0, Math.min(100, pc));
      // Actual start and finish are there only once entered: a project saved before them has neither.
      if (r.aStart) last.aStart = String(r.aStart);
      if (r.aFinish) last.aFinish = String(r.aFinish);
    });
    var rids = {};
    (Array.isArray(o.res) ? o.res : []).forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      var id = +r.id;
      if (!isFinite(id) || ids[id] || rids[id]) return;
      rids[id] = 1; max = Math.max(max, id);
      p.res.push({ id: id, name: String(r.name == null ? '' : r.name), type: PS.RES_TYPES[r.type] ? r.type : 'man',
        cap: r.cap == null || r.cap === '' || !isFinite(+r.cap) ? null : +r.cap, from: r.from ? String(r.from) : '', to: r.to ? String(r.to) : '' });
      var pr = PS.parseAmount(r.price);
      if (pr != null && !isNaN(pr) && pr >= 0) p.res[p.res.length - 1].price = pr;
    });
    p.rows.forEach(function (r) { r.asg = r.asg.filter(function (a) { return rids[a.r]; }); });
    var seen = {};
    (Array.isArray(o.links) ? o.links : []).forEach(function (L) {
      if (!L || !ids[+L.from] || !ids[+L.to] || +L.from === +L.to) return;
      var k = L.from + '>' + L.to;
      if (seen[k]) return;
      seen[k] = 1;
      p.links.push({ from: +L.from, to: +L.to, type: PS.TYPES.indexOf(L.type) >= 0 ? L.type : 'FS', lag: Math.round(+L.lag || 0) });
    });
    // A loop that came in from outside is cut where it closes.
    for (var g = 0; g < 100; g++) { if (!PS.loopWith(p, null)) break; p.links.pop(); }
    p.nextId = Math.max(+o.nextId || 0, max + 1);
    var lay = cleanLay(o.lay);
    if (lay) p.lay = lay;
    // Saved before Deadline: a Finish beside a Duration was the deadline, and reads as one.
    if (!(+o.v >= 2)) p = PS.migrateDeadline(p);
    freshLoad = true;
    return p;
  }
  /* Where the reader put the diagrams' nodes: whatever cannot be read is left
     out, and a diagram with nothing left is drawn by itself again. */
  var FITS = { '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9, '21:9': 21 / 9 };
  function cleanLay(o) {
    if (!o || typeof o !== 'object') return null;
    function num(v) { v = +v; return isFinite(v) ? Math.round(Math.max(-1e5, Math.min(1e5, v))) : null; }
    function pt(a) { if (!Array.isArray(a)) return null; var x = num(a[0]), y = num(a[1]); return x == null || y == null ? null : a[2] === 1 ? [x, y, 1] : [x, y]; }
    var out = {}, any = false;
    ['arrow', 'node'].forEach(function (v) {
      var L = o[v];
      if (!L || typeof L !== 'object' || !L.n || typeof L.n !== 'object') return;
      var n = {}, w = {}, c = 0;
      Object.keys(L.n).slice(0, 4000).forEach(function (k) { var q = pt(L.n[k]); if (q && k.length <= 400) { n[k] = q.slice(0, 2); c++; } });
      if (!c) return;
      if (L.w && typeof L.w === 'object') Object.keys(L.w).slice(0, 8000).forEach(function (k) {
        if (!Array.isArray(L.w[k]) || k.length > 900) return;
        var list = L.w[k].slice(0, 400).map(pt);
        if (list.length && list.every(Boolean)) w[k] = list;
      });
      out[v] = { n: n, w: w };
      any = true;
    });
    if (FITS[o.fit]) { out.fit = o.fit; any = true; }
    return any ? out : null;
  }

  /* ── Schedule and draw everything ── */
  function schedNow() {
    S = PS.schedule(P, { projectStart: P.start ? PS.parseDate(P.start) : null });
    AOA = null; AON = null;
  }
  function compute() {
    schedNow();
    if (freshLoad) markSaved();
    if (settleLinked()) schedNow();
  }

  /* ══ Links set a linked task's dates ════════════════════════════════════
     A task with predecessors starts where its links put it, never on a date
     of its own: its links, their lags and its Duration are the whole of it.
     So a Start typed on it (or picked, or set by dragging its bar) becomes
     the lag of the link that sets it: 1.2 typed to start 2 days after 1.1
     finishes is the link 1.1 → 1.2 with a lag of +2 d, and both cells say
     so (1.1 +2d, 1.2 +2d). A Start typed earlier than the links allow is a
     lead (a minus lag). A Finish typed on it sets its Duration, from the
     start the links give; one before that start moves the task, keeping its
     days. A link added to a task that had a Start of its own keeps that day
     as a lag when it is later than the link's, and moves the task to the
     link's otherwise. A project opened from anywhere (the cache, a file, a
     link, Undo) keeps a Start or Finish saved beside predecessors as it was
     (markSaved) until the reader changes that row. The engine still reads a Start
     beside predecessors as "no earlier than", so nothing saved means
     anything else. Only lags change, and only on links into the task;
     where a phase's link sets it, a link of the task's own is added, from
     the same task, so its siblings stay put. */
  function hasPreds(k) { return !!(S && S.rows[k] && !S.rows[k].isParent && S.rows[k].preds.length); }
  // Where each link into row k would start it (a day boundary, as es), by the link's index in P.links.
  function impliedStarts(k) {
    var x = S.rows[k], by = {};
    S.links.forEach(function (e) {
      if (e.b !== k) return;
      var a = S.rows[e.a], t = e.type === 'FS' ? a.ef + e.lag : e.type === 'SS' ? a.es + e.lag : e.type === 'FF' ? a.ef + e.lag - x.D : a.es + e.lag - x.D;
      if (by[e.src] == null || t > by[e.src]) by[e.src] = t;
    });
    return by;
  }
  /* Row k (with predecessors, and no Start of its own) to start on day want,
     as shown: the lags of its links move it. Returns the day it starts on,
     which falls short of want only where the project start or a phase's
     link holds it. Records each link it changed in changed (from, to, was). */
  function relinkTo(k, want, changed) {
    var id = P.rows[k].id;
    function mark(L) { if (changed && !changed.some(function (c) { return c.L === L; })) changed.push({ L: L, was: L.lag }); }
    for (var g = 0; g < 6; g++) {
      schedNow();
      var x = S.rows[k], diff = want - PS.startShown(x);
      if (!diff) break;
      var by = impliedStarts(k), target = x.es + diff;
      var direct = Object.keys(by).map(Number).filter(function (i) { return P.links[i] && P.links[i].to === id; });
      if (diff > 0) {
        var best = null;
        direct.forEach(function (i) { if (best == null || by[i] > by[best]) best = i; });
        if (best == null) {
          // Only a phase's link sets it: a link of its own, from the same task, takes the lag.
          var inh = null;
          Object.keys(by).map(Number).forEach(function (i) { if (inh == null || by[i] > by[inh]) inh = i; });
          if (inh == null) break;
          var L0 = P.links[inh], nl = { from: L0.from, to: id, type: L0.type, lag: L0.lag };
          P.links.push(nl);
          if (changed) changed.push({ L: nl, was: null });
          continue;
        }
        mark(P.links[best]);
        P.links[best].lag += target - by[best];
      } else {
        var any = false;
        direct.forEach(function (i) { if (by[i] > target) { mark(P.links[i]); P.links[i].lag -= by[i] - target; any = true; } });
        if (!any) break;
      }
    }
    schedNow();
    // A lead that something else (the project start, a phase's link) keeps from taking effect is given back.
    var short = PS.startShown(S.rows[k]) - want;
    if (short > 0 && changed) {
      var back = false;
      changed.forEach(function (c) { if (c.was != null && c.L.lag < c.was) { c.L.lag = Math.min(c.was, c.L.lag + short); back = true; } });
      if (back) schedNow();
    }
    return PS.startShown(S.rows[k]);
  }
  /* A Start or Finish typed or picked (day, a day number) on row k, a task
     with predecessors: the lag of a link, or its Duration, instead. */
  function linkDate(k, f, day) {
    var r = P.rows[k];
    schedNow();
    var x = S.rows[k], s0 = PS.startShown(x), len = x.ms ? 0 : Math.max(1, x.D || 1), want = null;
    if (!x.ms && typeof r.dur !== 'number') r.dur = len;
    r.start = ''; r.finish = '';
    var longer = false;
    if (f === 'start' || x.ms) want = day;
    else if (day >= s0) { r.dur = day - s0 + 1; want = s0; longer = true; }   // a Finish on or after its start: its days, the start kept
    else want = day - len + 1;                                                   // one before its start: it moves, keeping its days
    var changed = [], got = relinkTo(k, want, changed);
    var said = changed.filter(function (c) { return c.L.lag !== c.was; }).map(function (c) { return capital(linkSay(c.L)) + '.'; });
    var y = S.rows[k];
    if (longer && got === want) said.push(y.code + ' now takes ' + y.D + ' day' + (y.D === 1 ? '' : 's') + ', to ' + PS.fmt(day) + '.');
    else if (got !== want) said.push(y.code + ' cannot start before ' + PS.fmt(got) + (S.p0 != null && y.es <= S.p0 ? ', the project start.' : '.'));
    else if (!said.length) said.push(y.code + ' already starts on ' + PS.fmt(got) + '.');
    editNote = said.join(' ') + ' Undo (Ctrl+Z) takes it back.';
    note(editNote, 'info');
  }
  /* Rows with a Start or Finish beside predecessors that the reader made so
     (a paste, a dragged bar, a link just added): each becomes
     its Duration and the lag of the link that sets it, so every date in the
     schedule stays where it was. A date that is no date at all is left for
     the reader to fix (its cell says so). Returns true when it changed P. */
  /* A project opened from anywhere (the cache, a file, a Share or AI link, Undo) keeps what it says: a
     Start or Finish saved beside predecessors still reads as before ("no earlier than", a Finish that
     sets the Duration) until the reader changes that row. Only what is done here becomes a lag. */
  var settling = false, freshLoad = false, asSaved = new WeakMap();
  function rowSig(r) { return r.start + '|' + r.finish + '|' + r.dur + '|' + r.ms; }
  function markSaved() {
    freshLoad = false;
    asSaved = new WeakMap();
    P.rows.forEach(function (r, k) { if ((r.start || r.finish) && hasPreds(k)) asSaved.set(r, rowSig(r)); });
  }
  function settleLinked() {
    if (settling || !S) return false;
    var list = [];
    S.order.forEach(function (k) {
      var r = P.rows[k], x = S.rows[k];
      if (!r || x.isParent || !x.preds.length || !(r.start || r.finish) || x.es == null) return;
      if (asSaved.get(r) === rowSig(r)) return;
      if ((r.start && PS.parseDate(r.start) == null) || (r.finish && PS.parseDate(r.finish) == null)) return;
      if (!x.ms && r.dur != null && typeof r.dur !== 'number') return;
      list.push({ r: r, want: PS.startShown(x), D: x.D, ms: x.ms });
    });
    if (!list.length) return false;
    settling = true;
    var any = false;
    try {
      // One row at a time, in schedule order. A milestone typed on the morning of a day that only a link
      // ending the day before could reach (its successors would move a day) keeps its date: nothing else can.
      list.forEach(function (o) {
        var k = P.rows.indexOf(o.r);
        if (k < 0) return;
        var keep = { start: o.r.start, finish: o.r.finish, dur: o.r.dur }, nLinks = P.links.length, lags = P.links.map(function (L) { return L.lag; });
        var es0 = S.rows[k].es, ef0 = S.rows[k].ef;
        if (!o.ms) o.r.dur = Math.max(1, o.D);
        o.r.start = ''; o.r.finish = '';
        relinkTo(k, o.want, null);
        if (S.rows[k].es === es0 && S.rows[k].ef === ef0) { any = true; return; }
        o.r.start = keep.start; o.r.finish = keep.finish; o.r.dur = keep.dur;
        P.links.length = nLinks;
        P.links.forEach(function (L, i) { L.lag = lags[i]; });
        schedNow();
      });
    } finally { settling = false; }
    return any;
  }
  /* A link in words, from the tasks' codes: "1.2 starts 2 days after 1.1
     finishes", "3.1 finishes when 2.3 finishes". */
  function linkSay(L) {
    var a = rowIndex(L.from), b = rowIndex(L.to);
    if (a < 0 || b < 0 || !S || !S.rows[a] || !S.rows[b]) return '';
    var x = S.rows[a].code, y = S.rows[b].code, n = Math.abs(L.lag || 0);
    var verb = L.type.charAt(1) === 'S' ? 'starts' : 'finishes', ref = L.type.charAt(0) === 'F' ? 'finishes' : 'starts';
    if (!n) return y + ' ' + verb + (L.type === 'FS' ? ' after ' : ' when ') + x + ' ' + ref;
    return y + ' ' + verb + ' ' + n + ' day' + (n === 1 ? '' : 's') + (L.lag > 0 ? ' after ' : ' before ') + x + ' ' + ref;
  }
  var refreshTimer = null;
  function refreshSoon() { clearTimeout(refreshTimer); refreshTimer = setTimeout(function () { refresh(false); }, 140); }
  /* The typed dates the links override (the engine's 'held' problems), by
     row id and field. After an edit, one that was not overridden before is
     said in a note, beside whatever the edit itself said: its cell is marked
     too, but over a chart the table is out of sight. */
  var heldSeen = null;
  function heldNow() {
    var o = {};
    S.problems.forEach(function (p) { if (p.kind === 'held' && p.row != null && P.rows[p.row]) o[P.rows[p.row].id + ':' + p.col] = p; });
    return o;
  }
  function sayHeld(full) {
    var now = heldNow(), was = heldSeen;
    heldSeen = now;
    if (full || !was) return;
    var fresh = Object.keys(now).filter(function (k) { return !was[k]; });
    if (!fresh.length) return;
    var p = now[fresh[0]], x = S.rows[p.row];
    note('Row ' + x.code + (x.name ? ' (' + x.name + ')' : '') + ': ' + p.msg + (fresh.length > 1 ? ' ' + (fresh.length - 1) + ' more under Checks.' : ''), 'info', true);
  }
  function refresh(full) {
    clearTimeout(refreshTimer);
    compute();
    sayHeld(full);
    editNote = '';
    syncStart();
    if (full) renderSheet(); else updateSheet();
    renderRes();
    renderChecks();
    if (PAGE.summary !== false) { renderSummary(); renderAssumes(); } else renderTbSummary();
    if (typeof PAGE.onRefresh === 'function') { try { PAGE.onRefresh(P, S, API); } catch (e) { if (window.console) console.error(e); } }
    drawView();
    updatePop();
    placePop(false);
    if (persist) persist.schedule();
  }

  /* ══ The sheet ══════════════════════════════════════════════════════════
     Its columns, left to right, in groups under a heading row of their own
     (the page's HTML): the task (#, WBS, name), what really happened
     (Actual: start, finish, % complete, first, as that is what a plan under
     way is mostly looked at for), the Plan (start, finish, duration,
     milestone, deadline: the two of start, finish and duration typed set
     the third), the Links (predecessors and successors, two sides of one
     thing), the Resources, then what the schedule works out. The workbook
     has the same columns in the same order (template.js). */
  // The fields a reader types, in the order the sheet shows them: a paste fills them left to right.
  var FIELDS = ['name', 'aStart', 'aFinish', 'pct', 'start', 'finish', 'dur', 'ms', 'deadline', 'pred', 'succ', 'res'];
  // The date fields a reader types that never move the plan.
  function noPlanDate(f) { return f === 'deadline' || f === 'aStart' || f === 'aFinish'; }
  function isDateF(f) { return f === 'start' || f === 'finish' || noPlanDate(f); }
  function codeMap() {
    var m = {};
    P.rows.forEach(function (r, i) { m[r.id] = S.rows[i].code; });
    return m;
  }
  function linkTextFor(id, dir, codes) {
    codes = codes || codeMap();
    return P.links.filter(function (L) { return dir === 'pred' ? L.to === id : L.from === id; })
      .map(function (L) { var other = dir === 'pred' ? L.from : L.to; return PS.linkText(codes[other], L.type, L.lag); })
      .join(', ');
  }
  function resTextFor(r) {
    return (r.asg || []).map(function (a) {
      var res = resById(a.r);
      return res ? res.name + (a.q != null ? '[' + a.q + ']' : '') : '';
    }).filter(Boolean).join(', ');
  }
  function resById(id) { for (var i = 0; i < P.res.length; i++) if (P.res[i].id === id) return P.res[i]; return null; }
  function rowIndex(id) { for (var i = 0; i < P.rows.length; i++) if (P.rows[i].id === id) return i; return -1; }
  function dateShown(v) {
    if (!v) return '';
    var d = PS.parseDate(v);
    return d == null ? String(v) : PS.fmt(d);
  }
  function hiddenRows() {
    var hide = {}, under = -1;
    P.rows.forEach(function (r, i) {
      var lv = S.rows[i].level;
      if (under >= 0 && lv > under) { hide[i] = 1; return; }
      under = -1;
      if (S.rows[i].isParent && r.col) under = lv;
    });
    return hide;
  }
  // A cell of the sheet: c-g starts a group; data-c names the field its problems are shown on.
  function sheetCell(cls, c, inner) { return '<td class="' + cls + '"' + (c ? ' data-c="' + c + '"' : '') + '>' + inner + '</td>'; }
  var SHEET_COLS = 19;
  function renderSheet() {
    var hide = hiddenRows(), html = '';
    P.rows.forEach(function (r, i) {
      if (hide[i]) return;
      var x = S.rows[i], par = x.isParent, n = ', row ' + (i + 1);
      html += '<tr data-k="' + i + '" data-id="' + r.id + '">' +
        '<td class="c-num">' + (i + 1) + '</td>' +
        '<td class="c-wbs">' + esc(x.code) + '</td>' +
        sheetCell('c-name', 'name', '<div class="name-cell" style="--lvl:' + x.level + '">' +
          (par ? '<button type="button" class="fold' + (r.col ? ' is-closed' : '') + '" data-act="fold" aria-expanded="' + (!r.col) + '" title="' + (r.col ? 'Show' : 'Hide') + ' the rows under it" aria-label="' + (r.col ? 'Show' : 'Hide') + ' the rows under ' + esc(x.code) + '">▾</button>' : '<span class="fold-gap"></span>') +
          '<input class="cell" data-f="name" value="' + esc(r.name) + '" placeholder="' + (par ? 'Phase name' : 'Task name') + '" aria-label="Task name' + n + '" autocomplete="off" spellcheck="false"></div>');
      // Actual: typed on a task; on a phase, worked out from the tasks under it.
      if (par) {
        html += sheetCell('c-date c-act c-g', 'aStart', '<span class="ro" data-o="pas"></span>') + sheetCell('c-date c-act', 'aFinish', '<span class="ro" data-o="paf"></span>') +
          sheetCell('c-pct c-act', 'pct', '<span class="ro num" data-o="pp"></span>');
      } else {
        html += sheetCell('c-date c-act c-g', 'aStart', dateField('data-f="aStart"', r.aStart, 'Actual start' + n)) +
          sheetCell('c-date c-act', 'aFinish', dateField('data-f="aFinish"', r.aFinish, 'Actual finish' + n)) +
          sheetCell('c-pct c-act', 'pct', '<div class="unit-wrap"><input class="cell num" data-f="pct" inputmode="decimal" value="' + esc(num(r.pct)) + '" placeholder="0" aria-label="% complete' + n + '" autocomplete="off"><span class="cell-unit" aria-hidden="true">%</span></div>');
      }
      // Plan.
      if (par) {
        html += sheetCell('c-date c-g', 'start', '<span class="ro" data-o="ps"></span>') + sheetCell('c-date', 'finish', '<span class="ro" data-o="pf"></span>') +
          sheetCell('c-dur', 'dur', '<span class="ro num" data-o="pd"></span>') + sheetCell('c-ms', '', '<span class="ro">–</span>') + sheetCell('c-date', 'deadline', '<span class="ro">–</span>');
      } else {
        html += sheetCell('c-date c-g', 'start', dateField('data-f="start"', r.start, 'Start' + n)) +
          sheetCell('c-date', 'finish', dateField('data-f="finish"', r.finish, 'Finish' + n)) +
          sheetCell('c-dur', 'dur', '<input class="cell num" data-f="dur" inputmode="decimal" value="' + esc(num(r.dur)) + '" aria-label="Duration in days' + n + '" autocomplete="off">') +
          sheetCell('c-ms', '', '<input type="checkbox" data-f="ms"' + (x.ms ? ' checked' : '') + ' aria-label="Milestone' + n + '">') +
          sheetCell('c-date', 'deadline', dateField('data-f="deadline"', r.deadline, 'Deadline' + n, 'date-wrap', '<span class="dl-flag" aria-hidden="true"></span>'));
      }
      // Links, then Resources.
      html += sheetCell('c-link c-g', 'pred', pickerField('pred', i, 'Predecessors' + n + ': search a task to add')) +
        sheetCell('c-link', 'succ', pickerField('succ', i, 'Successors' + n + ': search a task to add')) +
        (par ? sheetCell('c-res c-g', 'res', '<span class="ro">–</span>') : sheetCell('c-res c-g', 'res', pickerField('res', i, 'Resources' + n + ': search a resource to add'))) +
        // What the schedule works out.
        '<td class="c-out c-g" data-o="es"></td><td class="c-out" data-o="ef"></td><td class="c-out c-float" data-o="tf"></td><td class="c-out c-wt" data-o="wt"></td><td class="c-status" data-o="st"></td>' +
        '</tr>';
    });
    if (!P.rows.length) html = '<tr class="empty-row"><td colspan="' + SHEET_COLS + '" class="stage-empty">No tasks yet. Pick a Quick Start above, open a file, or press <strong>+ Add task</strong>.</td></tr>';
    $('sheetBody').innerHTML = html;
    updateSheet();
  }
  /* A phase's Actual dates, from the tasks under it: it started when the
     first of them did, and finished when the last did, once every one has. */
  function phaseActual(i) {
    var ol = S.outline, lv = ol && ol.leaves ? ol.leaves[i] : null, a = null, f = null, all = true;
    if (!lv || !lv.length) return { a: null, f: null };
    lv.forEach(function (k) {
      var y = S.rows[k];
      if (y.aStart != null && (a == null || y.aStart < a)) a = y.aStart;
      if (y.aFinish != null) { if (f == null || y.aFinish > f) f = y.aFinish; } else all = false;
    });
    return { a: a, f: all ? f : null };
  }
  // Everything the schedule decides, written into the rows already drawn.
  function updateSheet() {
    var codes = codeMap(), g = gran(), active = document.activeElement;
    var probs = {};
    S.problems.forEach(function (p) {
      if (p.row == null) return;
      var key = p.row + ':' + p.col;
      if (!probs[key] || p.level === 'error') probs[key] = { level: probs[key] && probs[key].level === 'error' ? 'error' : p.level, msg: (probs[key] ? probs[key].msg + ' ' : '') + p.msg };
    });
    $('floatUnit').textContent = D.unitWord(g, 2);
    var trs = $('sheetBody').querySelectorAll('tr[data-k]');
    Array.prototype.forEach.call(trs, function (tr) {
      var i = +tr.getAttribute('data-k'), r = P.rows[i], x = S.rows[i];
      if (!r || !x) return;
      tr.className = (x.isParent ? 'is-parent ' : '') + (x.critical ? 'is-crit ' : '') + (x.late ? 'is-late ' : '') + (r.id === sel ? 'is-sel' : '');
      var wbs = tr.querySelector('.c-wbs');
      if (wbs.textContent !== x.code) wbs.textContent = x.code;
      var showStart = x.es == null ? null : (x.isParent ? x.es : PS.startShown(x));
      var showFin = x.es == null ? null : (x.isParent ? x.ef - 1 : PS.finishShown(x));
      if (x.isParent) {
        setText(tr, 'ps', PS.fmt(showStart)); setText(tr, 'pf', PS.fmt(showFin)); setText(tr, 'pd', num(x.D));
        setText(tr, 'pp', pctText(x.pct) + '%');
        var pa = phaseActual(i);
        setText(tr, 'pas', pa.a == null ? '' : PS.fmt(pa.a)); setText(tr, 'paf', pa.f == null ? '' : PS.fmt(pa.f));
      } else {
        var si = tr.querySelector('[data-f="start"]'), fi = tr.querySelector('[data-f="finish"]'), di = tr.querySelector('[data-f="dur"]'), dli = tr.querySelector('[data-f="deadline"]');
        paintDate(si, r.start, showStart == null ? 'Start' : PS.fmt(showStart));
        paintDate(fi, r.finish, showFin == null ? 'Finish' : PS.fmt(showFin));
        paintDate(dli, r.deadline, 'None');
        di.placeholder = x.D == null ? 'days' : num(x.D);
        // A Duration cleared or set by a date typed beside it (agree()) shows so at once.
        if (di !== active) { var dv = num(r.dur); if (di.value !== dv) di.value = dv; }
        paintFlag(dli.parentNode, x);
        var ms = tr.querySelector('[data-f="ms"]');
        if (ms) ms.checked = !!x.ms;
        var pi = tr.querySelector('[data-f="pct"]');
        if (pi && pi !== active) { var pv = num(r.pct); if (pi.value !== pv) pi.value = pv; }
        paintDate(tr.querySelector('[data-f="aStart"]'), r.aStart, (r.pct > 0 || r.aFinish) && showStart != null ? PS.fmt(showStart) : 'Not started');
        paintDate(tr.querySelector('[data-f="aFinish"]'), r.aFinish, r.pct >= 100 && showFin != null ? PS.fmt(showFin) : r.aStart || r.pct > 0 ? 'Running' : '–');
      }
      fillPickers(tr, i, codes);
      setText(tr, 'es', showStart == null ? '' : PS.fmt(showStart));
      setText(tr, 'ef', showFin == null ? '' : PS.fmt(showFin));
      setText(tr, 'tf', x.tf == null ? '' : D.inUnit(x.tf, g));
      var wc = tr.querySelector('[data-o="wt"]');
      if (wc) { setText(tr, 'wt', S.acts.length ? pctText(x.weight * 100) : ''); wc.setAttribute('data-tip', weightTip(x)); }
      tr.querySelector('[data-o="st"]').innerHTML = chipsFor(x);
      // Problems on their cells.
      Array.prototype.forEach.call(tr.querySelectorAll('td[data-c]'), function (cell) {
        var p = probs[i + ':' + cell.getAttribute('data-c')];
        cell.classList.toggle('is-err', !!p && p.level === 'error');
        cell.classList.toggle('is-warn', !!p && p.level !== 'error');
        if (p) cell.setAttribute('data-tip', p.msg); else cell.removeAttribute('data-tip');
      });
    });
  }
  // The Deadline field's ⚑, red with its date when the task runs past it.
  function paintFlag(wrap, x) {
    if (!wrap) return;
    wrap.classList.toggle('has-dl', x.deadline != null);
    wrap.classList.toggle('is-late', x.late > 0);
    var flag = wrap.querySelector('.dl-flag');
    if (flag) flag.textContent = x.deadline != null ? '⚑' : '';
    wrap.title = x.deadline == null ? '' : x.late > 0 ? 'Missed by ' + x.late + ' day' + (x.late === 1 ? '' : 's') + ': the task finishes on ' + PS.fmt(PS.finishShown(x)) + '.' : 'Met: the task finishes on ' + PS.fmt(PS.finishShown(x)) + '.';
  }
  /* Finish always agrees with Duration. Of Start, Finish and Duration, the
     two typed last set the third: a date typed beside a Start (or a Finish)
     and a Duration clears the Duration, which then runs from Start to
     Finish; a Duration typed beside both dates clears the Finish, which then
     follows it. A Finish and a Duration with no Start stay together: the
     task is planned back from that Finish. A milestone is one day, so with
     both dates its Finish goes. A Finish before the Start cannot be: the
     task keeps its length (len0, its days before the edit, when no Duration
     is typed) and the other date moves with the one typed. A Duration that
     is not yet a number (half typed) clears nothing. Returns what it did, a
     key of AGREE_NOTE, or ''. */
  function agree(r, f, len0) {
    var len = r.ms || (r.dur != null && r.dur !== '');
    if ((f === 'start' || f === 'finish') && !r.ms && r.start && r.finish) {
      var s0 = PS.parseDate(r.start), f0 = PS.parseDate(r.finish);
      if (s0 != null && f0 != null && f0 < s0) {
        var L = typeof r.dur === 'number' && r.dur > 0 ? Math.round(r.dur) : len0 > 0 ? len0 : 1;
        if (f === 'finish') r.start = PS.iso(f0 - L + 1); else r.finish = PS.iso(s0 + L - 1);
        r.dur = null;
        return f === 'finish' ? 'startMoved' : 'finishMoved';
      }
    }
    if ((f === 'start' || f === 'finish') && r.start && r.finish && len) {
      if (r.ms) { if (f === 'start') { r.finish = ''; return 'finish'; } r.start = ''; return 'start'; }
      r.dur = null; return 'dur';
    }
    if (f === 'dur' && !(typeof r.dur === 'number' && r.dur >= 0)) return '';
    if ((f === 'dur' || f === 'ms') && r.start && r.finish && len) { r.finish = ''; return 'finish'; }
    return '';
  }
  // The fields that say how far a task has got, which agree with one another (PS.agreeProgress).
  function isProgF(f) { return f === 'pct' || f === 'aStart' || f === 'aFinish'; }
  function settleProgress(k, f) {
    if (k < 0 || !P.rows[k]) return;
    compute();
    var said = PS.agreeProgress(P.rows[k], S.rows[k], f);
    if (!said.length) return;
    refresh(false);
    note(progressWords(said) + ' Undo (Ctrl+Z) takes it back.', 'info');
  }
  function progressWords(said) {
    return said.map(function (o) { return PROGRESS_NOTE[o.key](o.day == null ? '' : PS.fmt(o.day), o.sched); }).join(' ');
  }
  var PROGRESS_NOTE = {
    pct100: function () { return 'Done: % complete is now 100.'; },
    aStartFilled: function (d, sched) { return 'Actual start set to ' + d + (sched ? ' (as scheduled).' : '.'); },
    aStartMoved: function (d) { return 'Actual start moved to ' + d + ', before its Actual finish.'; },
    aFinishMoved: function (d) { return 'Actual finish moved to ' + d + ', after its Actual start.'; },
    aFinishFilled: function (d, sched) { return 'Done: Actual finish set to ' + d + (sched ? ' (as scheduled).' : '.'); },
    aFinishCleared: function () { return 'Not done yet: Actual finish cleared.'; },
    pctCleared: function () { return 'No Actual finish: % complete cleared.'; },
    reset: function () { return 'Not started: % complete and Actual finish cleared.'; }
  };
  var AGREE_NOTE = {
    dur: function (r) { return 'Duration is now ' + daysText(r) + ', ' + PS.fmt(PS.parseDate(r.start)) + ' to ' + PS.fmt(PS.parseDate(r.finish)) + '.'; },
    finish: function () { return 'Finish now follows the Start and Duration.'; },
    start: function () { return 'Start now follows the Finish.'; },
    startMoved: function (r) { return 'Start moved to ' + PS.fmt(PS.parseDate(r.start)) + ', keeping its ' + daysText(r) + '.'; },
    finishMoved: function (r) { return 'Finish moved to ' + PS.fmt(PS.parseDate(r.finish)) + ', keeping its ' + daysText(r) + '.'; }
  };
  function daysText(r) { var d = PS.parseDate(r.finish) - PS.parseDate(r.start) + 1; return d + ' day' + (d === 1 ? '' : 's'); }
  // A percent as the table shows it: 45, 44.4, 0.5 (one decimal, none when whole).
  function pctText(v) { v = +v || 0; var r = Math.round(v * 10) / 10; return String(Math.abs(r - Math.round(r)) < 1e-9 ? Math.round(r) : r.toFixed(1)); }
  // What a task's weight is made of: its cost of the whole, or its days of the whole when nothing costs anything.
  function weightTip(x) {
    var who = x.isParent ? 'phase' : 'task';
    if (S.weightBy === 'cost') return num(x.cost) + ' (' + who + ' cost) out of ' + num(S.cost) + ' (project cost)';
    var days = S.acts.reduce(function (t, k) { return t + Math.max(0, S.rows[k].D || 0); }, 0);
    var mine = x.isParent ? Math.round(x.weight * days) : Math.max(0, x.D || 0);
    return num(mine) + ' (' + who + ' days) out of ' + num(days) + ' (project task days); no costs yet';
  }
  // A figure as the table writes it: thousands grouped, at most 2 decimals (12,000, 2.5).
  function num(v) {
    if (v == null || v === '' || !isFinite(+v)) return v == null ? '' : String(v);
    return (+v).toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  function setText(tr, o, s) { var el = tr.querySelector('[data-o="' + o + '"]'); if (el && el.textContent !== s) el.textContent = s; }
  function chipsFor(x) {
    var out = [];
    if (x.critical) out.push('<span class="chip crit">Critical</span>');
    if (x.late > 0) out.push('<span class="chip late">' + x.late + ' d late</span>');
    if (x.over && x.over.length) {
      var why = [];
      x.over.forEach(function (o) { o.why.forEach(function (w) { if (why.indexOf(w) < 0) why.push(w); }); });
      out.push('<span class="chip over" data-tip="' + esc(x.over.map(function (o) { return o.name + ': ' + o.why.join(', '); }).join('; ')) + '">' + esc(why[0] === 'over capacity' ? 'Over capacity' : why[0] === 'over budget' ? 'Over budget' : 'Outside availability') + '</span>');
    }
    if (x.errors.length) out.push('<span class="chip err">Check</span>');
    if (!out.length && x.tf != null) out.push('<span class="chip ok">' + (x.isParent ? 'Phase' : 'Has float') + '</span>');
    return '<div class="chips">' + out.join('') + '</div>';
  }

  /* ── Editing a cell ── */
  var focusSnap = null, focusVal = null;
  // The row a field edits: its table row, or the task open in the editor over a chart.
  function rowOf(el) {
    var tr = el.closest('tr[data-k]');
    if (tr) return +tr.getAttribute('data-k');
    return pop && el.closest('#taskPop') ? rowIndex(pop.id) : -1;
  }
  function projYear() {
    var d = P.start ? PS.parseDate(P.start) : (S && S.start != null ? S.start : null);
    return d == null ? undefined : PS.ymd(d).y;
  }
  // A date as a reader types it, day first: 17032027, 17/3/2027, 17 3, 17 Mar, 2027-03-17.
  function readDateInput(v) {
    v = String(v || '').trim();
    if (!v) return '';
    var t = window.SharedDate && SharedDate.typed ? SharedDate.typed(v, projYear()) : '';
    if (t) return t;
    var d = PS.parseDate(v, { year: projYear() });
    return d == null ? v : PS.iso(d);
  }
  function onSheetInput(e) {
    var t = e.target, f = t.getAttribute('data-f'), k = rowOf(t);
    if (k < 0 || !f) return;
    var r = P.rows[k];
    if (f === 'q') {
      var chip = t.closest('[data-rid]'), rid = chip ? +chip.getAttribute('data-rid') : null, v0 = t.value.trim(), n = PS.parseAmount(v0);
      t.style.width = Math.max(2.4, (t.value || t.placeholder).length + 1.8) + 'ch';
      (r.asg || []).forEach(function (a) { if (a.r === rid) a.q = !v0 ? null : n == null || isNaN(n) ? a.q : n; });
      refreshSoon();
      return;
    }
    if (f === 'name') { r.name = t.value; refreshSoon(); return; }
    if (f === 'pct') {
      var pv = t.value.trim(), pn = PS.parsePct(pv);
      if (!pv) delete r.pct; else if (pn != null && !isNaN(pn)) r.pct = pn;
      refreshSoon();
      return;
    }
    if (isDateF(f)) return;                   // read once typed (Enter, or leaving the cell): onSheetChange
    if (f === 'dur') {
      var v = t.value.trim();
      if (!v) r.dur = null;
      else { var d = PS.parseDays(v); r.dur = d == null || isNaN(d) ? v : d; }
      if (r.dur === 0) r.ms = true;
      else if (typeof r.dur === 'number' && r.dur > 0 && r.ms) r.ms = false;
      agreed(r, f, v);
      refreshSoon();
    }
  }
  // A Start, Finish or Duration typed: the third of them follows (agree), and the reader is told what moved.
  function agreed(r, f, v) {
    if (!v || noPlanDate(f)) return;
    var i = P.rows.indexOf(r), x = S && i >= 0 ? S.rows[i] : null;
    var gone = agree(r, f, x && x.id === r.id ? x.D : null);
    if (gone) { editNote = AGREE_NOTE[gone](r) + ' Undo (Ctrl+Z) takes it back.'; note(editNote, 'info'); }
  }
  function onSheetChange(e) {
    var t = e.target, f = t.getAttribute('data-f'), k = rowOf(t);
    if (k < 0 || !f) return;
    var r = P.rows[k];
    if (f === 'ms') {
      r.ms = t.checked;
      if (t.checked) { r.dur = 0; agreed(r, 'ms', 'on'); }
      else if (r.start && r.finish) { r.dur = null; agreed(r, 'finish', r.finish); }   // both dates: it runs from one to the other
      else if (r.dur === 0 || r.dur == null) r.dur = 1;
      var di = t.closest('tr, #taskPop').querySelector('[data-f="dur"]');
      if (di) di.value = num(r.dur);
      refresh(false);
      return;
    }
    if (f === 'pred' || f === 'succ' || f === 'res') { pkCommit(t, true); return; }
    if (f === 'q') return;
    if (f === 'pct') {
      var pv = t.value.trim(), pn = PS.parsePct(pv);
      if (pv && (pn == null || isNaN(pn))) note('% complete is a number from 0 to 100, such as 45.');
      else if (pn != null && (pn < 0 || pn > 100)) { r.pct = Math.max(0, Math.min(100, pn)); note('% complete runs from 0 to 100, so ' + pv + ' was taken as ' + r.pct + '.', 'info'); }
      t.value = num(r.pct);
      refresh(false);
      return;
    }
    if (isDateF(f)) {
      var raw = t.value.trim(), v = raw ? readDateInput(raw) : '';
      if (raw && !plausible(v)) {
        note('Row ' + S.rows[k].code + ': "' + raw.slice(0, 40) + '" is not a date. Type it as DD/MM/YYYY, such as 17/03/2027, or pick it on the calendar.');
        t.value = dateShown(r[f]);
        return;
      }
      t.value = dateShown(v);
      if (v === dateVal(r[f]) && (v || !r[f])) return;
      // On a linked task the cell shows the date its links give: that day again is no change.
      if (!r[f] && v && hasPreds(k) && v === dateVal(t.placeholder)) { t.value = ''; return; }
      setDate(k, f, v);
      refresh(false);
    }
  }
  /* A date typed or picked into row k's field f (YYYY-MM-DD, or '' cleared).
     On a task with predecessors a planned Start or Finish never stands as a
     date of its own: it becomes the lag on the link that sets it (linkDate). */
  function setDate(k, f, v) {
    var r = P.rows[k];
    if ((f === 'start' || f === 'finish') && v && hasPreds(k)) { linkDate(k, f, PS.parseDate(v)); return; }
    r[f] = v;
    if (!v && (f === 'aStart' || f === 'aFinish')) delete r[f];
    agreed(r, f, v);
  }
  var noteTimer = null;
  // A note shows over the view that is open: the table's or the chart's.
  // editNote: what the edit being worked out has already said (agreed()), which a note from its refresh joins.
  var editNote = '';
  function note(msg, kind, join) {
    var el = view() !== 'table' && has(view() + 'Note') ? $(view() + 'Note') : $('sheetNote');
    if (!el) return;
    if (join && msg && editNote) msg = editNote + ' ' + msg;
    el.textContent = msg;
    el.className = 'sheet-note ' + (kind || 'bad');
    el.hidden = !msg;
    clearTimeout(noteTimer);
    if (msg) noteTimer = setTimeout(function () { el.hidden = true; }, 9000);
  }
  /* ══ Pickers: Predecessors, Successors and Resources as chips ═══════════
     Each of these cells (and the same fields in the editor over a chart) is
     a row of chips, one for each link or resource the task has, with a
     search field after them. Typing searches the tasks (by WBS code or name)
     or the resources, in the site's searchable list under the field; a pick
     adds a chip. The project still holds links and assignments by id, as
     before, so nothing saved changes.

     A link is finish to start unless the reader says otherwise: a pick (or
     Enter) adds finish-to-start, the SS button on a row (or Shift+Enter)
     adds start-to-start, the two kinds nearly every plan needs. A link chip
     clicked opens its menu: the four kinds in words, a lag or lead in days,
     and Remove. A resource chip carries its amount in a small field of its
     own (units a day, or a cost), so nobody writes Crew[2] again, though the
     old way typed or pasted into the search (1.2SS+3, Crew[2]) still works. */
  var TYPE_NAMES = { FS: 'Finish to start', SS: 'Start to start', FF: 'Finish to finish', SF: 'Start to finish' };
  function pkTag(L) { return D.linkTag(L.type, L.lag, 'day'); }
  function linkChips(id, dir, codes) {
    return P.links.filter(function (L) { return dir === 'pred' ? L.to === id : L.from === id; }).map(function (L) {
      var other = dir === 'pred' ? L.from : L.to, k = rowIndex(other), code = codes[other] || '?', tag = pkTag(L);
      var nm = k >= 0 ? (P.rows[k].name || '(no name)') : '';
      var say = linkSay(L);
      return '<span class="pk-chip" data-lk="' + L.from + '>' + L.to + '"><button type="button" class="pk-lab" data-act="lk-menu" title="' + esc(code + ' ' + nm + ': ' + say + '. Click to change.') + '">' +
        '<span class="pk-code">' + esc(code) + '</span>' + (tag ? '<span class="pk-tag">' + esc(tag) + '</span>' : '') + '</button>' +
        SharedIcon.button('trash', 'Remove the link with ' + code, 'pk-x sm', 'data-act="lk-del" tabindex="-1"') + '</span>';
    }).join('');
  }
  function resChips(r, k) {
    return (r.asg || []).map(function (a) {
      var res = resById(a.r);
      if (!res) return '';
      var money = res.type === 'money', v = num(a.q);
      return '<span class="pk-chip pk-res" data-rid="' + res.id + '"><span class="pk-code" title="' + esc(res.name + ' (' + PS.RES_TYPES[res.type] + ')') + '">' + esc(res.name || '(no name)') + '</span>' +
        '<input class="pk-q" data-f="q" inputmode="decimal" autocomplete="off" value="' + esc(v) + '" placeholder="' + (money ? 'cost' : '1') + '" style="width:' + Math.max(2.4, (v || (money ? 'cost' : '1')).length + 1.8) + 'ch" aria-label="' + esc(res.name + (money ? ': cost of this task' : ': how many a day')) + '" title="' + (money ? 'The cost of this task' : 'How many at once, each day it runs (blank is 1)') + '">' +
        (money ? '' : '<span class="pk-u">/day</span>') +
        SharedIcon.button('trash', 'Remove ' + res.name + ' from this task', 'pk-x sm', 'data-act="rs-del" tabindex="-1"') + '</span>';
    }).join('');
  }
  function pickerField(f, k, label, inPop) {
    var ph = f === 'res' ? 'Add a resource…' : 'Add a task…';
    return '<div class="pk' + (inPop ? ' pop-ctl' : '') + '" data-pk="' + f + '"><span class="pk-chips"></span>' +
      '<input class="cell pk-in" data-f="' + f + '" placeholder="' + ph + '" aria-label="' + esc(label) + '" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="psPick"></div>';
  }
  // The chips of every picker inside root (a table row or the editor), for row k.
  function fillPickers(root, k, codes) {
    var r = P.rows[k];
    if (!r) return;
    Array.prototype.forEach.call(root.querySelectorAll('.pk'), function (el) {
      var f = el.getAttribute('data-pk'), box = el.querySelector('.pk-chips');
      var ae = document.activeElement;
      if (ae && ae.classList.contains('pk-q') && box.contains(ae)) return;    // an amount being typed stays put
      var refocus = ae && box.contains(ae) && ae.closest('.pk-chip') ? ae.closest('.pk-chip').getAttribute('data-lk') : null;
      var h = f === 'res' ? resChips(r, k) : linkChips(r.id, f, codes);
      if (box._h !== h) {
        box._h = h; box.innerHTML = h;
        // The chip that had the focus (its menu just closed) keeps it.
        var again = refocus && box.querySelector('.pk-chip[data-lk="' + refocus + '"] .pk-lab');
        if (again) again.focus({ preventScroll: true });
        if (pk && pk.menu && !document.contains(pk.chip)) pk.chip = box.querySelector('.pk-chip[data-lk="' + pk.link.from + '>' + pk.link.to + '"]') || pk.chip;
      }
      el.classList.toggle('has-chips', !!h);
    });
  }
  function refreshResNames() {
    var codes = codeMap();
    Array.prototype.forEach.call($('sheetBody').querySelectorAll('tr[data-k]'), function (tr) { fillPickers(tr, +tr.getAttribute('data-k'), codes); });
    if (pop) { var pk = rowIndex(pop.id); if (pk >= 0) fillPickers($('taskPop'), pk, codes); }
  }
  // A picker's change goes into the history once, as one step.
  function pkEdit() { pushHist(); }
  function pkRebase() { if (focusSnap != null) focusSnap = snap(); }

  /* A link from row a to row b (indexes), or why not. */
  function linkProblem(a, b, type) {
    if (a === b) return 'a task cannot wait for itself';
    if (within(a, b) || within(b, a)) return S.rows[a].code + ' and ' + S.rows[b].code + ' are a phase and a row inside it';
    var from = P.rows[a].id, to = P.rows[b].id;
    if (P.links.some(function (L) { return L.from === from && L.to === to; })) return 'already linked';
    var loop = PS.loopWith({ rows: P.rows, links: P.links.concat([{ from: from, to: to, type: type || 'FS', lag: 0 }]) }, null);
    if (loop) return 'that would make a loop (' + loop.join(' → ') + ')';
    return null;
  }
  function addLinks(k, dir, list) {
    var bad = [], added = 0;
    pkEdit();
    list.forEach(function (o) {
      var a = dir === 'pred' ? o.k : k, b = dir === 'pred' ? k : o.k;
      var why = linkProblem(a, b, o.type);
      if (why) { bad.push(S.rows[o.k].code + ': ' + why); return; }
      P.links.push({ from: P.rows[a].id, to: P.rows[b].id, type: o.type || 'FS', lag: o.lag || 0 });
      added++;
    });
    if (!added) hist.pop();
    syncTools();
    refresh(false);
    pkRebase();
    note(bad.length ? 'Not linked: ' + bad.join('; ') + '.' : '');
    return added;
  }
  function assignRes(k, list) {
    var r = P.rows[k], made = [], last = null;
    if (!r || S.rows[k].isParent) return;
    pkEdit();
    list.forEach(function (it) {
      var res = it.id != null ? resById(it.id) : null;
      if (!res) P.res.forEach(function (x) { if (!res && x.name.toLowerCase() === String(it.name).toLowerCase()) res = x; });
      if (!res) { res = { id: P.nextId++, name: it.name, type: 'man', cap: null, from: '', to: '' }; P.res.push(res); made.push(it.name); }
      var have = r.asg.filter(function (a) { return a.r === res.id; })[0];
      if (have) { if (it.q != null) have.q = it.q; }
      else r.asg.push({ r: res.id, q: it.q == null ? null : it.q });
      last = res;
    });
    refresh(false);
    pkRebase();
    if (made.length) note('Added to Resources as Man: ' + made.join(', ') + '.', 'info');
    else note('');
    return last;
  }
  // What was typed in a picker, read the old way: 1.2, 1.3SS+2 or Crew[2], Budget[5000]. Returns true when it was taken.
  // quiet: left by a click elsewhere, a search that is no link is simply left as typed.
  function pkCommit(t, quiet) {
    var f = t.getAttribute('data-f'), k = rowOf(t), text = t.value.trim();
    if (k < 0 || !text) return false;
    if (f === 'res') {
      var pa = PS.parseAssignText(text);
      if (quiet && !/[\[,;]/.test(text)) return false;
      if (pa.errors.length || !pa.items.length) { if (!quiet) note('Row ' + S.rows[k].code + ': ' + (pa.errors.join(' ') || 'pick a resource from the list.')); return false; }
      assignRes(k, pa.items);
    } else {
      var pl = PS.parseLinkText(text), byCode = {}, list = [], bad = pl.errors.slice();
      S.rows.forEach(function (x, i) { byCode[x.code] = i; });
      pl.links.forEach(function (L) { if (byCode[L.code] == null) bad.push('There is no row ' + L.code + '.'); else list.push({ k: byCode[L.code], type: L.type, lag: L.lag }); });
      if (bad.length && quiet) return false;
      if (bad.length) { note('Row ' + S.rows[k].code + ': ' + bad.join(' ')); return false; }
      addLinks(k, f, list);
    }
    t.value = '';
    pkList();
    return true;
  }

  /* The list under a picker: what matches the search, or a link chip's menu. */
  var pk = null;   // { input, f, k, opts:[...], at } searching, or { menu: true, chip, link, anchor }
  /* The list itself, or null until the first search makes it. Never through
     $(): for an id the page lacks, $() hands back a stand-in (ghost) that is
     not in the document, so the list would be filled and never seen. */
  function pickEl() { return document.getElementById('psPick'); }
  function pkEl() {
    var el = pickEl();
    if (!el) {
      el = document.createElement('div');
      el.id = 'psPick';
      el.className = 'combo-list ps-pick';
      el.setAttribute('role', 'listbox');
      el.setAttribute('data-no-abbr', '');
      el.hidden = true;
      document.body.appendChild(el);
      el.addEventListener('pointerdown', onPickDown);
      el.addEventListener('change', onPickChange);
      el.addEventListener('input', onPickLagInput);
      el.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); pkClose(true); } });
    }
    return el;
  }
  function pkClose(refocus) {
    var el = pickEl();
    if (el) { el.hidden = true; el.innerHTML = ''; }
    if (pk && pk.input) pk.input.setAttribute('aria-expanded', 'false');
    var back = pk && pk.menu && refocus ? pk.chip.querySelector('.pk-lab') : null;
    pk = null;
    if (back && document.contains(back)) back.focus();
  }
  function pkPlace() {
    var el = pickEl();
    if (!pk || !el || el.hidden) return;
    var anchor = pk.menu ? pk.chip : pk.input.closest('.pk');
    if (!document.contains(anchor)) { pkClose(); return; }
    // As tall as what it lists, up to the room on screen: no scroll bar for a list that fits.
    SharedDropdown.place(anchor, el, { minWidth: pk.menu ? 280 : 320, maxWidth: 440, maxHeight: Math.max(320, window.innerHeight - 16), onAway: function () { pkClose(); } });
  }
  function words(s) { return String(s || '').toLowerCase().split(/\s+/).filter(Boolean); }
  // The rows that match the search, the closest first: a code typed in full, then one it starts, then the rest in order.
  function pkSearch() {
    var f = pk.f, k = pk.k, q = pk.input.value.trim(), terms = words(q), opts = [];
    if (f === 'res') {
      var r = P.rows[k], on = {};
      (r.asg || []).forEach(function (a) { on[a.r] = 1; });
      P.res.forEach(function (x) {
        var hay = (x.name + ' ' + PS.RES_TYPES[x.type]).toLowerCase();
        if (terms.every(function (t) { return hay.indexOf(t) >= 0; })) opts.push({ id: x.id, name: x.name, type: x.type, off: on[x.id] ? 'added' : '' });
      });
      var typedOld = /[\[,;]/.test(q) && !PS.parseAssignText(q).errors.length;
      if (typedOld) opts.unshift({ raw: q, label: 'Add ' + q });
      else if (q && !P.res.some(function (x) { return x.name.toLowerCase() === q.toLowerCase(); })) opts.push({ create: q.slice(0, 80) });
    } else {
      S.rows.forEach(function (x, i) {
        if (i === k) return;
        var hay = (x.code + ' ' + (x.name || '')).toLowerCase();
        if (!terms.every(function (t) { return hay.indexOf(t) >= 0; })) return;
        var a = f === 'pred' ? i : k, b = f === 'pred' ? k : i;
        var why = linkProblem(a, b, 'FS');
        opts.push({ k: i, code: x.code, name: x.name || '(no name)', par: x.isParent, lvl: x.level,
          off: why === 'already linked' ? 'linked' : why ? (/loop/.test(why) ? 'would loop' : 'its phase') : '',
          score: q && x.code === q ? 0 : q && x.code.indexOf(q) === 0 ? 1 : 2 });
      });
      opts.sort(function (a, b) { return a.score - b.score || a.k - b.k; });
      var pl = PS.parseLinkText(q);
      if (/[,;]|\d(FS|SS|FF|SF)|[+-]\s*\d/i.test(q) && pl.links.length && !pl.errors.length) opts.unshift({ raw: q, label: 'Add ' + pl.links.map(function (L) { return PS.linkText(L.code, L.type, L.lag); }).join(', ') });
    }
    return opts.slice(0, 120);
  }
  function pkList() {
    if (!pk || pk.menu) return;
    var el = pkEl(), f = pk.f, opts = pk.opts = pkSearch();
    var first = -1;
    opts.forEach(function (o, i) { if (first < 0 && !o.off) first = i; });
    // A new resource is never the default when one already named so is on the list (added or not): Enter must not make a twin.
    if (f === 'res' && first >= 0 && opts[first].create != null && opts.some(function (o) { return o.id != null; })) first = -1;
    if (pk.at == null || pk.at >= opts.length || (opts[pk.at] && opts[pk.at].off)) pk.at = pk.input.value.trim() ? first : -1;
    var h = opts.map(function (o, i) {
      var cls = 'combo-opt' + (o.off ? ' disabled' : '') + (i === pk.at ? ' focused' : '');
      if (o.raw != null) return '<div class="' + cls + '" role="option" data-i="' + i + '"><span class="combo-main mono">' + esc(o.label) + '</span></div>';
      if (o.create != null) return '<div class="' + cls + '" role="option" data-i="' + i + '"><span class="combo-text"><span class="combo-main">Add “' + esc(o.create) + '”</span><span class="combo-sub">new resource (Man)</span></span></div>';
      if (f === 'res') return '<div class="' + cls + '" role="option" data-i="' + i + '"><span class="combo-main">' + esc(o.name || '(no name)') + '</span><span class="combo-chip">' + (o.off || PS.RES_TYPES[o.type]) + '</span></div>';
      return '<div class="' + cls + '" role="option" data-i="' + i + '" style="--lvl:' + Math.min(o.lvl, 4) + '"><span class="combo-main"><span class="pk-oc">' + esc(o.code) + '</span><span class="' + (o.par ? 'pk-par' : '') + '">' + esc(o.name) + '</span></span>' +
        (o.off ? '<span class="combo-chip">' + o.off + '</span>' : '<button type="button" class="pk-ss" data-ss="' + i + '" tabindex="-1" title="' + esc(f === 'pred' ? S.rows[pk.k].code + ' starts when ' + o.code + ' starts' : o.code + ' starts when ' + S.rows[pk.k].code + ' starts') + '">SS</button>') + '</div>';
    }).join('');
    if (!opts.length) h = '<div class="combo-empty">' + (f === 'res' ? 'No resource matches. Add one in the Resources table below.' : 'No task matches') + '</div>';
    else if (f !== 'res') h += '<div class="pk-hint">Enter: finish to start · <strong>SS</strong> or Shift+Enter: start to start · Click a chip to set a lag</div>';
    el.innerHTML = h;
    el.setAttribute('aria-label', f === 'res' ? 'Resources' : f === 'pred' ? 'Tasks this one can wait for' : 'Tasks that can wait for this one');
    el.hidden = false;
    pk.input.setAttribute('aria-expanded', 'true');
    pkPlace();
    var on = el.querySelector('.focused');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  }
  function pkOpen(input) {
    var k = rowOf(input);
    if (k < 0) return;
    if (pk && pk.input === input) return;
    pk = { input: input, f: input.getAttribute('data-f'), k: k, at: null };
    pkList();
  }
  function pkPick(i, ss) {
    if (!pk || pk.menu) return;
    var o = pk.opts[i];
    if (!o || o.off) return;
    var input = pk.input, k = pk.k;
    if (o.raw != null) { input.value = o.raw; pkCommit(input); return; }
    if (pk.f === 'res') {
      var res = assignRes(k, [o.create != null ? { name: o.create, q: null } : { id: o.id, name: o.name, q: null }]);
      input.value = '';
      // A cost has no default: its amount field is the next thing to fill.
      if (res && res.type === 'money') {
        var q = input.closest('.pk').querySelector('.pk-chip[data-rid="' + res.id + '"] .pk-q');
        if (q) { pkClose(); q.focus(); return; }
      }
    } else {
      addLinks(k, pk.f, [{ k: o.k, type: ss ? 'SS' : 'FS', lag: 0 }]);
      input.value = '';
    }
    if (pk && pk.input === input) { pk.at = null; pkList(); }
  }
  function onPickDown(e) {
    if (pk && pk.menu && e.target.closest('.pk-lag')) { var li = e.target.closest('.pk-lag').querySelector('input'); if (e.target !== li) { e.preventDefault(); li.focus(); li.select(); } return; }
    e.preventDefault();                       // the search keeps its focus
    if (!pk) return;
    if (pk.menu) { onMenuDown(e); return; }
    var ss = e.target.closest('[data-ss]');
    if (ss) { pkPick(+ss.getAttribute('data-ss'), true); return; }
    var o = e.target.closest('[data-i]');
    if (o) pkPick(+o.getAttribute('data-i'), false);
  }
  // Keys in a picker's search: the list's own, before the sheet's.
  function onPickKey(e) {
    var t = e.target;
    if (!t.classList || !t.classList.contains('pk-in')) return false;
    var list = pickEl(), open = !!(pk && pk.input === t && list && !list.hidden);
    if (e.key === 'Backspace' && !t.value) {
      var chips = t.closest('.pk').querySelectorAll('.pk-chip'), last = chips[chips.length - 1];
      if (last) { e.preventDefault(); pkRemoveChip(last); }
      return true;
    }
    if (!open) return false;
    var n = pk.opts.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); e.stopPropagation();
      var d = e.key === 'ArrowDown' ? 1 : -1, i = pk.at == null ? -1 : pk.at;
      for (var s = 0; s < n; s++) { i = (i + d + n) % n; if (!pk.opts[i].off) break; }
      pk.at = i; pkList();
      return true;
    }
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (pk.at != null && pk.at >= 0 && pk.opts[pk.at]) { e.preventDefault(); e.stopPropagation(); pkPick(pk.at, e.shiftKey); return true; }
      if (t.value.trim()) {
        e.preventDefault(); e.stopPropagation();
        if (pk.f === 'res' && !/[\[,;]/.test(t.value)) note('Pick a resource from the list, or its Add line to make a new one.', 'info');
        else pkCommit(t);
        return true;
      }
      pkClose();
      return false;                           // an empty Enter moves down a row, as in a spreadsheet
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (t.value) { t.value = ''; pkList(); } else pkClose(); return true; }
    if (e.key === 'Tab') pkClose();
    return false;
  }
  function pkRemoveChip(chip) {
    var k = rowOf(chip);
    if (k < 0) return;
    pkEdit();
    if (chip.hasAttribute('data-lk')) {
      var ft = chip.getAttribute('data-lk').split('>');
      P.links = P.links.filter(function (L) { return !(L.from === +ft[0] && L.to === +ft[1]); });
    } else {
      var rid = +chip.getAttribute('data-rid');
      P.rows[k].asg = P.rows[k].asg.filter(function (a) { return a.r !== rid; });
    }
    if (pk && pk.menu) pkClose();
    refresh(false);
    pkRebase();
    if (pk && !pk.menu) pkList();
  }

  // A click in a picker: a chip's menu or its bin, or the empty part of the field, which goes to the search.
  function onPickClick(e) {
    var t = e.target, box = t.closest && t.closest('.pk');
    if (!box) return false;
    var act = t.closest('[data-act]'), a = act && act.getAttribute('data-act');
    if (a === 'lk-menu') { linkMenu(act.closest('.pk-chip')); return true; }
    if (a === 'lk-del' || a === 'rs-del') { pkRemoveChip(act.closest('.pk-chip')); return true; }
    if (!t.closest('input,button')) { box.querySelector('.pk-in').focus(); return true; }
    return true;
  }

  /* A link chip's menu: its kind in words, its lag, Remove. */
  function linkMenu(chip) {
    var ft = chip.getAttribute('data-lk').split('>'), L = linkOf({ from: +ft[0], to: +ft[1] });
    if (!L) return;
    if (pk && pk.menu && pk.chip === chip) { pkClose(true); return; }
    pkClose();
    pk = { menu: true, chip: chip, link: { from: L.from, to: L.to } };
    var el = pkEl(), a = rowIndex(L.from), b = rowIndex(L.to), x = S.rows[a].code, y = S.rows[b].code;
    var h = '<div class="combo-group">Link ' + esc(x) + ' → ' + esc(y) + '</div>';
    PS.TYPES.forEach(function (ty) {
      h += '<div class="combo-opt' + (ty === L.type ? ' selected' : '') + '" role="option" aria-selected="' + (ty === L.type) + '" data-ty="' + ty + '"><span class="combo-text"><span class="combo-main">' + TYPE_NAMES[ty] + '</span><span class="combo-sub">' + esc(linkSay({ from: L.from, to: L.to, type: ty, lag: L.lag })) + '</span></span><span class="combo-chip">' + ty + '</span></div>';
    });
    h += '<label class="pk-lag"><span>Lag</span><input type="text" inputmode="numeric" class="pk-lag-in" value="' + (L.lag ? num(L.lag) : '') + '" placeholder="0" autocomplete="off" aria-label="Lag in days"><span>days</span></label>';
    h += '<div class="combo-opt pk-del" role="option" data-act="menu-del"><span class="combo-main">' + SharedIcon.svg('trash') + ' Remove this link</span></div>';
    el.innerHTML = h;
    el.setAttribute('aria-label', 'Link ' + x + ' to ' + y);
    el.hidden = false;
    pkPlace();
  }
  function onMenuDown(e) {
    var L = linkOf(pk.link);
    if (!L) { pkClose(); return; }
    var ty = e.target.closest('[data-ty]');
    if (ty) {
      var t = ty.getAttribute('data-ty');
      if (t !== L.type) { pkEdit(); L.type = t; refresh(false); note(capital(linkSay(L)) + '.', 'info'); }
      pkClose(true);
      return;
    }
    if (e.target.closest('[data-act="menu-del"]')) { var chip = pk.chip; pkRemoveChip(chip); }
  }
  function onPickChange(e) {
    if (!pk || !pk.menu || !e.target.classList.contains('pk-lag-in')) return;
    var L = linkOf(pk.link), v = e.target.value.trim().replace(/[−–]/g, '-');
    if (!L) return;
    var d = v ? PS.parseDays(v.replace(/^\+/, '')) : 0;
    if (d == null || isNaN(d) || Math.round(d) !== d) { note('A lag is a whole number of days, such as 2, or -1 for a lead.'); e.target.value = L.lag || ''; return; }
    if (d !== L.lag) { pkEdit(); L.lag = d; refresh(false); note(capital(linkSay(L)) + '.', 'info'); }
    lagSay(L, L.lag);
  }
  // The menu's sentences follow the lag: as it is typed, and once it is set.
  function lagSay(L, lag) {
    Array.prototype.forEach.call(pickEl().querySelectorAll('[data-ty]'), function (o) {
      var sub = o.querySelector('.combo-sub');
      if (sub) sub.textContent = linkSay({ from: L.from, to: L.to, type: o.getAttribute('data-ty'), lag: lag });
    });
  }
  function onPickLagInput(e) {
    if (!pk || !pk.menu || !e.target.classList.contains('pk-lag-in')) return;
    var L = linkOf(pk.link), v = e.target.value.trim().replace(/[−–]/g, '-');
    if (!L) return;
    // Half typed (a lone minus) or not a whole number yet: the sentences wait.
    var d = v ? PS.parseDays(v.replace(/^\+/, '')) : 0;
    if (d == null || isNaN(d) || Math.round(d) !== d) return;
    lagSay(L, d);
  }

  /* ── Selection, history ── */
  function select(id) {
    sel = id;
    Array.prototype.forEach.call($('sheetBody').querySelectorAll('tr[data-k]'), function (tr) {
      tr.classList.toggle('is-sel', +tr.getAttribute('data-id') === id);
    });
    syncTools();
  }
  function snap() { return JSON.stringify(P); }
  function pushHist(s) { hist.push(s || snap()); if (hist.length > 120) hist.shift(); fut = []; syncTools(); }
  function undo() { if (!hist.length) return; fut.push(snap()); P = clean(JSON.parse(hist.pop())); refresh(true); syncProj(); syncTools(); }
  function redo() { if (!fut.length) return; hist.push(snap()); P = clean(JSON.parse(fut.pop())); refresh(true); syncProj(); syncTools(); }
  function syncTools() {
    var k = sel == null ? -1 : rowIndex(sel);
    $('undoBtn').disabled = !hist.length;
    $('redoBtn').disabled = !fut.length;
    ['indentBtn', 'outdentBtn', 'upBtn', 'downBtn', 'dupBtn', 'delBtn'].forEach(function (b) { $(b).disabled = k < 0; });
    if (k >= 0) {
      $('outdentBtn').disabled = P.rows[k].lvl <= 0 && !(S && S.rows[k] && S.rows[k].level > 0);
      $('indentBtn').disabled = k === 0 || (S && S.rows[k - 1] && S.rows[k].level > S.rows[k - 1].level);
    }
  }

  /* ── Rows: add, delete, indent, move, duplicate ── */
  // The row and every row under it: [k, end).
  function blockEnd(k) {
    var lv = S.rows[k].level, j = k + 1;
    while (j < P.rows.length && S.rows[j].level > lv) j++;
    return j;
  }
  function settleLevels() {
    var ol = PS.outline(P.rows);
    P.rows.forEach(function (r, i) { r.lvl = ol.level[i]; });
  }
  function addRow(where) {
    pushHist();
    var k = sel == null ? -1 : rowIndex(sel), row, at;
    if (where === 'end' || k < 0) {
      row = newRow(P.rows.length ? S.rows[P.rows.length - 1].level : 0);
      if (P.rows.length && S.rows[P.rows.length - 1].isParent) row.lvl = S.rows[P.rows.length - 1].level + 1;
      at = P.rows.length;
    } else {
      var x = S.rows[k];
      if (x.isParent && !P.rows[k].col) { row = newRow(x.level + 1); at = k + 1; }
      else { row = newRow(x.level); at = blockEnd(k); }
    }
    P.rows.splice(at, 0, row);
    // A new task follows the one it is added under, when that is a task.
    var prev = at - 1;
    if (prev >= 0 && !(S.rows[prev] && S.rows[prev].isParent) && P.rows[prev].lvl === row.lvl) {
      P.links.push({ from: P.rows[prev].id, to: row.id, type: 'FS', lag: 0 });
      if (PS.loopWith(P, null)) P.links.pop();
    }
    sel = row.id;
    refresh(true);
    focusCell(row.id, 'name');
  }
  function delRow() {
    var k = sel == null ? -1 : rowIndex(sel);
    if (k < 0) return;
    pushHist();
    var end = blockEnd(k), gone = {};
    P.rows.slice(k, end).forEach(function (r) { gone[r.id] = 1; });
    P.rows.splice(k, end - k);
    P.links = P.links.filter(function (L) { return !gone[L.from] && !gone[L.to]; });
    settleLevels();
    var next = P.rows[Math.min(k, P.rows.length - 1)];
    sel = next ? next.id : null;
    refresh(true);
    if (next) focusCell(next.id, 'name');
    note(end - k > 1 ? 'Deleted the row and the ' + (end - k - 1) + ' under it. Undo (↶) puts them back.' : 'Deleted. Undo (↶) puts it back.', 'info');
  }
  function shiftLevel(by) {
    var k = sel == null ? -1 : rowIndex(sel);
    if (k < 0) return;
    var lv = S.rows[k].level, end = blockEnd(k);
    if (by > 0 && (k === 0 || S.rows[k - 1].level < lv)) return;
    if (by < 0 && lv === 0) return;
    pushHist();
    for (var i = k; i < end; i++) P.rows[i].lvl = S.rows[i].level + by;
    // Outdenting pulls the rows below it that were its siblings under it, as a spreadsheet outline does not: keep them where they are instead.
    settleLevels();
    var before = P.links.length;
    // A link between a phase and a row inside it is no longer allowed.
    compute();
    P.links = P.links.filter(function (L) {
      var a = rowIndex(L.from), b = rowIndex(L.to);
      return !(within(a, b) || within(b, a));
    });
    if (P.links.length < before) note('Links between a phase and a row inside it were removed.', 'info');
    refresh(true);
    focusCell(P.rows[k].id, 'name');
  }
  function within(child, anc) {
    var p = S.rows[child] ? S.rows[child].parent : -1;
    while (p >= 0) { if (p === anc) return true; p = S.rows[p].parent; }
    return false;
  }
  function moveRow(dir) {
    var k = sel == null ? -1 : rowIndex(sel);
    if (k < 0) return;
    var lv = S.rows[k].level, end = blockEnd(k);
    if (dir < 0) {
      // The sibling block above.
      var j = k - 1;
      while (j >= 0 && S.rows[j].level > lv) j--;
      if (j < 0 || S.rows[j].level < lv) return;
      pushHist();
      var block = P.rows.splice(k, end - k);
      Array.prototype.splice.apply(P.rows, [j, 0].concat(block));
    } else {
      if (end >= P.rows.length || S.rows[end].level < lv) return;
      var e2 = blockEnd(end);
      pushHist();
      var block2 = P.rows.splice(k, end - k);
      Array.prototype.splice.apply(P.rows, [k + (e2 - end), 0].concat(block2));
    }
    refresh(true);
    focusCell(sel, 'name');
  }
  function dupRow() {
    var k = sel == null ? -1 : rowIndex(sel);
    if (k < 0) return;
    pushHist();
    var src = P.rows[k], end = blockEnd(k);
    var copy = JSON.parse(JSON.stringify(src));
    copy.id = P.nextId++;
    copy.name = src.name ? src.name + ' (copy)' : '';
    copy.lvl = S.rows[k].level;
    copy.col = false;
    P.rows.splice(end, 0, copy);
    if (S.rows[k].isParent) copy.lvl = S.rows[k].level;   // a copied phase comes without its rows
    P.links.filter(function (L) { return L.to === src.id; }).forEach(function (L) { P.links.push({ from: L.from, to: copy.id, type: L.type, lag: L.lag }); });
    if (PS.loopWith(P, null)) P.links = P.links.filter(function (L) { return L.to !== copy.id; });
    sel = copy.id;
    refresh(true);
    focusCell(copy.id, 'name');
  }
  function toggleFold(k) {
    pushHist();
    P.rows[k].col = !P.rows[k].col;
    refresh(true);
  }
  function focusCell(id, f) {
    var tr = $('sheetBody').querySelector('tr[data-id="' + id + '"]');
    if (!tr) return;
    var el = tr.querySelector('[data-f="' + f + '"]') || tr.querySelector('[data-f="name"]');
    if (el) { el.focus(); if (el.select && el.type !== 'checkbox') el.select(); }
    select(id);
  }

  /* ── Keys, as in a spreadsheet ── */
  function onSheetKey(e) {
    var t = e.target, f = t.getAttribute && t.getAttribute('data-f');
    if (!f) return;
    if (onPickKey(e)) return;
    var tr = t.closest('tr[data-k]'), id = +tr.getAttribute('data-id');
    if (e.altKey && e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); commitFocused(t); shiftLevel(e.key === 'ArrowRight' ? 1 : -1); return; }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); commitFocused(t); addRow('below'); return; }
    if (e.key === 'Escape') { if (focusVal != null && t.type !== 'checkbox') { t.value = focusVal; t.dispatchEvent(new Event('input', { bubbles: true })); } t.blur(); return; }
    if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var down = e.key === 'ArrowDown' || (e.key === 'Enter' && !e.shiftKey);
      var sib = down ? tr.nextElementSibling : tr.previousElementSibling;
      while (sib && !sib.hasAttribute('data-k')) sib = down ? sib.nextElementSibling : sib.previousElementSibling;
      e.preventDefault();
      commitFocused(t);
      if (sib) { var nid = +sib.getAttribute('data-id'); focusCell(nid, f); }
      else if (down && e.key === 'Enter') { sel = id; addRow('below'); var nr = P.rows[rowIndex(sel)]; if (nr && f !== 'name') focusCell(nr.id, f); }
      return;
    }
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && t.type !== 'checkbox') {
      var atStart = t.selectionStart === 0 && t.selectionEnd === 0, atEnd = t.selectionStart === t.value.length && t.selectionEnd === t.value.length;
      if ((e.key === 'ArrowLeft' && !atStart) || (e.key === 'ArrowRight' && !atEnd)) return;
      var cells = Array.prototype.slice.call(tr.querySelectorAll('[data-f]'));
      var at = cells.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1);
      if (at >= 0 && at < cells.length) { e.preventDefault(); cells[at].focus(); if (cells[at].select && cells[at].type !== 'checkbox') cells[at].select(); }
    }
  }
  // A cell let go of (in the table or the editor): its edit joins the history, and what it shows is tidied.
  function cellLeft(e) {
    var t = e.target, f = t.getAttribute && t.getAttribute('data-f');
    if (!f) return;
    var was = focusVal;
    if (focusSnap && snap() !== focusSnap) pushHist(focusSnap);
    focusSnap = null; focusVal = null;
    if (f === 'q') { var kq = rowOf(t); if (kq >= 0) fillPickers(t.closest('tr[data-k]') || $('taskPop'), kq, codeMap()); }
    if (f === 'dur' && S) {
      var k = rowOf(t);
      if (k >= 0) { var r = P.rows[k]; if (typeof r.dur === 'number') t.value = num(r.dur); }
    }
    // A date cell shows the day it holds, as the page writes it, whatever was left typed in it.
    if (isDateF(f)) {
      var k2 = rowOf(t);
      if (k2 >= 0) t.value = dateShown(P.rows[k2][f]);
    }
    // % complete and the Actual dates are made to agree once the one changed is let go of, not
    // as it is typed: a date half typed, or a 100 on its way to being typed, would set the others.
    if (isProgF(f) && was != null && t.value !== was) settleProgress(rowOf(t), f);
  }
  // Moving off a link or resource cell by keyboard commits it first.
  function commitFocused(t) {
    if (/^(pred|succ|res)$/.test(t.getAttribute('data-f'))) { if (t.value.trim()) pkCommit(t); pkClose(); return; }
    if (focusVal != null && t.value !== focusVal && /^(start|finish|deadline|aStart|aFinish)$/.test(t.getAttribute('data-f'))) {
      t.dispatchEvent(new Event('change', { bubbles: true }));
      focusVal = t.value;
    }
  }

  /* ── Pasting a block from a spreadsheet ── */
  function onSheetPaste(e) {
    var t = e.target, f = t.getAttribute && t.getAttribute('data-f');
    if (!f) return;
    var text = (e.clipboardData || window.clipboardData).getData('text');
    if (!/[\t\n]/.test(text.replace(/\r?\n$/, ''))) {
      // One date pasted into a date cell is read the way a file's is (2027-03-04, 4/3/2027, 4 Mar 2027).
      if (isDateF(f)) {
        e.preventDefault();
        var k1 = rowOf(t), v1 = readDateInput(text);
        if (k1 < 0) return;
        if (v1 && !plausible(v1)) { note('Row ' + S.rows[k1].code + ': "' + text.trim().slice(0, 40) + '" is not a date. Pick one, or paste it as 2027-03-04 or 4 Mar 2027.'); return; }
        pushHist();
        t.value = dateShown(v1);
        setDate(k1, f, v1);
        refresh(false);
        if (focusSnap != null) focusSnap = snap();
      }
      return;
    }
    e.preventDefault();
    var grid = text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map(function (l) { return l.split('\t'); });
    var k = rowOf(t), c0 = FIELDS.indexOf(f);
    if (k < 0 || c0 < 0) return;
    pushHist();
    var lvl = S.rows[k].level, linkJobs = [], progJobs = [];
    grid.forEach(function (cells, ri) {
      var i = k + ri;
      if (i >= P.rows.length) { P.rows.push(newRow(lvl)); P.rows[P.rows.length - 1].dur = null; }
      var r = P.rows[i], prog = {};
      progJobs.push({ r: r, prog: prog });
      cells.forEach(function (v, ci) {
        var fld = FIELDS[c0 + ci];
        if (!fld) return;
        v = String(v).trim();
        if (isProgF(fld)) prog[fld] = v;
        if (fld === 'name') r.name = v;
        else if (isDateF(fld)) { r[fld] = readDateInput(v); if (!r[fld] && noPlanDate(fld) && fld !== 'deadline') delete r[fld]; }
        else if (fld === 'dur') { var d = PS.parseDays(v); r.dur = !v ? null : d == null || isNaN(d) ? v : d; if (r.dur === 0) r.ms = true; }
        else if (fld === 'ms') { r.ms = /^(yes|y|true|1|x|✓)$/i.test(v); if (r.ms) r.dur = 0; }
        else if (fld === 'pred' || fld === 'succ') linkJobs.push({ id: r.id, dir: fld, text: v });
        else if (fld === 'pct') { var pn = PS.parsePct(v); if (!v) delete r.pct; else if (pn != null && !isNaN(pn)) r.pct = Math.max(0, Math.min(100, pn)); }
        else if (fld === 'res') {
          var pa = PS.parseAssignText(v);
          r.asg = pa.items.map(function (it) {
            var res = null;
            P.res.forEach(function (x) { if (!res && x.name.toLowerCase() === it.name.toLowerCase()) res = x; });
            if (!res) { res = { id: P.nextId++, name: it.name, type: 'man', cap: null, from: '', to: '' }; P.res.push(res); }
            return { r: res.id, q: it.q };
          });
        }
      });
    });
    // A row pasted with Start, Finish and Duration that disagree keeps Start and Duration, as the schedule reads it.
    var settled = [];
    grid.forEach(function (cells, ri) {
      var r2 = P.rows[k + ri];
      if (r2 && PS.agreeRow(r2)) settled.push(r2);
    });
    compute();
    var skipped = 0;
    linkJobs.forEach(function (j) {
      var byCode = {};
      P.rows.forEach(function (row, i) { byCode[S.rows[i].code] = row.id; });
      var keep = P.links.filter(function (L) { return j.dir === 'pred' ? L.to !== j.id : L.from !== j.id; });
      var add = [];
      PS.parseLinkText(j.text).links.forEach(function (L) {
        var o = byCode[L.code];
        if (!o || o === j.id) { skipped++; return; }
        add.push(j.dir === 'pred' ? { from: o, to: j.id, type: L.type, lag: L.lag } : { from: j.id, to: o, type: L.type, lag: L.lag });
      });
      var cand = keep.concat(add);
      if (PS.loopWith({ rows: P.rows, links: cand }, null)) { skipped += add.length; return; }
      P.links = cand;
    });
    /* % complete and the Actual dates pasted agree, as typed ones do: an
       Actual finish pasted wins, else a % complete, else an Actual start. */
    compute();
    var progRows = [];
    progJobs.forEach(function (j) {
      var o = j.prog, f = o.aFinish ? 'aFinish' : o.pct != null ? 'pct' : o.aStart != null ? 'aStart' : o.aFinish != null ? 'aFinish' : null;
      var i3 = P.rows.indexOf(j.r);
      if (!f || i3 < 0 || S.rows[i3].isParent) return;
      if (PS.agreeProgress(j.r, S.rows[i3], f).length) progRows.push(S.rows[i3].code);
    });
    refresh(true);
    var settledCodes = settled.map(function (r2) { var i2 = P.rows.indexOf(r2); return i2 >= 0 ? S.rows[i2].code : ''; }).filter(Boolean);
    note('Pasted ' + grid.length + ' row' + (grid.length > 1 ? 's' : '') + '.' + (skipped ? ' ' + skipped + ' link' + (skipped > 1 ? 's' : '') + ' could not be read or would loop, so ' + (skipped > 1 ? 'they were' : 'it was') + ' left out.' : '') +
      (settledCodes.length ? ' The Finish on row' + (settledCodes.length > 1 ? 's ' : ' ') + settledCodes.join(', ') + ' did not agree with the Start and Duration, so it was cleared and now follows them.' : '') +
      (progRows.length ? ' On row' + (progRows.length > 1 ? 's ' : ' ') + progRows.join(', ') + ', % complete and the Actual dates were made to agree: an Actual finish is 100%, and a task under way has an Actual start.' : ''), skipped ? 'bad' : 'info');
  }

  /* ══ Resources ══════════════════════════════════════════════════════════ */
  function renderRes() {
    var body = $('resBody'), active = document.activeElement, g = gran();
    var fresh = body.children.length !== P.res.length || Array.prototype.some.call(body.children, function (tr, i) { return +tr.getAttribute('data-id') !== (P.res[i] && P.res[i].id); });
    if (fresh) {
      body.innerHTML = P.res.map(function (r, i) {
        return '<tr data-id="' + r.id + '">' +
          '<td class="r-name"><input class="cell" data-rf="name" value="' + esc(r.name) + '" placeholder="Name" aria-label="Resource name ' + (i + 1) + '" autocomplete="off" spellcheck="false"></td>' +
          '<td class="r-type"><select data-rf="type" aria-label="Type of resource ' + (i + 1) + '"><option value="man"' + (r.type === 'man' ? ' selected' : '') + '>Man</option><option value="machine"' + (r.type === 'machine' ? ' selected' : '') + '>Machine</option><option value="money"' + (r.type === 'money' ? ' selected' : '') + '>Money</option></select></td>' +
          '<td class="r-cap"><div class="unit-wrap"><input class="cell num" data-rf="cap" inputmode="decimal" value="' + esc(num(r.cap)) + '" placeholder="No limit" aria-label="Capacity of resource ' + (i + 1) + '" autocomplete="off"><span class="cell-unit" data-o="capu"></span></div></td>' +
          '<td class="r-price"><input class="cell num" data-rf="price" inputmode="decimal" value="' + esc(num(r.price)) + '" placeholder="No cost" aria-label="Unit price of resource ' + (i + 1) + '" autocomplete="off"><span class="ro" data-o="pna">–</span></td>' +
          '<td class="r-date">' + dateField('data-rf="from"', r.from, 'Available from, resource ' + (i + 1)) + '</td>' +
          '<td class="r-date">' + dateField('data-rf="to"', r.to, 'Available to, resource ' + (i + 1)) + '</td>' +
          '<td class="r-out" data-o="peak"></td><td class="r-status" data-o="st"></td>' +
          '<td class="r-del">' + SharedIcon.button('trash', 'Delete resource ' + (r.name || i + 1), '', 'data-act="delres"') + '</td></tr>';
      }).join('');
    }
    Array.prototype.forEach.call(body.children, function (tr, i) {
      if (P.res[i]) {
        paintDate(tr.querySelector('[data-rf="from"]'), P.res[i].from, 'Any time'); paintDate(tr.querySelector('[data-rf="to"]'), P.res[i].to, 'Any time');
        // Capacity's unit: people or machines at work at once on any day (the Scale never changes it), or a whole budget.
        var cu = tr.querySelector('[data-o="capu"]'), cuT = P.res[i].type === 'money' ? 'total' : '/day';
        if (cu && cu.textContent !== cuT) cu.textContent = cuT;
        // A unit price is for people and machines; Money's amounts are costs already.
        var pr = tr.querySelector('[data-rf="price"]'), money = P.res[i].type === 'money';
        if (pr) { pr.hidden = money; tr.querySelector('[data-o="pna"]').hidden = !money; if (pr !== active) { var pv = num(P.res[i].price); if (pr.value !== pv) pr.value = pv; } }
      }
      var info = S.res[i];
      if (!info) return;
      var peak = num(info.type === 'money' ? info.total : info.peak);
      tr.querySelector('[data-o="peak"]').textContent = info.uses.length ? peak + (info.type === 'money' ? ' total' : '/day') : '–';
      var st = info.issues.length ? info.issues.map(function (is) { return '<span class="chip over">' + esc(is.kind === 'over' ? 'Over capacity ' + info.overDays + ' d' : is.kind === 'budget' ? 'Over budget' : 'Outside availability') + '</span>'; }).join('')
        : info.uses.length ? '<span class="chip ok">Within limits</span>' : '<span class="chip ok">Not assigned</span>';
      var cell = tr.querySelector('[data-o="st"]');
      cell.innerHTML = '<div class="chips">' + st + '</div>';
      if (info.issues.length) cell.setAttribute('data-tip', info.issues.map(function (is) { return is.msg; }).join(' ')); else cell.removeAttribute('data-tip');
      var cap = tr.querySelector('[data-rf="cap"]');
      if (cap && cap !== active) cap.placeholder = info.type === 'money' ? 'No budget' : 'No limit';
    });
  }
  function onResInput(e) {
    var t = e.target, f = t.getAttribute('data-rf');
    if (!f) return;
    var tr = t.closest('tr[data-id]'), r = resById(+tr.getAttribute('data-id'));
    if (!r) return;
    if (f === 'name') { r.name = t.value; refreshResNames(); refreshSoon(); }
    else if (f === 'cap') { var v = t.value.trim(), n = PS.parseAmount(v); r.cap = !v ? null : n == null || isNaN(n) ? r.cap : n; refreshSoon(); }
    else if (f === 'price') { var pv = t.value.trim(), pn = PS.parseAmount(pv); if (!pv) delete r.price; else if (pn != null && !isNaN(pn) && pn >= 0) r.price = pn; refreshSoon(); }
    else if (f === 'from' || f === 'to') return;   // read once typed: onResChange
    else if (f === 'type') { pushHist(); r.type = t.value; refresh(false); }
  }
  function onResChange(e) {
    var t = e.target, f = t.getAttribute('data-rf');
    if (!f) return;
    var r = resById(+t.closest('tr[data-id]').getAttribute('data-id'));
    if (f === 'from' || f === 'to') {
      var raw = t.value.trim(), v = raw ? readDateInput(raw) : '';
      if (raw && !plausible(v)) { note((r.name || 'Resource') + ': "' + raw.slice(0, 40) + '" is not a date. Type it as DD/MM/YYYY, such as 17/03/2027, or pick it on the calendar.'); t.value = dateShown(r[f]); return; }
      t.value = dateShown(v);
      if (v === dateVal(r[f])) return;
      r[f] = v; refresh(false);
    }
    if (f === 'cap') { var n = PS.parseAmount(t.value.trim()); if (t.value.trim() && (n == null || isNaN(n))) { note('Capacity must be a number, such as 3 or 25,000.'); t.value = num(r.cap); } }
    if (f === 'price') { var pn = PS.parseAmount(t.value.trim()); if (t.value.trim() && (pn == null || isNaN(pn) || pn < 0)) { note('Unit price must be a number of 0 or more, such as 400 or 55.5.'); t.value = num(r.price); } refresh(false); }
  }
  function addRes() {
    pushHist();
    var n = P.res.length + 1;
    P.res.push({ id: P.nextId++, name: 'Resource ' + n, type: 'man', cap: null, from: '', to: '' });
    refresh(false);
    var last = $('resBody').lastElementChild;
    if (last) { var i = last.querySelector('[data-rf="name"]'); i.focus(); i.select(); }
  }
  function delRes(id) {
    pushHist();
    var r = resById(id);
    P.res = P.res.filter(function (x) { return x.id !== id; });
    P.rows.forEach(function (row) { row.asg = (row.asg || []).filter(function (a) { return a.r !== id; }); });
    refresh(false);
    refreshResNames();
    note('Deleted ' + (r && r.name ? r.name : 'the resource') + ' from every task. Undo (Ctrl+Z) puts it back.', 'info');
  }

  /* ══ Checks, summary, verdict, assumptions ═════════════════════════════ */
  function renderChecks() {
    var items = [], codes = S.rows;
    S.problems.forEach(function (p) {
      items.push({ lvl: p.level, row: p.row, col: p.col, msg: (p.row != null ? 'Row ' + codes[p.row].code + (codes[p.row].name ? ' (' + codes[p.row].name + ')' : '') + ': ' : '') + p.msg });
    });
    S.conflicts.forEach(function (c) { items.push({ lvl: 'error', res: c.res, msg: c.msg }); });
    items.sort(function (a, b) { return (a.lvl === 'error' ? 0 : 1) - (b.lvl === 'error' ? 0 : 1); });
    $('checks').hidden = !items.length;
    $('checkList').innerHTML = items.slice(0, 60).map(function (it, i) {
      return '<li><span class="ck-kind ' + (it.lvl === 'error' ? 'ck-err' : 'ck-warn') + '">' + (it.lvl === 'error' ? 'Fix' : 'Note') + '</span><span>' + esc(it.msg) +
        (it.row != null ? ' <button type="button" data-go="' + i + '">Show</button>' : '') + '</span></li>';
    }).join('') + (items.length > 60 ? '<li><span>…and ' + (items.length - 60) + ' more.</span></li>' : '');
    $('checkList').__items = items;
  }
  function onCheckClick(e) {
    var b = e.target.closest('[data-go]');
    if (!b) return;
    var it = $('checkList').__items[+b.getAttribute('data-go')];
    if (!it || it.row == null) return;
    // Open any phase that hides the row.
    var p = S.rows[it.row].parent, opened = false;
    while (p >= 0) { if (P.rows[p].col) { P.rows[p].col = false; opened = true; } p = S.rows[p].parent; }
    if (opened) refresh(true);
    var f = { name: 'name', start: 'start', finish: 'finish', dur: 'dur', deadline: 'deadline', pred: 'pred', res: 'res', pct: 'pct', aStart: 'aStart', aFinish: 'aFinish' }[it.col] || 'name';
    focusCell(P.rows[it.row].id, f);
  }
  function spanText(days, g) {
    var v = D.inUnit(days, g);
    return v + ' ' + D.unitWord(g, +v === 1 ? 1 : 2);
  }
  // The line in the toolbar: the finish, the length and what needs a look.
  function renderTbSummary() {
    var g = gran();
    if (!S.acts.length) { $('tbSummary').innerHTML = ''; return; }
    var fin = S.finish - 1;
    $('tbSummary').innerHTML = 'Finish <strong>' + esc(PS.fmt(fin)) + '</strong> · <strong>' + esc(spanText(S.span, g)) + '</strong> · ' + S.counts.critical + ' critical' +
      (S.counts.late ? ' · <span class="bad">' + S.counts.late + ' late</span>' : '') + (S.counts.conflicts ? ' · <span class="bad">' + S.counts.conflicts + ' conflict' + (S.counts.conflicts > 1 ? 's' : '') + '</span>' : '');
  }
  /* The answer under the workspace. The Gantt Chart Maker asks when: the
     finish and the dates. The Project Schedule Network Diagram Maker asks what waits for
     what: the critical path, its events and dummies, and the float. */
  function renderSummary() {
    var g = gran(), has0 = S.acts.length > 0, net = PAGE.summary === 'network';
    function set(id, v, sub) { $(id).textContent = v; if (sub != null) $(id + 'Sub').textContent = sub; }
    renderTbSummary();
    if (!has0) {
      ['mStart', 'mFinish', 'mSpan', 'mCrit', 'mLate', 'mRes', 'mEvents', 'mFloat'].forEach(function (id) { set(id, '–', ''); if ($(id).parentNode) $(id).parentNode.classList.remove('is-bad', 'is-crit'); });
      SharedVerdict.set('verdict', { tone: '', title: 'Add your first task to see the ' + (net ? 'network and its critical path.' : 'schedule.'), body: 'Pick a Quick Start, open an Excel file, or type tasks into the table above.' });
      return;
    }
    var fin = S.finish - 1;
    set('mStart', PS.fmt(S.start), PS.ymd(S.start) ? weekday(S.start) : '');
    set('mFinish', PS.fmt(fin), weekday(fin));
    set('mSpan', spanText(S.span, g), g === 'day' ? 'calendar days' : S.span + ' calendar days');
    set('mCrit', S.counts.critical + ' of ' + S.counts.activities, critNames());
    set('mLate', String(S.counts.late), S.counts.late ? 'worst ' + S.counts.lateDays + ' day' + (S.counts.lateDays === 1 ? '' : 's') + ' late' : deadlineCount() ? 'all deadlines met' : 'no deadlines set');
    set('mRes', String(S.counts.conflicts), S.res.length ? S.res.length + ' resource' + (S.res.length === 1 ? '' : 's') : 'no resources');
    if (has('mEvents')) {
      var A = netA('arrow'), ev = A.nodes.length, dm = A.arrows.filter(function (e) { return e.kind === 'dummy'; }).length;
      set('mEvents', ev + ' · ' + dm, ev + ' event' + (ev === 1 ? '' : 's') + ', ' + dm + ' dumm' + (dm === 1 ? 'y' : 'ies') + ' in the arrow diagram');
    }
    if (has('mFloat')) {
      var most = null;
      S.acts.forEach(function (k) { var x = S.rows[k]; if (x.tf != null && (most == null || x.tf > S.rows[most].tf)) most = k; });
      var mx = most == null ? null : S.rows[most];
      set('mFloat', mx ? spanText(Math.max(0, mx.tf), g) : '–', mx ? mx.code + ' ' + mx.name : '');
    }
    $('mCrit').parentNode && $('mCrit').parentNode.classList.toggle('is-crit', S.counts.critical > 0);
    $('mLate').parentNode && $('mLate').parentNode.classList.toggle('is-bad', S.counts.late > 0);
    $('mRes').parentNode && $('mRes').parentNode.classList.toggle('is-bad', S.counts.conflicts > 0);
    var errs = S.problems.filter(function (p) { return p.level === 'error'; }).length;
    var path = critPath();
    var title = net ? 'The critical path takes ' + spanText(S.span, g) + ': ' + S.counts.critical + ' of ' + S.counts.activities + ' activities have no float.'
      : 'Finishes on ' + PS.fmt(fin) + ', ' + spanText(S.span, g) + ' after it starts.';
    var bits = [];
    if (S.counts.late) bits.push(S.counts.late + ' deadline' + (S.counts.late === 1 ? ' is' : 's are') + ' missed, by up to ' + S.counts.lateDays + ' day' + (S.counts.lateDays === 1 ? '' : 's'));
    if (S.counts.conflicts) bits.push(S.counts.conflicts + ' resource conflict' + (S.counts.conflicts === 1 ? '' : 's'));
    if (errs) bits.push(errs + ' entr' + (errs === 1 ? 'y needs' : 'ies need') + ' fixing (see Checks above the table)');
    var body = (path ? 'Critical path: ' + path + (net ? ', finishing on ' + PS.fmt(fin) : '') + '. ' : '') + (bits.length ? capital(bits.join(', ')) + '.' : 'Every deadline is met and no resource is over its limit.');
    SharedVerdict.set('verdict', { tone: bits.length ? 'warn' : 'good', title: title, body: body });
  }
  function capital(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function weekday(d) { return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][PS.ymd(d).w]; }
  function deadlineCount() { return S.acts.filter(function (k) { return S.rows[k].deadline != null; }).length; }
  function critNames() {
    var n = S.acts.filter(function (k) { return S.rows[k].critical; }).length;
    return n ? 'no float to spare' : 'every task has float';
  }
  // The critical chain as WBS codes, in schedule order (the longest one shown).
  function critPath() {
    var crit = S.order.filter(function (k) { return S.rows[k].critical; });
    if (!crit.length) return '';
    var codes = crit.map(function (k) { return S.rows[k].code; });
    if (codes.length > 12) return codes.slice(0, 6).join(' → ') + ' → … → ' + codes.slice(-3).join(' → ');
    return codes.join(' → ');
  }
  function renderAssumes() {
    var L = [], g = gran();
    L.push('Durations are <strong>calendar days</strong>, weekends and holidays included. A task of 5 days that starts on a Monday finishes on the Friday.');
    if (S.acts.length) {
      var p0 = P.start && PS.parseDate(P.start) != null;
      L.push('A task with no Start and no predecessor begins on the project start, <strong>' + esc(PS.fmt(S.p0)) + '</strong>' + (p0 ? ', as set above.' : ', the earliest Start in the table.'));
    }
    var types = {};
    S.links.forEach(function (e) { types[e.type] = 1; });
    var lag = S.links.some(function (e) { return e.lag; });
    L.push('Links are drawn ' + (Object.keys(types).length ? 'as entered (' + Object.keys(types).join(', ') + ')' : 'finish-to-start unless you write SS, FF or SF') + (lag ? ', with the lags and leads entered counted in calendar days.' : '.'));
    L.push('The critical path comes from the <strong>critical path method (CPM)</strong>: a forward pass for the earliest dates, a backward pass from the project finish for the latest. An activity is critical when its total float is 0 or less.');
    if (deadlineCount()) L.push('A <strong>Deadline</strong> is a target, never a date a task is planned on: the schedule may run past it, and the backward pass counts back from it, so a missed deadline shows as days late and negative float. A Finish is where the task ends, and always agrees with its Duration.');
    if (S.res.length) L.push('Resources are checked, not levelled: a task never moves to free up a resource. Man and Machine count the units at work on each day a task runs, against a capacity per day that the Scale does not change; Money spreads each cost evenly over its task.');
    // How tasks weigh in a phase's % complete: by cost when anything costs something, else by days.
    if (S.acts.length) L.push(S.weightBy === 'cost'
      ? 'Each task is <strong>weighted by its cost</strong>: its Money amounts, plus each Man or Machine amount a day times its days times the Unit price. A phase’s % complete, and the project’s (<strong>' + esc(pctText(S.pct)) + '%</strong>), is the cost-weighted average of its tasks’, a blank counting as 0.'
      : 'Nothing has a cost yet, so each task is <strong>weighted by its days</strong>. A phase’s % complete, and the project’s (<strong>' + esc(pctText(S.pct)) + '%</strong>), is the weighted average of its tasks’, a blank counting as 0. A Unit price on Man and Machine, or a Money amount on a task, weighs them by cost instead.');
    if (g !== 'day') L.push('Shown in <strong>' + (g === 'week' ? 'weeks of 7 days' : 'months of 30.44 days on average') + '</strong>. Dates and durations are still kept in days.');
    if (S.acts.length) L.push('The arrow and node diagrams count time from <strong>' + esc(D.dayTag(0, g)) + ', ' + esc(PS.fmt(S.start)) + '</strong>: a time is written ' + esc(D.dayTag(g === 'day' ? 4 : g === 'week' ? 7 : 30.4375, g)) + ' (that many ' + D.unitWord(g, 2) + ' after it) and a length ' + esc(D.durTag(g === 'day' ? 4 : g === 'week' ? 7 : 30.4375, g)) + '.');
    L.push('Nothing leaves your browser: the project is kept in this browser’s storage and in the files you download.');
    $('assumptions').innerHTML = L.map(function (s) { return '<li>' + s + '</li>'; }).join('');
  }

  /* ══ The views ══════════════════════════════════════════════════════════ */
  // The views this page has: the options of its View switch, in order.
  var VIEWS = Array.prototype.map.call($('viewSel').options || [], function (o) { return o.value; });
  if (!VIEWS.length) VIEWS = ['table'];
  function hasView(v) { return VIEWS.indexOf(v) >= 0; }
  function setView(v) {
    if (!hasView(v)) v = 'table';
    if ($('viewSel').value !== v) $('viewSel').value = v;
    closePop();
    pin = null; hov = null;
    VIEWS.forEach(function (k) { $(k + 'Card').hidden = k !== v; });
    drawView();
  }
  function drawView() {
    var v = view();
    if (XVIEWS[v] && typeof XVIEWS[v].draw === 'function') XVIEWS[v].draw(P, S, API);
    else if (v === 'gantt') drawGantt();
    else if (v === 'arrow') drawArrow();
    else if (v === 'node') drawNode();
  }
  function tags() {
    var out = {};
    P.rows.forEach(function (r, i) {
      if (S.rows[i].isParent) return;
      var t = resTextFor(r).replace(/\[[^\]]*\]/g, '');
      if (t) out[i] = t;
    });
    return out;
  }
  function sig(kind) {
    return kind + ':' + gran() + ':' + S.acts.length + ':' + S.start + ':' + S.finish + ':' + S.counts.critical + ':' + S.counts.late + ':' +
      ($('gLinks').checked ? 1 : 0) + ($('gFloat').checked ? 1 : 0) + ($('aCodes').checked ? 1 : 0) + ($('gRes').checked ? 1 : 0) + ':' + document.body.classList.contains('light') + ':' + P.rows.length + ':' + P.links.length +
      ($('gActual').checked || $('aActual').checked || $('nActual').checked ? ':a' + ($('gActual').checked ? 1 : 0) + ($('aActual').checked ? 1 : 0) + ($('nActual').checked ? 1 : 0) + ':' + Math.round(S.pct * 100) : '');
  }
  var lastG = null;
  function drawGantt() {
    var host = $('ganttStage'), scroll = $('ganttScroll');
    if (!S.acts.length) { host.innerHTML = '<div class="stage-empty">Add tasks in the Table view to draw the Gantt chart.</div>'; host.setAttribute('data-share-sig', ''); lastG = null; syncOv('gantt'); renderPin(); return; }
    var C = D.palette(), g = gran();
    var gz = ganttZoom(), labelW = gz.labelW;
    if (gZoom[g] < gz.min) gZoom[g] = gz.min;
    var ppd = gz.base * gZoom[g];
    var rgDays = Math.max(1, (S.finish - S.start) + 60);
    if (rgDays * ppd > 60000) ppd = 60000 / rgDays;
    var withRes = $('gRes').checked;
    lastG = D.gantt(S, P, { gran: g, ppd: ppd, labelW: labelW, fillW: gz.avail, links: $('gLinks').checked, float: $('gFloat').checked, res: withRes, actual: $('gActual').checked, page: true, tags: withRes ? tags() : null }, C);
    host.innerHTML = D.toSvg(lastG.scene, { page: true, layers: true, id: 'ganttSvg', role: 'Gantt chart of ' + (P.name || 'the project') });
    host.setAttribute('data-share-sig', sig('g'));
    stick();
    legend('ganttLegend', ganttKey(C, false));
    syncOv('gantt');
    renderPin();
    syncZoomBtns('gantt');
  }
  /* How far the Gantt chart may zoom: its day width at zoom 1 (the plot fitted
     to the stage) and the least zoom, where the whole span of the project
     just fills the stage. Zooming out further would only add blank space. */
  function ganttZoom() {
    var g = gran(), w = $('ganttScroll').clientWidth || 900, labelW = w < 640 ? 170 : 290;
    var avail = Math.max(200, w - labelW - 4), base = D.fitPpd(S, P, g, avail);
    var rg = D.chartRange(S, P, g), days = Math.max(1, rg.t1 - rg.t0);
    return { labelW: labelW, avail: avail, base: base, min: Math.min(1, avail / (days * base)) };
  }
  /* The least zoom of a network diagram: the whole of it in view. */
  function netZoomMin(v, R) {
    var net = R ? { R: R } : netOf(v), sc = $(v + 'Scroll');
    if (!net || !sc) return 0.25;
    var full = $('workspace').classList.contains('is-full');
    var aw = Math.max(120, (sc.clientWidth || 900) - 4), ah = Math.max(120, (full ? sc.clientHeight : Math.min(window.innerHeight * 0.74, 820)) - 4);
    return Math.min(1, aw / net.R.scene.w, ah / net.R.scene.h);
  }
  // The zoom-out button rests once there is nothing more to bring into view.
  function syncZoomBtns(v) {
    var out = $({ gantt: 'gZoomOut', arrow: 'aZoomOut', node: 'nZoomOut' }[v]);
    if (!out) return;
    var at = true;
    if (v === 'gantt') { if (lastG) at = gZoom[gran()] <= ganttZoom().min + 1e-6; }
    else { var svg = chartSvg(v), net = netOf(v); if (svg && net) at = +svg.getAttribute('width') / net.R.scene.w <= netZoomMin(v) + 1e-6; }
    out.disabled = at;
  }
  // The timescale and the names stay in view as the chart scrolls.
  function stick() {
    var sc = $('ganttScroll'), svg = $('ganttSvg');
    if (!svg) return;
    var x = sc.scrollLeft, y = sc.scrollTop;
    var lab = svg.querySelector('.ly-labels'), top = svg.querySelector('.ly-scale'), cor = svg.querySelector('.ly-corner');
    if (lab) lab.setAttribute('transform', x ? 'translate(' + x + ' 0)' : '');
    if (top) top.setAttribute('transform', y ? 'translate(0 ' + y + ')' : '');
    if (cor) cor.setAttribute('transform', x || y ? 'translate(' + x + ' ' + y + ')' : '');
  }
  function ganttKey(C, exp) {
    // With Actuals, a bar is the plan, hollow, and solid as far as its % complete.
    var k = $('gActual').checked
      ? [{ kind: 'box', color: C['line-a'], label: 'Planned' }, { kind: 'part', color: C['line-a'], label: 'Solid to % complete' }, { kind: 'part', color: C.gold, label: 'Critical' },
         { kind: 'diamond', color: C['line-a'], label: 'Milestone' }]
      : [{ kind: 'bar', color: C['line-a'], label: 'Activity' }, { kind: 'bar', color: C.gold, label: 'Critical' },
         { kind: 'diamond', color: C['line-a'], label: 'Milestone' }];
    if (S.rows.some(function (x) { return x.isParent; })) k.push({ kind: 'line', color: C.text, sw: 5, label: 'Phase' });
    if ($('gFloat').checked && S.acts.some(function (a) { return S.rows[a].tf > 0; })) k.push({ kind: 'line', color: C['chart-text'], label: 'Total float' });
    if (deadlineCount()) k.push({ kind: 'flag', color: C.text, label: 'Deadline' });
    if (S.counts.late) k.push({ kind: 'bar', color: C.negative, label: 'Past deadline' });
    if ($('gRes').checked && S.acts.some(function (a) { return S.rows[a].over.length; })) k.push({ kind: 'ring', color: C.negative, label: 'Resource conflict' });
    return k;
  }
  // A time on a network diagram is a point, counted from the first day: D4 (W4, M4 in weeks, months).
  function timeWord() { var g = gran(); return g === 'week' ? 'week' : g === 'month' ? 'month' : 'day'; }
  function arrowKey(C, exp) {
    var k = [{ kind: 'line', color: C['line-a'], sw: 1.8, label: 'Activity' }, { kind: 'line', color: C.gold, sw: 2.4, label: 'Critical' },
            { kind: 'line', color: C['chart-text'], dash: '5 4', label: 'Dummy or link' }];
    // The export says what an event holds in its subtitle.
    if (!exp) k.push({ kind: 'ring', color: C['chart-text'], label: 'Event: number, earliest | latest ' + timeWord() });
    if ($('aActual').checked) k.push({ kind: 'pill', color: C['line-a'], label: '% complete, ✓ when done' });
    return k;
  }
  function nodeKey(C) {
    var k = [{ kind: 'box', color: C['chart-text'], sw: 1.2, label: 'Activity' }, { kind: 'box', color: C.gold, sw: 2.2, label: 'Critical' },
             { kind: 'line', color: C['chart-text'], label: 'Link' }];
    if (S.acts.some(function (a) { var x = S.rows[a]; return x.late > 0 || (x.over && x.over.length); })) k.push({ kind: 'box', color: C.negative, dash: '3 2', label: 'Late or over a resource' });
    if ($('nActual').checked) k.push({ kind: 'progress', color: C['line-a'], label: '% complete, ✓ when done' });
    return k;
  }
  // The key on the page, drawn as small SVGs from the same items as the export's.
  function legend(id, items) {
    $(id).innerHTML = items.map(function (it) {
      var s = '';
      if (it.kind === 'bar') s = '<rect x="1" y="2" width="20" height="10" rx="2.5" fill="' + it.color + '"/>';
      else if (it.kind === 'diamond') s = '<polygon points="11,1 17,7 11,13 5,7" fill="' + it.color + '"/>';
      else if (it.kind === 'line') s = '<line x1="1" y1="7" x2="21" y2="7" stroke="' + it.color + '" stroke-width="' + (it.sw || 1.6) + '"' + (it.dash ? ' stroke-dasharray="' + it.dash + '"' : '') + '/>';
      else if (it.kind === 'flag') s = '<line x1="11" y1="2" x2="11" y2="13" stroke="' + it.color + '" stroke-width="1.4" stroke-dasharray="2 2"/><polygon points="6.5,1 15.5,1 11,7" fill="' + it.color + '"/>';
      else if (it.kind === 'ring') s = '<circle cx="11" cy="7" r="5.5" fill="none" stroke="' + it.color + '" stroke-width="1.6"/>';
      else if (it.kind === 'box') s = '<rect x="2" y="2" width="18" height="10" rx="2" fill="none" stroke="' + it.color + '" stroke-width="' + (it.sw || 1.6) + '"' + (it.dash ? ' stroke-dasharray="' + it.dash + '"' : '') + '/>';
      else if (it.kind === 'part') s = '<path d="M3.5 2H12V12H3.5Q1 12 1 9.5V4.5Q1 2 3.5 2Z" fill="' + it.color + '"/><rect x="1.7" y="2.7" width="18.6" height="8.6" rx="2" fill="none" stroke="' + it.color + '" stroke-width="1.4"/>';
      else if (it.kind === 'pill') s = '<rect x="1" y="1.5" width="20" height="11" rx="5.5" fill="' + it.color + '"/><path d="M6.8 7.1L9.6 9.8L15.2 4.4" fill="none" stroke="var(--panel)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>';
      else if (it.kind === 'progress') s = '<circle cx="11" cy="7" r="5.3" fill="none" stroke="var(--border)" stroke-width="2.4"/><path d="M11 1.7A5.3 5.3 0 1 1 7.88 11.29" fill="none" stroke="' + it.color + '" stroke-width="2.4" stroke-linecap="round"/>';
      return '<span><svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">' + s + '</svg>' + esc(it.label) + '</span>';
    }).join('');
  }

  /* What the box under a chart says: the task, link or event under the
     pointer, or, once a link or an event is clicked, that one (pinned), with
     a way to remove the link there. A task clicked opens the editor instead. */
  function keyAt(el) { var t = el && el.closest ? el.closest('[data-k]') : null; return t ? t.getAttribute('data-k') : null; }
  function hoverBox(v, key) {
    if (pin && pin.view === v) return;
    var box = $(v + 'Hover');
    if (key == null || !S.acts.length) { box.innerHTML = defaultHover(v); return; }
    if (/^l\d+$/.test(key)) { var L = P.links[+key.slice(1)]; box.innerHTML = L ? linkBox(L, false) : defaultHover(v); return; }
    if (/^n\d+$/.test(key)) { box.innerHTML = eventBox(+key.slice(1)) || defaultHover(v); return; }
    box.innerHTML = S.rows[+key] ? describe(+key) : defaultHover(v);
  }
  var TYPE_WORDS = { FS: 'finish to start', SS: 'start to start', FF: 'finish to finish', SF: 'start to finish' };
  function linkOf(o) { for (var i = 0; i < P.links.length; i++) if (P.links[i].from === o.from && P.links[i].to === o.to) return P.links[i]; return null; }
  function linkBox(L, withBtn) {
    var a = rowIndex(L.from), b = rowIndex(L.to), g = gran();
    if (a < 0 || b < 0) return '';
    var x = S.rows[a], y = S.rows[b], src = P.links.indexOf(L);
    var es = S.links.filter(function (e) { return e.src === src; });
    var s = '<strong>Link</strong> · <span class="mono">' + esc(x.code) + '</span> ' + esc(x.name || '(no name)') + ' → <span class="mono">' + esc(y.code) + '</span> ' + esc(y.name || '(no name)') +
      ' · ' + esc(linkSay(L));
    if (es.length) {
      var slack = Math.min.apply(null, es.map(function (e) { return e.slack; }));
      s += es.some(function (e) { return e.critical; }) ? ' · <span class="crit">critical</span>' : ' · slack <span class="mono">' + esc(D.durTag(slack, g)) + '</span>';
    }
    if (withBtn) s += ' <button type="button" class="hv-btn" data-unlink="' + L.from + '>' + L.to + '">Remove link</button>';
    return s;
  }

  /* ── The arrow diagram's events, by name ──
     An event is a moment: the tasks that end there are finished, those that
     leave it may start. It is named for what it means, "Wiring and Plumbing
     finished", rather than for its number. Where only dummies reach it, the
     tasks before them count (they are what it waits for). */
  function evNode(num) { return lastA ? lastA.A.nodes.filter(function (n) { return n.num === num; })[0] || null : null; }
  function evActs(key, dir, seen) {
    if (!lastA) return [];
    seen = seen || {};
    if (seen[key]) return [];
    seen[key] = 1;
    var A = lastA.A, out = [];
    function addAll(list) { list.forEach(function (k) { if (out.indexOf(k) < 0) out.push(k); }); }
    var arr = A.arrows.filter(function (a) { return dir === 'in' ? a.to === key : a.from === key; });
    arr.forEach(function (a) { if (a.kind === 'act' && out.indexOf(a.row) < 0) out.push(a.row); });
    if (!out.length) arr.forEach(function (a) { if (a.kind === 'dummy') addAll(evActs(dir === 'in' ? a.from : a.to, dir, seen)); });
    return out;
  }
  function nameList(ks) {
    var names = ks.map(function (k) { return S.rows[k].name || S.rows[k].code; });
    if (names.length <= 2) return names.join(' and ');
    if (names.length === 3) return names[0] + ', ' + names[1] + ' and ' + names[2];
    return names[0] + ', ' + names[1] + ' and ' + (names.length - 2) + ' more';
  }
  function eventName(N) {
    if (N.key === 'START') return 'Project start';
    if (N.key === 'END') return 'Project finish';
    var done = evActs(N.key, 'in');
    if (done.length) return nameList(done) + ' finished';
    var next = evActs(N.key, 'out');
    return next.length ? 'Ready to start ' + nameList(next) : 'Event ' + N.num;
  }
  function eventBox(num) {
    var N = evNode(num), g = gran();
    if (!N) return '';
    function when(t) { return '<span class="mono">' + esc(D.dayTag(t, g)) + '</span> (start of ' + esc(PS.fmt(S.start + t)) + ')'; }
    return '<strong>' + esc(eventName(N)) + '</strong> <span class="hv-ev">event ' + num + '</span> · earliest ' + when(N.eet) + ' · latest ' + when(N.let) +
      (N.critical ? ' · <span class="crit">critical</span>' : ' · slack <span class="mono">' + esc(D.durTag(N.let - N.eet, g)) + '</span>');
  }
  // The pinned link or event, or the hint, in the open chart's box, and its mark on the chart.
  function renderPin() {
    var v = view();
    if (pin && (pin.view !== v || (pin.link && !linkOf(pin.link)) || (pin.ev != null && !evNode(pin.ev)))) pin = null;
    if (!chartSvg(v) && !$(v + 'Hover')) return;
    var box = $(v + 'Hover');
    if (!box) return;
    box.classList.toggle('is-pinned', !!pin);
    if (pin) {
      var close = SharedIcon.button('close', 'Let go of this one', 'hv-close', 'data-act="unpin"');
      box.innerHTML = close + (pin.ev != null ? eventBox(pin.ev) : linkBox(linkOf(pin.link), true));
    } else box.innerHTML = defaultHover(v);
    paintOv(v);
  }
  // A second click on what is pinned lets go of it.
  function setPin(p) {
    if (p && pin && p.view === pin.view && ((p.ev != null && p.ev === pin.ev) || (p.link && pin.link && p.link.from === pin.link.from && p.link.to === pin.link.to))) p = null;
    pin = p;
    renderPin();
  }
  function describeBody(k) {
    var x = S.rows[k], g = gran();
    var st = x.isParent ? x.es : PS.startShown(x), fn = x.isParent ? x.ef - 1 : PS.finishShown(x), s;
    if (x.D === 0 && !x.isParent) s = 'milestone on <span class="mono">' + esc(PS.fmt(st)) + '</span>';
    else s = '<span class="mono">' + esc(PS.fmt(st)) + '</span> to <span class="mono">' + esc(PS.fmt(fn)) + '</span> · ' + esc(spanText(x.D, g));
    s += ' · total float <span class="mono">' + esc(D.durTag(x.tf, g)) + '</span>';
    if (!x.isParent && x.ff != null) s += ', free float <span class="mono">' + esc(D.durTag(x.ff, g)) + '</span>';
    if (x.critical) s += ' · <span class="crit">critical</span>';
    // Progress, once any task has some: its % complete (a phase's from its tasks), and its weight in the project.
    if (S.anyPct) s += ' · <span class="mono">' + esc(pctText(x.pct)) + '%</span> complete' + (S.acts.length > 1 ? ', weight <span class="mono">' + esc(pctText(x.weight * 100)) + '%</span>' : '');
    if (x.deadline != null) s += ' · deadline <span class="mono">' + esc(PS.fmt(x.deadline)) + '</span>' + (x.late ? ' <span class="bad">(' + x.late + ' d late)</span>' : ' (met)');
    if (x.over && x.over.length) s += ' · <span class="bad">' + esc(x.over.map(function (o) { return o.name + ' ' + o.why.join(', '); }).join('; ')) + '</span>';
    return s;
  }
  function describe(k) {
    var x = S.rows[k];
    return '<strong>' + esc(x.code + ' ' + (x.name || '(no name)')) + '</strong> · ' + describeBody(k);
  }
  /* The hint under a chart when nothing is under the pointer: one sentence,
     and the gestures as a list in its tip. What the key and What this
     assumes already say (an event's numbers, the D0 date) is not repeated. */
  function hintTip(items) {
    return ' <span class="tip-icon" data-tip="' + esc('<ul>' + items.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>') + '">?</span>';
  }
  function defaultHover(v) {
    if (!S.acts.length) return '';
    var pan = 'Drag the background to pan, scroll to zoom.';
    if (v === 'gantt') return 'Click a bar to edit its task, or drag it.' + hintTip([
      'Drag a bar to move it.',
      'Drag its right end to make it longer or shorter. It snaps to the ' + timeWord() + (gran() === 'day' ? '.' : ' (hold Shift for single days).'),
      'Drag from the dot at a bar’s end onto another bar to link them.',
      pan]);
    if (v === 'arrow') return 'Click an arrow to edit its task, or drag an event.' + hintTip([
      'Drag an event (circle) to move it. Its arrows follow.',
      'Drag from the dot by an event onto another event, or onto a task’s arrow, to link them.',
      'Compact arranges the whole diagram to a shape.',
      pan]);
    return 'Click a box to edit its task, or drag it.' + hintTip([
      'A box shows earliest start, duration and earliest finish on top, and latest start, total float and latest finish below.',
      'Drag a box to move it. Its links follow.',
      'Drag from the dot on a box’s right side onto another box to link them (finish to start). The left dot links from its start.',
      'Compact arranges the whole diagram to a shape.',
      pan]);
  }

  function netFitZoom(v, R) {
    var w = $(v + 'Scroll').clientWidth || 900;
    var z = (w - 4) / R.scene.w;
    return Math.max(v === 'node' ? 0.6 : 0.75, Math.min(1, z));
  }
  function drawArrow() {
    var host = $('arrowStage');
    if (!S.acts.length) { host.innerHTML = '<div class="stage-empty">Add tasks in the Table view to draw the arrow diagram.</div>'; host.setAttribute('data-share-sig', ''); lastA = null; syncCompact(); syncOv('arrow'); renderPin(); return; }
    var C = D.palette();
    if (!AOA) AOA = PS.aoa(S);
    var R = D.arrow(AOA, S, P, { gran: gran(), page: true, codes: $('aCodes').checked, actual: $('aActual').checked, layout: layoutFor('arrow', AOA) }, C);
    var z = nZoom.arrow == null ? netFitZoom('arrow', R) : Math.max(netZoomMin('arrow', R), nZoom.arrow);
    host.innerHTML = D.toSvg(R.scene, { page: true, id: 'arrowSvg', width: R.scene.w * z, height: R.scene.h * z, role: 'Arrow diagram of ' + (P.name || 'the project') });
    host.setAttribute('data-share-sig', sig('a') + ':' + AOA.nodes.length + ':' + AOA.arrows.length + laySig('arrow'));
    legend('arrowLegend', arrowKey(C));
    lastA = { A: AOA, R: R };
    syncCompact();
    syncOv('arrow');
    renderPin();
    syncZoomBtns('arrow');
  }
  function drawNode() {
    var host = $('nodeStage');
    if (!S.acts.length) { host.innerHTML = '<div class="stage-empty">Add tasks in the Table view to draw the node diagram.</div>'; host.setAttribute('data-share-sig', ''); lastN = null; syncCompact(); syncOv('node'); renderPin(); return; }
    var C = D.palette();
    if (!AON) AON = PS.aon(S);
    var R = D.node(AON, S, P, { gran: gran(), page: true, actual: $('nActual').checked, layout: layoutFor('node', AON) }, C);
    var z = nZoom.node == null ? netFitZoom('node', R) : Math.max(netZoomMin('node', R), nZoom.node);
    host.innerHTML = D.toSvg(R.scene, { page: true, id: 'nodeSvg', width: R.scene.w * z, height: R.scene.h * z, role: 'Node diagram of ' + (P.name || 'the project') });
    host.setAttribute('data-share-sig', sig('n') + ':' + AON.nodes.length + ':' + AON.arrows.length + laySig('node'));
    legend('nodeLegend', nodeKey(C));
    lastN = { A: AON, R: R };
    syncCompact();
    syncOv('node');
    renderPin();
    syncZoomBtns('node');
  }

  /* ══ Nodes placed by hand, and Compact ══════════════════════════════════
     A node of the arrow or the node diagram is dragged to where the reader
     wants it, and its arrows follow. The first move writes down where every
     node stands (P.lay, see arrange.js), so the rest stay put, and a node let
     go on top of another lands on the nearest free spot. Compact rearranges
     the whole diagram to a shape (1:1, 4:3, 16:9, 21:9); its menu also goes
     back to the automatic layout. Each is one step that Undo takes back. */
  function layOf(v) { return P.lay && P.lay[v] || null; }
  function layoutFor(v, A) {
    var lay = layOf(v);
    return lay && A && A.nodes.length ? Arr.build(A, S, v, lay, Arr.geo(v, A, gran())) : null;
  }
  function laySig(v) {
    var lay = layOf(v);
    if (!lay) return '';
    var t = JSON.stringify(lay), h = 0;
    for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
    return ':L' + (h >>> 0).toString(36);
  }
  function fitOf() { return P.lay && FITS[P.lay.fit] ? P.lay.fit : '16:9'; }
  function netA(v) { return v === 'arrow' ? (AOA || (AOA = PS.aoa(S))) : (AON || (AON = PS.aon(S))); }
  var KEY_H = D.NB.h + 30;       // the node diagram's key, above its boxes
  // The layout as it is drawn now, written into the project: from here on the diagram is drawn from it.
  function holdLayout(v) {
    var net = netOf(v);
    if (!net) return null;
    var L = net.R.layout, ox = v === 'node' && !L.manual ? (net.R.scene.w - L.W) / 2 : 0;
    P.lay = P.lay || {};
    P.lay[v] = Arr.record(L, Arr.keys(v, net.A, S), ox);
    return P.lay[v];
  }
  // A node's centre on the drawing (its key in the network), and the node under a hit.
  function nodeCentre(v, key) {
    var net = netOf(v), c = net && net.R.layout.V[key];
    if (!c) return null;
    if (v === 'node') { var b = net.R.boxes[c.real.row]; return b ? { x: b.cx, y: b.cy } : null; }
    return { x: c.x, y: c.y };
  }
  function trackMove(v) {
    var p = toChart(v, drag.lx, drag.ly), net = netOf(v);
    if (!p || !net) return;
    if (!drag.started) {
      drag.started = true;
      pushHist();
      // The zoom stays as it is while the drawing grows or shrinks under the drag.
      var svg = chartSvg(v);
      if (svg) nZoom[v] = +svg.getAttribute('width') / net.R.scene.w;
      var lay = holdLayout(v);
      drag.K = Arr.keys(v, net.A, S);
      drag.sk = drag.K.node[drag.key];
      drag.geo = Arr.geo(v, net.A, gran());
      // The arrows into and out of it lose their bends: they follow it straight.
      net.A.arrows.forEach(function (a, ai) { if (a.from === drag.key || a.to === drag.key) delete lay.w[drag.K.arrow[ai]]; });
    }
    var g = drag.geo, L2 = layOf(v);
    var x = Math.max(Arr.M + g.padX, drag.c0.x + p.x - drag.p0.x);
    var y = Math.max(Arr.M + g.padY, drag.c0.y - (v === 'node' ? KEY_H : 0) + p.y - drag.p0.y);
    L2.n[drag.sk] = [Math.round(x), Math.round(y)];
    drag.clash = Object.keys(L2.n).some(function (k) { return k !== drag.sk && Arr.clash(g, x, y, L2.n[k][0], L2.n[k][1]); });
    redrawSoon(v);
  }
  var redrawRaf = null;
  function redrawSoon(v) {
    if (redrawRaf) return;
    redrawRaf = requestAnimationFrame(function () {
      redrawRaf = null;
      if (v === 'arrow') drawArrow(); else drawNode();
      paintOv(v);
      followPop();
    });
  }
  // Let go: on a free spot, the drawing back against its top left margin, the view where it was.
  function dropMove(v, d) {
    var lay = layOf(v);
    if (redrawRaf) { cancelAnimationFrame(redrawRaf); redrawRaf = null; }
    if (!lay || !lay.n[d.sk]) return;
    var g = d.geo, at = lay.n[d.sk];
    var others = Object.keys(lay.n).filter(function (k) { return k !== d.sk; }).map(function (k) { return { key: k, x: lay.n[k][0], y: lay.n[k][1] }; });
    var free = Arr.freeSpot(g, others, at[0], at[1]);
    lay.n[d.sk] = [Math.round(free[0]), Math.round(free[1])];
    var sh = Arr.tidy(lay, g), sc = $(v + 'Scroll');
    if (v === 'arrow') drawArrow(); else drawNode();
    var z = nZoom[v] || 1;
    if (sh.dx || sh.dy) { sc.scrollLeft += sh.dx * z; sc.scrollTop += sh.dy * z; }
    syncOv(v);
    paintOv(v);
    followPop();
    if (persist) persist.schedule();
    if (d.first) note('Moved. Compact ▾ puts the whole diagram in order, or back to the automatic layout. Undo (Ctrl+Z) takes a move back.', 'info');
  }
  function compactNet(v, fit) {
    if (!S.acts.length || !FITS[fit]) return;
    var A = netA(v), L = Arr.compact(A, S, v, FITS[fit], Arr.geo(v, A, gran()));
    if (!L) return;
    pushHist();
    P.lay = P.lay || {};
    P.lay.fit = fit;
    P.lay[v] = Arr.record(L, Arr.keys(v, A, S));
    nZoom[v] = null;
    if (v === 'arrow') drawArrow(); else drawNode();
    var sc = $(v + 'Scroll');
    sc.scrollLeft = 0; sc.scrollTop = 0;
    syncOv(v); paintOv(v); followPop();
    if (persist) persist.schedule();
    note('Arranged to fit ' + fit + ', in ' + L.bands + (L.bands === 1 ? ' band' : ' bands') + '. Drag a node to move it; Undo (Ctrl+Z) takes this back.', 'info');
  }
  function autoNet(v) {
    if (!layOf(v)) return;
    pushHist();
    delete P.lay[v];
    if (!P.lay.arrow && !P.lay.node && !P.lay.fit) delete P.lay;
    nZoom[v] = null;
    if (v === 'arrow') drawArrow(); else drawNode();
    syncOv(v); paintOv(v); followPop();
    if (persist) persist.schedule();
    note('Back to the automatic layout. Undo (Ctrl+Z) puts your layout back.', 'info');
  }
  function syncCompact() {
    ['arrow', 'node'].forEach(function (v) {
      var b = $(v + 'CompactBtn'), f = fitOf();
      if (!b) return;
      b.querySelector('[data-o="ratio"]').textContent = f;
      b.title = 'Rearrange the diagram to fit a ' + f + ' shape, nothing on top of anything';
      b.disabled = !S || !S.acts.length;
    });
  }
  // The shapes to choose from, and the way back to the automatic layout.
  var cmenu = null;
  function compactMenu(v) {
    var chev = $(v + 'CompactChev');
    if (cmenu && cmenu.v === v) { closeCompactMenu(true); return; }
    closeCompactMenu();
    var el = document.createElement('div');
    el.className = 'combo-list ps-cmenu';
    el.id = 'psCompactMenu';
    el.setAttribute('role', 'menu');
    el.setAttribute('aria-label', 'Compact to a shape');
    el.setAttribute('data-no-abbr', '');
    var f = fitOf(), WORD = { '1:1': 'Square', '4:3': 'A screen or a slide', '16:9': 'Widescreen', '21:9': 'Ultrawide' };
    var h = '<div class="combo-group">Compact to</div>';
    Object.keys(FITS).forEach(function (k) {
      h += '<button type="button" class="combo-opt' + (k === f ? ' selected' : '') + '" role="menuitemradio" aria-checked="' + (k === f) + '" data-fit="' + k + '"><span class="combo-text"><span class="combo-main">' + k + '</span><span class="combo-sub">' + WORD[k] + '</span></span></button>';
    });
    h += '<button type="button" class="combo-opt ps-cauto" role="menuitem" data-fit="auto"' + (layOf(v) ? '' : ' disabled') + '><span class="combo-text"><span class="combo-main">Automatic layout</span><span class="combo-sub">' +
      (layOf(v) ? 'every node back in the columns the diagram draws itself' : 'already drawn by itself') + '</span></span></button>';
    el.innerHTML = h;
    document.body.appendChild(el);
    el.classList.add('is-open');
    chev.setAttribute('aria-expanded', 'true');
    cmenu = { v: v, el: el, chev: chev };
    SharedDropdown.place(chev, el, { minWidth: 250, align: 'end', maxHeight: 360, onAway: function () { closeCompactMenu(); } });
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-fit]');
      if (!b || b.disabled) return;
      var fit = b.getAttribute('data-fit');
      closeCompactMenu(true);
      if (fit === 'auto') autoNet(v); else compactNet(v, fit);
    });
    el.addEventListener('keydown', function (e) {
      var items = Array.prototype.filter.call(el.querySelectorAll('[data-fit]'), function (b) { return !b.disabled; }), i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); }
      else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); items[e.key === 'Home' ? 0 : items.length - 1].focus(); }
      else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeCompactMenu(true); }
    });
    var on = el.querySelector('.selected') || el.querySelector('[data-fit]');
    if (on) on.focus({ preventScroll: true });
  }
  function closeCompactMenu(refocus) {
    if (!cmenu) return;
    var m = cmenu;
    cmenu = null;
    m.el.remove();
    m.chev.setAttribute('aria-expanded', 'false');
    if (refocus) m.chev.focus({ preventScroll: true });
  }

  /* ══ The charts as a canvas ═════════════════════════════════════════════
     Drag the background to pan (the stage scrolls under the pointer), and the
     wheel zooms about the pointer: the Gantt chart's time scale, the arrow
     and node diagrams as a whole. A task clicked on any chart opens its
     fields in the editor over the chart, the same fields as its table row.

     Each chart is worked the way it is drawn:
     - Gantt: a bar dragged moves the task (it gets that Start), its right end
       dragged makes it longer or shorter, both snapping to the scale's lines
       (a day, a Monday, the 1st of a month; Shift for single days). A link is
       drawn from the dot at either end of a bar onto another bar: from the
       left dot it ties the task's start, from the right its finish, and a drop
       near the other's right end ties its finish.
     - Arrow: a task is an arrow and its ends are events, so links are drawn
       between events: from an event onto another, every task that leaves the
       second waits for every task that ends at the first (finish to start),
       which is what a dummy arrow says. Dropped on a task's arrow, only that
       task waits.
     - Node: a task is a box; dragging from one box onto another links them,
       finish to start, or from or to a start when grabbed or dropped near a
       box's left side.
     Every link goes into the project, as typing a Predecessor does, so the
     table and all the charts draw it.

     What a drag shows, what is clicked and the handles under the pointer are
     drawn on a layer of their own over the chart (#ganttOv, #arrowOv,
     #nodeOv), never into it, so an export or an embed never carries them. */
  var SVG_ID = { gantt: 'ganttSvg', arrow: 'arrowSvg', node: 'nodeSvg' };
  function chartSvg(v) { return SVG_ID[v] ? $(SVG_ID[v]) : null; }
  function ovOf(v) { return SVG_ID[v] ? $(v + 'Ov') : null; }
  function netOf(v) { return v === 'arrow' ? lastA : v === 'node' ? lastN : null; }
  function svgEl(tag, a) { var e = document.createElementNS(NSVG, tag); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); return e; }
  // The layer over the chart: the same size, place and units as the chart.
  function syncOv(v) {
    var ov = ovOf(v), svg = chartSvg(v), sc = $(v + 'Scroll');
    if (!ov) return;
    if (!svg) { ov.setAttribute('width', 0); ov.setAttribute('height', 0); ov.textContent = ''; return; }
    var r = svg.getBoundingClientRect(), s = sc.getBoundingClientRect();
    ov.style.left = (r.left - s.left - sc.clientLeft + sc.scrollLeft) + 'px';
    ov.style.top = (r.top - s.top - sc.clientTop + sc.scrollTop) + 'px';
    ov.setAttribute('width', svg.getAttribute('width'));
    ov.setAttribute('height', svg.getAttribute('height'));
    ov.setAttribute('viewBox', svg.getAttribute('viewBox'));
  }
  // A point on the screen in the chart's own units (z: screen pixels to a unit).
  function toChart(v, cx, cy) {
    var svg = chartSvg(v);
    if (!svg) return null;
    var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    if (!r.width || !r.height) return null;
    return { x: (cx - r.left) * vb.width / r.width, y: (cy - r.top) * vb.height / r.height, z: r.width / vb.width };
  }
  function endAt(x, x0, x1) { var w = x1 - x0; if (w <= 0) return 'M'; var f = (x - x0) / w; return f < 0.3 ? 'S' : f > 0.7 ? 'F' : 'M'; }

  /* ── Gantt: bars, their ends and the days under them ── */
  var DOT = 8;     // how far a link dot stands off the end of a bar
  function gBar(k) {
    var G = lastG, x = S.rows[k];
    if (!G || !x || x.es == null) return null;
    var i = G.vis.indexOf(k);
    if (i < 0) return null;
    var cy = G.headH + i * G.rowH + G.rowH / 2, ms = !x.isParent && x.D === 0;
    if (ms) { var m = G.X(x.es); return { x0: m - 7, x1: m + 7, cy: cy, ms: true }; }
    var x0 = G.X(x.es);
    return { x0: x0, x1: Math.max(G.X(x.ef), x0 + 2), cy: cy, par: x.isParent };
  }
  function dayAt(x) { var G = lastG; return G.t0 + (x - G.labelW) / G.ppd; }
  // What a press on a bar does there: link from a dot, stretch at the right end, move from the rest.
  function gZone(b, p) {
    if (p.x < b.x0 - 2) return 'linkS';
    if (p.x > b.x1 + 2) return 'linkF';
    if (b.par) return 'pick';
    if (!b.ms) { var rz = Math.min(7, (b.x1 - b.x0) * 0.35); if (p.x >= b.x1 - rz) return 'resize'; }
    return 'move';
  }
  // What is under the pointer on the Gantt chart: a bar (on), the row, or the names and timescale (frame).
  function gHit(cx, cy) {
    var G = lastG, sc = $('ganttScroll'), p = toChart('gantt', cx, cy);
    if (!G || !p) return null;
    var s = sc.getBoundingClientRect();
    var vx = cx - s.left - sc.clientLeft, vy = cy - s.top - sc.clientTop;
    if (vx < G.labelW || vy < G.headH || vx > sc.clientWidth || vy > sc.clientHeight) return { p: p, frame: true };
    var k = G.vis[Math.floor((p.y - G.headH) / G.rowH)];
    var b = k == null ? null : gBar(k);
    if (!b) return { p: p };
    var on = p.x >= b.x0 - DOT - 6 && p.x <= b.x1 + DOT + 6 && Math.abs(p.y - b.cy) <= 10;
    return { p: p, k: k, on: on, zone: on ? gZone(b, p) : null, end: endAt(p.x, b.x0, b.x1) };
  }
  // The earliest day the links let a task start: a Start typed before it is overruled by them.
  function minStart(k) {
    var x = S.rows[k], m = -Infinity;
    x.preds.forEach(function (e) {
      var y = S.rows[e.a];
      var t = e.type === 'FS' ? y.ef + e.lag : e.type === 'SS' ? y.es + e.lag : e.type === 'FF' ? y.ef + e.lag - x.D : y.es + e.lag - x.D;
      if (t > m) m = t;
    });
    return m;
  }
  // A bar being moved or stretched follows the pointer, a line of the scale at a time.
  function trackShift() {
    var h = gHit(drag.lx, drag.ly), G = lastG;
    if (!h || !G) return;
    drag.p = h.p;
    var g = drag.shift ? 'day' : gran(), dd = (h.p.x - drag.px) / G.ppd;
    if (drag.kind === 'move') {
      var t = D.snap(drag.es0 + dd, g);
      if (g === 'day' && drag.ms) t = Math.round(drag.es0 + dd);
      drag.held = t < drag.min;
      drag.t = drag.held ? drag.min : t;
    } else {
      var ef = D.snap(drag.ef0 + dd, g), lo = g === 'day' ? drag.es0 + 1 : D.gridAfter(drag.es0, g);
      if (lo - drag.es0 < 1) lo = drag.es0 + 1;
      drag.t = Math.max(lo, ef);
    }
    paintOv('gantt');
  }
  // A task moved to start on day t (the start of that day).
  function applyMove(k, t, held) {
    var r = P.rows[k], x = S.rows[k], by = t - x.es;
    if (!by) { if (held) note(x.code + ' cannot start earlier: ' + (held === 'start' ? 'the project starts on ' + PS.fmt(S.p0) + ' (change Project start to go earlier)' : 'its predecessors hold it to ' + PS.fmt(minStart(k))) + '.', 'info'); return; }
    pushHist();
    var was = P.links.filter(function (L) { return L.to === r.id; }).map(function (L) { return { L: L, lag: L.lag }; });
    // Planned back from its Finish: the Finish moves to where the task now ends (from the bar, not the
    // Finish typed, which a predecessor may already have held later).
    if (x.finAt) r.finish = PS.iso(x.ms ? t - 1 : t + x.D - 1);
    else if (x.dur == null && !x.ms) { r.start = PS.iso(t); r.finish = PS.iso(t + x.D - 1); }   // from Start to Finish: both move
    else { r.start = PS.iso(t); if (r.finish) r.finish = PS.iso(t + x.D - (x.D ? 1 : 0)); }    // a Finish beside them moves with it
    // The Deadline stays where it is: it is the target the move is measured against.
    refresh(false);
    var y = S.rows[k], when = y.D === 0 ? 'is now on ' + PS.fmt(PS.startShown(y)) : 'now starts on ' + PS.fmt(y.es);
    // A linked task moved: its links' lags moved it (settleLinked), and say so.
    var how = P.links.filter(function (L) { return L.to === r.id && !was.some(function (w) { return w.L === L && w.lag === L.lag; }); }).map(function (L) { return ' (' + linkSay(L) + ')'; }).join('');
    note(y.code + (y.name ? ' ' + y.name : '') + ' ' + when + how + (held ? (held === 'start' ? ', the project start' : ', as early as its predecessors allow') : '') +
      (y.deadline != null && y.late ? ', ' + y.late + ' d past its deadline' : '') + '. Undo (Ctrl+Z) takes it back.', 'info');
  }
  // A task stretched to finish at the boundary ef (the start of the day after its last).
  function applyResize(k, ef) {
    var r = P.rows[k], x = S.rows[k], d = ef - x.es;
    if (d === x.D || d < 1) return;
    pushHist();
    if (x.dur != null) { r.dur = d; if (r.finish) r.finish = PS.iso(x.es + d - 1); }
    // From a Start to a Finish, the Start held later by a predecessor: the Finish alone would give it the
    // days from the Start typed, so it takes a Duration instead and keeps its Start as the earliest.
    else if (x.start != null && x.start !== x.es) { r.dur = d; r.finish = ''; }
    else r.finish = PS.iso(x.es + d - 1);
    if (r.ms) r.ms = false;
    refresh(false);
    var y = S.rows[k];
    note(y.code + (y.name ? ' ' + y.name : '') + ' now takes ' + spanText(y.D, gran()) + ', to ' + PS.fmt(y.ef - 1) + '. Undo (Ctrl+Z) takes it back.', 'info');
  }

  /* ── Arrow: events and activity arrows ── */
  function aGeo(k) {
    if (!lastA) return null;
    var a = lastA.A.arrows.filter(function (x) { return x.kind === 'act' && x.row === k; })[0];
    if (!a) return null;
    var V = lastA.R.layout.V, f = V[a.from], t = V[a.to], svg = chartSvg('arrow');
    var path = svg && svg.querySelector('path.a-act[data-k="' + k + '"]');
    return f && t ? { ax: f.x, ay: f.y, bx: t.x, by: t.y, d: path ? path.getAttribute('d') : null } : null;
  }
  function evCenter(num) { var N = evNode(num); return N && lastA ? lastA.R.layout.V[N.key] : null; }
  // The event nearest a point, when the point is on or just around it.
  function evAt(p) {
    if (!lastA || !p) return null;
    var best = null, bd = lastA.R.NR + 6 / Math.max(p.z, 0.25);
    lastA.A.nodes.forEach(function (N) {
      var v = lastA.R.layout.V[N.key], d = v ? Math.hypot(v.x - p.x, v.y - p.y) : Infinity;
      if (d < bd) { bd = d; best = N.num; }
    });
    return best;
  }
  // The dot a link is drawn from: up and to the right of each event's ring, where no arrow leaves it level.
  function evHandle(v) { var r = (lastA ? lastA.R.NR : 22) + 9; return { x: v.x + r * 0.7071, y: v.y - r * 0.7071 }; }
  function evHandleAt(p) {
    if (!lastA) return null;
    var best = null, bd = 8 / Math.max(p.z, 0.25);
    lastA.A.nodes.forEach(function (N) {
      var v = lastA.R.layout.V[N.key];
      if (!v) return;
      var h = evHandle(v), d = Math.hypot(h.x - p.x, h.y - p.y);
      if (d < bd) { bd = d; best = N.num; }
    });
    return best;
  }
  function aHit(cx, cy, target) {
    var p = toChart('arrow', cx, cy);
    if (!p) return null;
    var hv = evHandleAt(p);
    if (hv != null) return { p: p, ev: hv, on: true, handle: true, zone: 'link' };
    var ev = evAt(p);
    if (ev != null) return { p: p, ev: ev, on: true, zone: 'move' };
    var el = target || document.elementFromPoint(cx, cy), t = el && el.closest ? el.closest('[data-k]') : null;
    var key = t && $('arrowStage').contains(t) ? t.getAttribute('data-k') : null;
    if (key && /^\d+$/.test(key)) return { p: p, k: +key, on: true };
    if (key && /^l\d+$/.test(key)) return { p: p, lk: key };
    return { p: p };
  }
  /* The links an event dragged onto an event (or onto a task's arrow) makes:
     each task that leaves the target (or that task) waits for each that ends
     at the source, finish to start. */
  function evPlan(fromNum, h) {
    var A = evNode(fromNum);
    if (!A || !h || (h.ev == null && h.k == null)) return null;
    if (h.ev === fromNum) return null;
    var before = evActs(A.key, 'in');
    if (!before.length) return { bad: A.key === 'START' ? 'everything already waits for the project start' : 'no task ends at event ' + fromNum };
    var after;
    if (h.k != null) after = S.rows[h.k] && !S.rows[h.k].isParent ? [h.k] : [];
    else { var B = evNode(h.ev); after = B ? evActs(B.key, 'out') : []; if (B && B.key === 'END') return { bad: 'everything already finishes before the project does' }; }
    if (!after.length) return { bad: 'no task leaves that event' };
    var cand = P.links.slice(), add = [];
    for (var i = 0; i < before.length; i++) for (var j = 0; j < after.length; j++) {
      var a = before[i], b = after[j];
      if (a === b) return { bad: S.rows[a].code + ' would wait for itself' };
      var from = P.rows[a].id, to = P.rows[b].id;
      if (waitsFor(b, a) || cand.some(function (L) { return L.from === from && L.to === to; })) continue;
      cand.push({ from: from, to: to, type: 'FS', lag: 0 });
      add.push([a, b]);
    }
    if (!add.length) return { same: true, before: before, after: after };
    var loop = PS.loopWith({ rows: P.rows, links: cand }, null);
    if (loop) return { bad: 'that would make a loop (' + loop.join(' → ') + ')' };
    return { cand: cand, add: add, before: before, after: after, to: h };
  }
  /* Task b already waits for task a to finish: the links from a's finish
     reach b's start (a finish-to-start link does, and so does a start-to-start
     link from a task whose start already waits; a start that waits holds the
     finish after it too). Leads (a negative lag) are left out. */
  function waitsFor(b, a) {
    var seen = {}, stack = [[a, 'F']];
    while (stack.length) {
      var t = stack.pop(), u = t[0], st = t[1];
      if (seen[u + st]) continue;
      seen[u + st] = 1;
      if (u === b && st === 'S') return true;
      if (st === 'S') stack.push([u, 'F']);
      S.rows[u].succs.forEach(function (e) {
        if (e.lag < 0) return;
        if (st === 'F' && e.type === 'FS') stack.push([e.b, 'S']);
        else if (st === 'F' && e.type === 'FF') stack.push([e.b, 'F']);
        else if (st === 'S' && e.type === 'SS') stack.push([e.b, 'S']);
        else if (st === 'S' && e.type === 'SF') stack.push([e.b, 'F']);
      });
    }
    return false;
  }
  function trackEv() {
    var h = aHit(drag.lx, drag.ly);
    drag.p = h ? h.p : drag.p;
    drag.over = h && (h.ev != null || h.k != null) && h.ev !== drag.from ? h : null;
    drag.plan = drag.over ? evPlan(drag.from, drag.over) : null;
    paintOv('arrow');
  }
  function linkEvents(plan) {
    pushHist();
    P.links = plan.cand;
    refresh(false);
    note('Linked: ' + nameList(plan.after) + (plan.after.length > 1 ? ' now wait' : ' now waits') + ' for ' + nameList(plan.before) + ', finish to start (' +
      plan.add.length + ' link' + (plan.add.length === 1 ? '' : 's') + '). Undo (Ctrl+Z) takes ' + (plan.add.length === 1 ? 'it' : 'them') + ' back.', 'info');
  }

  /* ── Node: boxes ── */
  function nBox(k) { return lastN && lastN.R.boxes[k] || null; }
  function nHit(cx, cy, target) {
    var p = toChart('node', cx, cy);
    if (!p || !lastN) return p ? { p: p } : null;
    var m = 4 / Math.max(p.z, 0.25), found = null, hr = 9 / Math.max(p.z, 0.25), hd = hr, hk = null, he = null;
    // The dots on a box's sides draw a link: from its start (left) or its finish (right).
    Object.keys(lastN.R.boxes).forEach(function (k) {
      var b = lastN.R.boxes[k], dS = Math.hypot(p.x - b.x0, p.y - b.cy), dF = Math.hypot(p.x - b.x1, p.y - b.cy);
      if (dS < hd) { hd = dS; hk = +k; he = 'S'; }
      if (dF < hd) { hd = dF; hk = +k; he = 'F'; }
    });
    if (hk != null) return { p: p, k: hk, on: true, end: he, handle: true, zone: 'link' + he };
    Object.keys(lastN.R.boxes).forEach(function (k) {
      var b = lastN.R.boxes[k];
      if (p.x >= b.x0 - m && p.x <= b.x1 + m && p.y >= b.y0 - m && p.y <= b.y1 + m) found = +k;
    });
    if (found != null) { var b = lastN.R.boxes[found]; return { p: p, k: found, on: true, end: endAt(p.x, b.x0, b.x1), zone: 'move' }; }
    var el = target || document.elementFromPoint(cx, cy), t = el && el.closest ? el.closest('[data-k]') : null;
    var key = t && $('nodeStage').contains(t) ? t.getAttribute('data-k') : null;
    return key && /^l\d+$/.test(key) ? { p: p, lk: key } : { p: p };
  }
  function hitAt(v, cx, cy, target) { return v === 'gantt' ? gHit(cx, cy) : v === 'arrow' ? aHit(cx, cy, target) : nHit(cx, cy, target); }

  // Where a link leaves or reaches a task: its start or its finish.
  function anchor(v, k, end) {
    if (v === 'gantt') { var b = gBar(k); return b ? { x: end === 'S' ? b.x0 - DOT : b.x1 + DOT, y: b.cy } : null; }
    if (v === 'node') { var n = nBox(k); return n ? { x: end === 'S' ? n.x0 : n.x1, y: n.cy } : null; }
    var g = aGeo(k);
    return g ? (end === 'S' ? { x: g.ax, y: g.ay } : { x: g.bx, y: g.by }) : null;
  }
  // The link a drag would make from row a to row b, or why it cannot be made.
  function linkPlan(fromK, toK, a, b) {
    if (toK == null || toK === fromK || !S.rows[fromK] || !S.rows[toK]) return null;
    var x = S.rows[fromK], y = S.rows[toK];
    if (within(fromK, toK) || within(toK, fromK)) return { bad: x.code + ' and ' + y.code + ' are a phase and a row inside it' };
    if (x.isParent) a = 'F';           // a phase is waited on as a whole, at its finish
    if (y.isParent) b = 'S';           // and holds back its tasks at their start
    return { type: a + b, a: a, b: b };
  }
  function linkByDrag(fromK, toK, a, b) {
    var plan = linkPlan(fromK, toK, a, b);
    if (!plan) return;
    var x = S.rows[fromK], y = S.rows[toK];
    if (plan.bad) { note('Not linked: ' + plan.bad + ', so they cannot be linked.'); return; }
    var from = P.rows[fromK].id, to = P.rows[toK].id, type = plan.type, at = -1;
    P.links.forEach(function (L, i) { if (L.from === from && L.to === to) at = i; });
    if (at >= 0 && P.links[at].type === type) { note(y.code + ' already waits for ' + x.code + ', ' + TYPE_WORDS[type] + '.', 'info'); return; }
    var cand = P.links.slice();
    if (at >= 0) cand[at] = { from: from, to: to, type: type, lag: P.links[at].lag };
    else cand.push({ from: from, to: to, type: type, lag: 0 });
    var loop = PS.loopWith({ rows: P.rows, links: cand }, null);
    if (loop) { note('Not linked: ' + x.code + ' already comes after ' + y.code + ', so this link would make a loop (' + loop.join(' → ') + '). A task cannot end up waiting for itself.'); return; }
    pushHist();
    P.links = cand;
    refresh(false);
    var nl = linkOf({ from: from, to: to });
    note((at >= 0 ? 'Changed: ' : 'Linked: ') + (nl ? linkSay(nl) : y.code + ' waits for ' + x.code) + '. Undo (Ctrl+Z) takes it back.', 'info');
  }
  function removeLink(from, to) {
    var L = linkOf({ from: from, to: to });
    if (!L) return;
    var codes = codeMap();
    pushHist();
    P.links = P.links.filter(function (x) { return x !== L; });
    refresh(false);
    note('Removed the link from ' + codes[from] + ' to ' + codes[to] + '. Undo (Ctrl+Z) puts it back.', 'info');
  }

  // The layer's marks: what is open or pinned, the drag, the handles under the pointer.
  function markTask(v, k, cls, add) {
    if (k == null || k < 0) return;
    if (v === 'gantt') { var b = gBar(k); if (b) add('rect', { 'class': cls, x: b.x0 - 3, y: b.cy - 10, width: b.x1 - b.x0 + 6, height: 20, rx: 4 }); return; }
    if (v === 'node') { var n = nBox(k); if (n) add('rect', { 'class': cls, x: n.x0 - 4, y: n.y0 - 4, width: n.x1 - n.x0 + 8, height: n.y1 - n.y0 + 8, rx: 8 }); return; }
    var g = aGeo(k);
    if (g && g.d) add('path', { 'class': cls, d: g.d });
  }
  function markEvent(num, cls, add) {
    var c = evCenter(num);
    if (c) add('circle', { 'class': cls, cx: c.x, cy: c.y, r: (lastA ? lastA.R.NR : 22) + 5 });
  }
  // A label by the pointer: a long one takes up to three lines rather than an ellipsis.
  function ovLabel(add, p, z, s, bad) {
    var lines = D.wrapLines(s, 260, 12, 600, 3);
    var t = add('text', { 'class': 'ov-lab' + (bad ? ' bad' : ''), x: p.x + 12 / z, y: p.y - 10 / z - (lines.length - 1) * 15 / z, style: 'font-size:' + (12 / z) + 'px;stroke-width:' + (4 / z) + 'px' });
    lines.forEach(function (ln, i) {
      var ts = svgEl('tspan', { x: p.x + 12 / z });
      if (i) ts.setAttribute('dy', 15 / z);
      ts.textContent = ln;
      t.appendChild(ts);
    });
  }
  function paintOv(v) {
    var ov = ovOf(v), svg = chartSvg(v);
    if (!ov) return;
    ov.textContent = '';
    if (view() !== v || !svg) return;
    var z = v === 'gantt' ? 1 : (+svg.getAttribute('width') / svg.viewBox.baseVal.width || 1);
    function add(tag, a, txt) { var e = svgEl(tag, a); if (txt != null) e.textContent = txt; ov.appendChild(e); return e; }
    if (pop && pop.view === v) markTask(v, rowIndex(pop.id), 'ov-sel', add);
    if (pin && pin.view === v) {
      if (pin.ev != null) markEvent(pin.ev, 'ov-ev ov-sel', add);
      else {
        var src = P.links.indexOf(linkOf(pin.link));
        Array.prototype.forEach.call(svg.querySelectorAll('[data-k="l' + src + '"]'), function (el) {
          if (el.tagName.toLowerCase() === 'path') add('path', { 'class': 'ov-sel ov-line', d: el.getAttribute('d') });
        });
      }
    }
    if (drag && drag.view === v && drag.kind === 'nmove' && drag.started) {
      // A node let go here would sit on another: it will move to the nearest free spot.
      if (drag.clash) { if (v === 'node') markTask(v, drag.k, 'ov-bad', add); else markEvent(drag.ev, 'ov-ev ov-bad', add); }
      return;
    }
    if (drag && drag.view === v && drag.kind === 'link') {
      markTask(v, drag.from, 'ov-src', add);
      if (drag.over != null) markTask(v, drag.over, drag.to != null ? 'ov-tgt' : 'ov-bad', add);
      var A = anchor(v, drag.from, drag.a), p = drag.p;
      if (A && p && drag.moved) {
        add('path', { 'class': 'ov-band', d: 'M' + A.x + ' ' + A.y + 'L' + p.x + ' ' + p.y, style: 'stroke-width:' + (2 / z) + 'px' });
        add('circle', { 'class': 'ov-dot', cx: A.x, cy: A.y, r: 4 / z });
        var bad = drag.plan && drag.plan.bad;
        ovLabel(add, p, z, drag.to != null ? drag.plan.type + ' → ' + S.rows[drag.to].code + (S.rows[drag.to].name ? ' ' + S.rows[drag.to].name : '') : bad ? 'Cannot link these' : 'Drop on a task', bad);
      }
      return;
    }
    if (drag && drag.view === v && drag.kind === 'ev') {
      markEvent(drag.from, 'ov-ev ov-src', add);
      var pl = drag.plan, o = drag.over;
      if (o) { if (o.ev != null) markEvent(o.ev, 'ov-ev ' + (pl && pl.cand ? 'ov-tgt' : 'ov-bad'), add); else markTask(v, o.k, pl && pl.cand ? 'ov-tgt' : 'ov-bad', add); }
      var c = evCenter(drag.from);
      if (c && drag.p && drag.moved) {
        add('path', { 'class': 'ov-band', d: 'M' + c.x + ' ' + c.y + 'L' + drag.p.x + ' ' + drag.p.y, style: 'stroke-width:' + (2 / z) + 'px' });
        var s = !o ? 'Drop on an event or a task' : !pl ? '' : pl.bad ? 'Cannot link: ' + pl.bad : pl.same ? 'Already linked' :
          nameList(pl.after) + ' wait' + (pl.after.length > 1 ? '' : 's') + ' for ' + nameList(pl.before);
        if (s) ovLabel(add, drag.p, z, s, pl && pl.bad);
      }
      return;
    }
    if (drag && drag.view === v && (drag.kind === 'move' || drag.kind === 'resize') && drag.moved && drag.t != null) {
      var G = lastG, k = drag.k, b = gBar(k);
      if (!b || !G) return;
      var es = drag.kind === 'move' ? drag.t : drag.es0, ef = drag.kind === 'move' ? drag.t + drag.d : drag.t;
      var gx0 = G.X(es), gx1 = drag.ms ? gx0 : G.X(ef);
      add('line', { 'class': 'ov-guide', x1: drag.kind === 'move' ? gx0 : gx1, y1: G.headH, x2: drag.kind === 'move' ? gx0 : gx1, y2: +svg.getAttribute('height') });
      if (drag.ms) add('polygon', { 'class': 'ov-ghost', points: [gx0, b.cy - 8, gx0 + 8, b.cy, gx0, b.cy + 8, gx0 - 8, b.cy].join(' ') });
      else add('rect', { 'class': 'ov-ghost', x: gx0, y: b.cy - 8, width: Math.max(2, gx1 - gx0), height: 16, rx: 3 });
      var lab = drag.kind === 'move' ? (drag.ms ? 'On ' + PS.fmt(es) : 'Start ' + PS.fmt(es) + ' to ' + PS.fmt(ef - 1)) + (drag.held ? (drag.why === 'start' ? ' (the project starts here)' : ' (its links hold it here)') : '')
        : 'Finish ' + PS.fmt(ef - 1) + ' · ' + spanText(ef - es, gran());
      ovLabel(add, { x: drag.kind === 'move' ? gx0 : gx1, y: b.cy - 6 }, 1, lab, drag.held);
      return;
    }
    if (hov && hov.view === v && !drag) {
      if (v === 'gantt') {
        var hb = gBar(hov.k);
        if (hb) {
          add('circle', { 'class': 'ov-handle' + (hov.zone === 'linkS' ? ' is-on' : ''), cx: hb.x0 - DOT, cy: hb.cy, r: 4 });
          add('circle', { 'class': 'ov-handle' + (hov.zone === 'linkF' ? ' is-on' : ''), cx: hb.x1 + DOT, cy: hb.cy, r: 4 });
          if (!hb.ms && !hb.par) add('rect', { 'class': 'ov-grip' + (hov.zone === 'resize' ? ' is-on' : ''), x: hb.x1 - 2.5, y: hb.cy - 6, width: 3, height: 12, rx: 1.5 });
        }
      } else if (v === 'node') {
        var nb = nBox(hov.k);
        if (nb) {
          add('rect', { 'class': 'ov-hov', x: nb.x0 - 4, y: nb.y0 - 4, width: nb.x1 - nb.x0 + 8, height: nb.y1 - nb.y0 + 8, rx: 8 });
          add('circle', { 'class': 'ov-handle' + (hov.zone === 'linkS' ? ' is-on' : ''), cx: nb.x0, cy: nb.cy, r: (hov.zone === 'linkS' ? 6 : 4.5) / z });
          add('circle', { 'class': 'ov-handle' + (hov.zone === 'linkF' ? ' is-on' : ''), cx: nb.x1, cy: nb.cy, r: (hov.zone === 'linkF' ? 6 : 4.5) / z });
        }
      } else if (hov.ev != null) {
        markEvent(hov.ev, 'ov-ev ov-hov', add);
        var ec = evCenter(hov.ev);
        if (ec) { var eh = evHandle(ec), on = hov.zone === 'link'; add('circle', { 'class': 'ov-handle' + (on ? ' is-on' : ''), cx: eh.x, cy: eh.y, r: (on ? 6 : 4.5) / z }); }
      }
      else markTask(v, hov.k, 'ov-hov', add);
    }
  }

  // A drawn link follows the pointer; near the stage's edge the stage scrolls on.
  function trackLink(v) {
    var h = hitAt(v, drag.lx, drag.ly);
    drag.p = h ? h.p : drag.p;
    drag.to = null; drag.plan = null; drag.over = null;
    if (h && h.on && h.k != null && h.k !== drag.from) {
      var plan = linkPlan(drag.from, h.k, drag.a, h.end === 'F' ? 'F' : 'S');
      drag.over = h.k; drag.plan = plan;
      if (plan && !plan.bad) { drag.to = h.k; drag.b = plan.b; }
    }
    paintOv(v);
  }
  function track(v) {
    if (drag.kind === 'nmove') trackMove(v);
    else if (drag.kind === 'link') trackLink(v);
    else if (drag.kind === 'ev') trackEv();
    else trackShift();
  }
  var edgeRaf = null;
  function edgeScroll(v) {
    if (edgeRaf) return;
    (function step() {
      edgeRaf = null;
      if (!drag || drag.kind === 'pan' || drag.view !== v) return;
      var sc = $(v + 'Scroll'), s = sc.getBoundingClientRect(), m = 28, dx = 0, dy = 0;
      if (drag.lx < s.left + m) dx = -1; else if (drag.lx > s.right - m) dx = 1;
      if (drag.ly < s.top + m) dy = -1; else if (drag.ly > s.bottom - m) dy = 1;
      if (!dx && !dy) return;
      sc.scrollLeft += dx * 12; sc.scrollTop += dy * 12;
      track(v);
      edgeRaf = requestAnimationFrame(step);
    })();
  }

  // Zoom about a point on the screen (the middle of the stage when none).
  function zoomGanttAt(f, cx) {
    var sc = $('ganttScroll'), G = lastG, g = gran();
    if (!G) return;
    var s = sc.getBoundingClientRect(), off = cx == null ? sc.clientWidth / 2 : cx - s.left - sc.clientLeft;
    off = Math.max(G.labelW, Math.min(sc.clientWidth, off));
    var day = G.t0 + (sc.scrollLeft + off - G.labelW) / G.ppd;
    var z = Math.max(ganttZoom().min, Math.min(10, gZoom[g] * f));
    if (Math.abs(z - gZoom[g]) < 1e-9) return;
    gZoom[g] = z;
    drawGantt();
    if (!lastG) return;
    sc.scrollLeft = Math.max(0, lastG.labelW + (day - lastG.t0) * lastG.ppd - off);
    stick();
    followPop();
  }
  function zoomNetAt(v, f, cx, cy) {
    var svg = chartSvg(v), sc = $(v + 'Scroll'), net = netOf(v);
    if (!svg || !net) return;
    var W = net.R.scene.w, H = net.R.scene.h;
    var z0 = +svg.getAttribute('width') / W, z = Math.max(netZoomMin(v), Math.min(3, z0 * f));
    if (Math.abs(z - z0) < 1e-6) return;
    var s = sc.getBoundingClientRect();
    if (cx == null) { cx = s.left + sc.clientLeft + sc.clientWidth / 2; cy = s.top + sc.clientTop + sc.clientHeight / 2; }
    var r = svg.getBoundingClientRect(), px = (cx - r.left) / z0, py = (cy - r.top) / z0;
    nZoom[v] = z;
    svg.setAttribute('width', Math.round(W * z * 100) / 100);
    svg.setAttribute('height', Math.round(H * z * 100) / 100);
    var r2 = svg.getBoundingClientRect();
    sc.scrollLeft += r2.left + px * z - cx;
    sc.scrollTop += r2.top + py * z - cy;
    // A stage that grows or shrinks with the diagram cannot scroll that far: the page does the rest.
    var dy = svg.getBoundingClientRect().top + py * z - cy;
    if (Math.abs(dy) > 0.5 && !$('workspace').classList.contains('is-full')) window.scrollBy(0, dy);
    syncOv(v);
    paintOv(v);
    syncZoomBtns(v);
    followPop();
  }
  // Wheel turns come faster than a chart redraws: they are added up and applied once a frame.
  var zq = null;
  function wheelZoom(v, f, cx, cy) {
    if (zq) { if (zq.v === v) { zq.f *= f; zq.cx = cx; zq.cy = cy; } return; }
    zq = { v: v, f: f, cx: cx, cy: cy };
    requestAnimationFrame(function () {
      var q = zq; zq = null;
      if (q.v === 'gantt') zoomGanttAt(q.f, q.cx); else zoomNetAt(q.v, q.f, q.cx, q.cy);
    });
  }

  // A click (or a tap) on a chart: a task opens in the editor, a link or an event is pinned in the box under it; anywhere else lets go.
  function clickKey(v, key, cx, cy) {
    if (key && /^l\d+$/.test(key)) { closePop(); var L = P.links[+key.slice(1)]; setPin(L ? { view: v, link: { from: L.from, to: L.to } } : null); }
    else if (key && /^n\d+$/.test(key)) { closePop(); setPin({ view: v, ev: +key.slice(1) }); }
    else if (key && /^\d+$/.test(key) && P.rows[+key]) openPopAt(v, +key, cx, cy);
    else { closePop(); setPin(null); }
  }
  // The pointer over a chart: what a press would do there, as a cursor and as handles.
  function zoneOf(v, h) {
    if (!h || !h.on) return null;
    if (v === 'gantt') return h.zone === 'linkS' || h.zone === 'linkF' ? 'link' : h.zone;
    if (v === 'arrow') return h.ev != null ? (h.handle ? 'link' : 'move') : 'pick';
    return h.handle ? 'link' : 'move';
  }
  function setZone(sc, z) {
    ['link', 'move', 'resize', 'pick'].forEach(function (n) { sc.classList.toggle('z-' + n, z === n); });
  }
  var lastDown = 'mouse';
  function stageEvents(v) {
    var sc = $(v + 'Scroll');
    sc.addEventListener('pointerdown', function (e) {
      lastDown = e.pointerType;
      // A finger scrolls the stage itself, and taps arrive as clicks.
      if (e.pointerType === 'touch' || e.button !== 0 || !chartSvg(v)) return;
      if (e.target === sc && (e.offsetX >= sc.clientWidth || e.offsetY >= sc.clientHeight)) return;   // its scrollbars
      var h = hitAt(v, e.clientX, e.clientY, e.target);
      if (!h) return;
      e.preventDefault();
      // The press keeps the stage from taking focus, so a field being typed in is let go here.
      var ae = document.activeElement;
      if (ae && ae !== document.body && !sc.contains(ae) && ae.blur) ae.blur();
      try { sc.setPointerCapture(e.pointerId); } catch (x) {}
      var base = { view: v, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, p: h.p, moved: false };
      if (v === 'gantt' && h.on && (h.zone === 'move' || h.zone === 'resize')) {
        var x = S.rows[h.k];
        var lm = minStart(h.k), pm = P.start ? S.p0 : -Infinity;
        drag = Object.assign(base, { kind: h.zone, k: h.k, px: h.p.x, es0: x.es, ef0: x.ef, d: x.D, ms: x.D === 0, min: Math.max(lm, pm), why: pm > lm ? 'start' : 'links', shift: e.shiftKey });
      } else if (v === 'gantt' && h.on && (h.zone === 'linkS' || h.zone === 'linkF')) {
        drag = Object.assign(base, { kind: 'link', from: h.k, a: h.zone === 'linkS' ? 'S' : 'F' });
      } else if (v === 'node' && h.on && h.handle) {
        drag = Object.assign(base, { kind: 'link', from: h.k, a: h.end === 'S' ? 'S' : 'F' });
      } else if (v === 'node' && h.on) {
        drag = Object.assign(base, { kind: 'nmove', k: h.k, key: 'a' + h.k, p0: h.p, c0: nodeCentre(v, 'a' + h.k), first: !layOf(v) });
      } else if (v === 'arrow' && h.ev != null && h.handle) {
        drag = Object.assign(base, { kind: 'ev', from: h.ev });
      } else if (v === 'arrow' && h.ev != null) {
        var EN = evNode(h.ev);
        drag = Object.assign(base, { kind: 'nmove', ev: h.ev, key: EN && EN.key, p0: h.p, c0: EN ? nodeCentre(v, EN.key) : null, first: !layOf(v) });
        if (!drag.c0) drag.kind = 'pan';
      } else {
        var key = h.k != null ? String(h.k) : h.lk || keyAt(e.target);
        drag = Object.assign(base, { kind: 'pan', sl: sc.scrollLeft, st: sc.scrollTop, key: key });
      }
    });
    sc.addEventListener('pointermove', function (e) {
      if (!drag || drag.view !== v) {
        if (e.pointerType === 'touch' || !chartSvg(v)) return;
        var h = hitAt(v, e.clientX, e.clientY, e.target);
        hov = h && h.on ? { view: v, k: h.k, ev: h.ev, zone: h.zone } : null;
        setZone(sc, zoneOf(v, h));
        hoverBox(v, h && h.ev != null ? 'n' + h.ev : h && h.k != null ? String(h.k) : h && h.lk ? h.lk : keyAt(e.target));
        paintOv(v);
        return;
      }
      drag.lx = e.clientX; drag.ly = e.clientY;
      if (drag.shift !== undefined) drag.shift = e.shiftKey;
      if (!drag.moved && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 4) return;
      drag.moved = true;
      if (drag.kind === 'pan') {
        sc.classList.add('is-panning');
        sc.scrollLeft = drag.sl - (e.clientX - drag.x);
        sc.scrollTop = drag.st - (e.clientY - drag.y);
        return;
      }
      sc.classList.add(drag.kind === 'move' || drag.kind === 'nmove' ? 'is-moving' : drag.kind === 'resize' ? 'is-resizing' : 'is-linking');
      track(v);
      edgeScroll(v);
    });
    function end(e, cancel) {
      if (!drag || drag.view !== v) return;
      var d = drag;
      drag = null;
      sc.classList.remove('is-panning', 'is-linking', 'is-moving', 'is-resizing');
      try { sc.releasePointerCapture(e.pointerId); } catch (x) {}
      if (cancel && d.kind === 'nmove' && d.started) dropMove(v, d);
      if (!cancel) {
        if (d.kind === 'link') {
          if (!d.moved) openPopAt(v, d.from, d.x, d.y);
          else if (d.to != null) linkByDrag(d.from, d.to, d.a, d.b);
          else if (d.plan && d.plan.bad) note('Not linked: ' + d.plan.bad + ', so they cannot be linked.');
        } else if (d.kind === 'move' || d.kind === 'resize') {
          if (!d.moved || d.t == null) openPopAt(v, d.k, d.x, d.y);
          else if (d.kind === 'move') applyMove(d.k, d.t, d.held && d.why);
          else applyResize(d.k, d.t);
        } else if (d.kind === 'nmove') {
          if (d.started) dropMove(v, d);
          else if (v === 'node') openPopAt(v, d.k, d.x, d.y);
          else { closePop(); setPin({ view: v, ev: d.ev }); }
        } else if (d.kind === 'ev') {
          if (!d.moved) { closePop(); setPin({ view: v, ev: d.from }); }
          else if (d.plan && d.plan.cand) linkEvents(d.plan);
          else if (d.plan && d.plan.bad) note('Not linked: ' + d.plan.bad + '.');
          else if (d.plan && d.plan.same) note(nameList(d.plan.after) + ' already wait' + (d.plan.after.length > 1 ? '' : 's') + ' for ' + nameList(d.plan.before) + '.', 'info');
        } else if (!d.moved) clickKey(v, d.key, d.x, d.y);
      }
      paintOv(v);
    }
    sc.addEventListener('pointerup', function (e) { end(e, false); });
    sc.addEventListener('pointercancel', function (e) { end(e, true); });
    sc.addEventListener('pointerleave', function () {
      if (drag) return;
      hov = null;
      setZone(sc, null);
      hoverBox(v, null);
      paintOv(v);
    });
    sc.addEventListener('click', function (e) {
      if (lastDown !== 'touch') return;
      var h = hitAt(v, e.clientX, e.clientY, e.target);
      var key = h && h.ev != null ? 'n' + h.ev : h && h.k != null && h.on !== false ? String(h.k) : h && h.lk ? h.lk : keyAt(e.target);
      clickKey(v, key, e.clientX, e.clientY);
    });
    sc.addEventListener('wheel', function (e) {
      if (!chartSvg(v)) return;
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;     // a sideways swipe scrolls
      e.preventDefault();
      var dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
      wheelZoom(v, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY);
    }, { passive: false });
    sc.addEventListener('scroll', function () { if (drag && drag.kind !== 'pan' && drag.view === v) track(v); followPop(); }, { passive: true });
    // The box under the chart: remove a link, or let go of what is pinned.
    $(v + 'Hover').addEventListener('click', function (e) {
      var u = e.target.closest('[data-unlink]');
      if (u) { var ft = u.getAttribute('data-unlink').split('>'); removeLink(+ft[0], +ft[1]); return; }
      if (e.target.closest('[data-act="unpin"]')) setPin(null);
    });
  }

  /* ══ The editor over a chart ════════════════════════════════════════════
     A task clicked on the Gantt chart, the arrow or the node diagram opens
     its fields here, the same as its row in the table and read the same way
     (rowOf finds the task from the editor), so a change made here is a
     change to that row: the schedule and every chart follow as it is typed,
     and Undo takes it back. */
  function openPopAt(v, k, cx, cy) {
    if (!P.rows[k]) return;
    if (pop) closePop();
    pin = null;
    pop = { view: v, id: P.rows[k].id, cx: cx, cy: cy };
    select(pop.id);
    renderPop();
    placePop(false);
    renderPin();
    if (lastDown !== 'touch') { var f = $('taskPop').querySelector('[data-f="name"]'); if (f) f.focus({ preventScroll: true }); }
  }
  function popField(label, inner, wide) { return '<div class="pop-f' + (wide ? ' pop-wide' : '') + '"><span class="pop-l" aria-hidden="true">' + label + '</span>' + inner + '</div>'; }
  function renderPop() {
    var el = $('taskPop');
    if (!pop) { el.hidden = true; el.innerHTML = ''; return; }
    var k = rowIndex(pop.id);
    if (k < 0) { closePop(); return; }
    var r = P.rows[k], x = S.rows[k], codes = codeMap(), par = x.isParent;
    pop.par = par;
    var h = '<div class="pop-head"><span class="pop-code" data-o="code"></span><span class="pop-kind" data-o="kind"></span>' +
      SharedIcon.button('close', 'Close the editor', 'pop-x', 'data-act="pop-close"') + '</div>';
    h += popField('Name', '<input class="cell pop-ctl" data-f="name" value="' + esc(r.name) + '" placeholder="' + (par ? 'Phase name' : 'Task name') + '" aria-label="Name" autocomplete="off" spellcheck="false">', true);
    if (!par) {
      // The same groups as the table: what really happened, then the plan.
      h += '<div class="pop-sec">Actual</div><div class="pop-grid pop-3">' +
        popField('Start', '<div class="pop-ctl">' + dateField('data-f="aStart"', r.aStart, 'Actual start') + '</div>') +
        popField('Finish', '<div class="pop-ctl">' + dateField('data-f="aFinish"', r.aFinish, 'Actual finish') + '</div>') +
        popField('% complete', '<div class="pop-ctl unit-wrap"><input class="cell num" data-f="pct" inputmode="decimal" value="' + esc(num(r.pct)) + '" placeholder="0" aria-label="% complete" autocomplete="off"><span class="cell-unit" aria-hidden="true">%</span></div>') +
        '</div><div class="pop-sec">Plan</div><div class="pop-grid pop-3">' +
        popField('Start', '<div class="pop-ctl">' + dateField('data-f="start"', r.start, 'Start') + '</div>') +
        popField('Finish', '<div class="pop-ctl">' + dateField('data-f="finish"', r.finish, 'Finish') + '</div>') +
        popField('Duration', '<div class="pop-ctl unit-wrap"><input class="cell num" data-f="dur" inputmode="decimal" value="' + esc(num(r.dur)) + '" aria-label="Duration in days" autocomplete="off"><span class="cell-unit" aria-hidden="true">days</span></div>') +
        '<label class="pop-f pop-ms"><input type="checkbox" data-f="ms"' + (x.ms ? ' checked' : '') + '> Milestone</label>' +
        popField('Deadline', '<div class="pop-ctl">' + dateField('data-f="deadline"', r.deadline, 'Deadline', 'date-wrap', '<span class="dl-flag" aria-hidden="true"></span>') + '</div>') +
        '</div>';
    }
    h += '<div class="pop-sec">Links</div>' + popField('Predecessors', pickerField('pred', k, 'Predecessors: search a task to add', true), true);
    h += popField('Successors', pickerField('succ', k, 'Successors: search a task to add', true), true);
    if (!par) h += popField('Resources', pickerField('res', k, 'Resources: search a resource to add', true), true);
    h += '<div class="pop-sched" data-o="sched"></div>';
    h += '<div class="pop-foot"><span class="pop-note">Changes apply as you type; Ctrl+Z undoes them.</span>' +
      '<button type="button" class="btn-bare pop-del" data-icon="trash" data-act="pop-del" title="Delete this ' + (par ? 'phase and the rows under it' : 'task') + '" aria-label="Delete this ' + (par ? 'phase' : 'task') + '">Delete</button></div>';
    el.innerHTML = h;
    el.setAttribute('aria-label', 'Edit ' + (par ? 'phase ' : 'task ') + x.code);
    if (SharedIcon.hydrate) SharedIcon.hydrate(el);
    el.hidden = false;
    updatePop();
  }
  // The editor follows the schedule: what it decides, and fields changed elsewhere (Undo, the table, a drag).
  function updatePop() {
    if (!pop) return;
    var el = $('taskPop'), k = rowIndex(pop.id);
    if (k < 0) { closePop(); return; }
    var r = P.rows[k], x = S.rows[k];
    if (x.isParent !== pop.par) { renderPop(); return; }
    var active = document.activeElement, codes = codeMap();
    el.querySelector('[data-o="code"]').textContent = x.code;
    el.querySelector('[data-o="kind"]').textContent = x.isParent ? 'Phase' : x.D === 0 ? 'Milestone' : 'Task';
    function put(f, v) { var inp = el.querySelector('[data-f="' + f + '"]'); if (inp && inp !== active && inp.value !== v) inp.value = v; }
    put('name', r.name || '');
    fillPickers(el, k, codes);
    if (!x.isParent) {
      var showStart = x.es == null ? null : PS.startShown(x), showFin = x.es == null ? null : PS.finishShown(x);
      paintDate(el.querySelector('[data-f="start"]'), r.start, showStart == null ? 'Start' : PS.fmt(showStart));
      paintDate(el.querySelector('[data-f="finish"]'), r.finish, showFin == null ? 'Finish' : PS.fmt(showFin));
      paintDate(el.querySelector('[data-f="deadline"]'), r.deadline, 'None');
      var di = el.querySelector('[data-f="dur"]');
      di.placeholder = x.D == null ? 'days' : num(x.D);
      put('dur', num(r.dur));
      put('pct', num(r.pct));
      paintDate(el.querySelector('[data-f="aStart"]'), r.aStart, 'Not started');
      paintDate(el.querySelector('[data-f="aFinish"]'), r.aFinish, r.aStart || r.pct > 0 ? 'Running' : '–');
      var ms = el.querySelector('[data-f="ms"]');
      if (ms) ms.checked = !!x.ms;
      paintFlag(el.querySelector('.date-wrap'), x);
    }
    var probs = x.errors.concat(x.warns).map(function (p) { return p.msg; }).filter(function (m, i, a) { return a.indexOf(m) === i; });
    el.querySelector('[data-o="sched"]').innerHTML = (x.es == null ? '' : describeBody(k)) +
      (probs.length ? '<div class="pop-warn">' + probs.map(esc).join(' ') + '</div>' : '');
  }
  /* The editor stays by its task. Where the task is drawn now, in window
     pixels, and the part of the stage it can be seen in (inside the window,
     and on the Gantt chart clear of the names and the timescale it scrolls
     under). */
  function taskRect(v, k) {
    var svg = chartSvg(v), b = null;
    if (!svg || k < 0) return null;
    if (v === 'gantt') { var g = gBar(k); if (g) b = { x0: g.x0, y0: g.cy - 9, x1: g.x1, y1: g.cy + 9 }; }
    else if (v === 'node') { var n = nBox(k); if (n) b = { x0: n.x0, y0: n.y0, x1: n.x1, y1: n.y1 }; }
    else {
      var path = svg.querySelector('path.a-act[data-k="' + k + '"]');
      if (path && path.getBBox) { var bb = path.getBBox(); b = { x0: bb.x, y0: bb.y - 8, x1: bb.x + bb.width, y1: bb.y + bb.height + 8 }; }
    }
    if (!b) return null;
    var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, zx = r.width / vb.width, zy = r.height / vb.height;
    return { left: r.left + b.x0 * zx, top: r.top + b.y0 * zy, right: r.left + b.x1 * zx, bottom: r.top + b.y1 * zy };
  }
  function stageView(v) {
    var sc = $(v + 'Scroll'), s = sc.getBoundingClientRect();
    var a = { left: s.left + sc.clientLeft, top: s.top + sc.clientTop, right: s.left + sc.clientLeft + sc.clientWidth, bottom: s.top + sc.clientTop + sc.clientHeight };
    if (v === 'gantt' && lastG) { a.left += lastG.labelW; a.top += lastG.headH; }
    a.left = Math.max(a.left, 0); a.top = Math.max(a.top, 0);
    a.right = Math.min(a.right, window.innerWidth); a.bottom = Math.min(a.bottom, window.innerHeight);
    return a;
  }
  function clip(r, a) {
    var c = { left: Math.max(r.left, a.left), top: Math.max(r.top, a.top), right: Math.min(r.right, a.right), bottom: Math.min(r.bottom, a.bottom) };
    return c.right > c.left && c.bottom > c.top ? c : null;
  }
  /* Beside its task, on whichever side has room (right, left, below, above),
     inside the window; on a narrow screen, a sheet along the bottom. With
     close set (the chart was scrolled, panned or zoomed), a task that has
     gone out of sight puts its editor away. */
  function placePop(close) {
    var el = $('taskPop');
    if (!pop || el.hidden) return;
    var A = taskRect(pop.view, rowIndex(pop.id)), seen = A && view() === pop.view ? clip(A, stageView(pop.view)) : null;
    if (!seen) {
      if (close) { closePop(); return; }
      seen = A || { left: pop.cx, top: pop.cy, right: pop.cx, bottom: pop.cy };
    }
    var vw = window.innerWidth, vh = window.innerHeight, m = 8, gap = 12;
    var sheet = vw < 640;
    el.classList.toggle('is-sheet', sheet);
    if (sheet) { el.style.left = ''; el.style.top = ''; return; }
    var w = el.offsetWidth, h = el.offsetHeight, x, y;
    var cy = (seen.top + seen.bottom) / 2;
    function vClamp(t) { return Math.max(m, Math.min(vh - m - h, t)); }
    function hClamp(t) { return Math.max(m, Math.min(vw - m - w, t)); }
    if (seen.right + gap + w <= vw - m) { x = seen.right + gap; y = vClamp(cy - 40); }
    else if (seen.left - gap - w >= m) { x = seen.left - gap - w; y = vClamp(cy - 40); }
    else if (seen.bottom + gap + h <= vh - m) { y = seen.bottom + gap; x = hClamp((seen.left + seen.right) / 2 - w / 2); }
    else if (seen.top - gap - h >= m) { y = seen.top - gap - h; x = hClamp((seen.left + seen.right) / 2 - w / 2); }
    else { x = hClamp(seen.right + gap); y = vClamp(cy - 40); }
    el.style.left = Math.round(x) + 'px';
    el.style.top = Math.round(y) + 'px';
  }
  var popRaf = null;
  function followPop() {
    if (!pop || popRaf) return;
    popRaf = requestAnimationFrame(function () { popRaf = null; placePop(true); });
  }
  function closePop() {
    if (!pop) return;
    var el = $('taskPop'), ae = document.activeElement;
    // A field being typed in is kept first: leaving it commits it, as in the table.
    if (ae && el.contains(ae) && ae.blur) ae.blur();
    if (!pop) return;
    var v = pop.view;
    pop = null;
    el.hidden = true;
    el.innerHTML = '';
    paintOv(v);
  }

  /* ── Exports ── */
  function exportScene(kind) {
    var C = D.palette(), g = gran(), title, sub, body, key;
    var span = spanText(S.span, g);
    sub = PS.fmt(S.start) + ' to ' + PS.fmt(S.finish - 1) + ' · ' + span + ' · critical path in gold';
    if (kind === 'gantt') {
      var ppd = D.fitPpd(S, P, g, 940 - 290 - 44);
      var withRes = $('gRes').checked;
      body = D.gantt(S, P, { gran: g, ppd: ppd, labelW: 290, links: $('gLinks').checked, float: $('gFloat').checked, res: withRes, actual: $('gActual').checked, page: false, tags: withRes ? tags() : null }, C).scene;
      title = (P.name || 'Project') + ': Gantt chart';
      key = ganttKey(C, true);
    } else if (kind === 'node') {
      if (!AON) AON = PS.aon(S);
      body = D.node(AON, S, P, { gran: g, page: false, actual: $('nActual').checked, layout: layoutFor('node', AON) }, C).scene;
      title = (P.name || 'Project') + ': node diagram';
      sub = 'Activity on node · ' + PS.fmt(S.start) + ' to ' + PS.fmt(S.finish - 1) + ' · ' + span + ' · critical path in gold';
      key = nodeKey(C);
    } else {
      if (!AOA) AOA = PS.aoa(S);
      body = D.arrow(AOA, S, P, { gran: g, page: false, codes: $('aCodes').checked, actual: $('aActual').checked, layout: layoutFor('arrow', AOA) }, C).scene;
      title = (P.name || 'Project') + ': arrow diagram';
      sub = 'Events show their number, then the earliest | latest ' + timeWord() + ': ' + D.dayTag(0, g) + ' is ' + PS.fmt(S.start) + ' · critical path in gold';
      key = arrowKey(C, true);
    }
    return D.framed(body, title, sub, key, C);
  }
  function saveBlob(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  function fileBase() { return F.slug(P.name); }
  function exportSvg(kind) {
    if (!S.acts.length) return;
    var sc = exportScene(kind);
    saveBlob(new Blob([D.toSvg(sc)], { type: 'image/svg+xml' }), fileBase() + '-' + kind + '.svg');
  }
  function exportPng(kind) {
    if (!S.acts.length) return;
    D.toPngBlob(exportScene(kind)).then(function (b) { saveBlob(b, fileBase() + '-' + kind + '.png'); }, function (e) { alert('The image could not be made: ' + e.message); });
  }

  /* ══ Files ══════════════════════════════════════════════════════════════ */
  function busy(btn, on) { btn.disabled = on; btn.classList.toggle('is-busy', on); }
  function download(template) {
    var btn = template ? $('templateBtn') : $('downloadBtn');
    var proj = template ? F.template() : P;
    if (!template && !P.rows.length) { report({ kind: 'warn', title: 'There is nothing to download yet.', lines: ['Add a task, or pick a Quick Start, first. The Template button gives you a workbook to fill in.'] }); return; }
    var Sx = template ? PS.schedule(proj, { projectStart: PS.parseDate(proj.start) }) : S;
    var base = template ? 'project-schedule-template' : fileBase();
    busy(btn, true);
    F.writeXlsx(proj, Sx).then(function (blob) { saveBlob(blob, base + '.xlsx'); }, function (e) {
      report({ kind: 'bad', title: 'The Excel file could not be made.', lines: [e.message] });
    }).then(function () { busy(btn, false); });
  }
  function upload(file) {
    if (!file) return;
    var btn = $('uploadBtn');
    busy(btn, true);
    F.read(file).then(function (res) {
      var before = snap();
      pushHist(before);
      P = clean(res.project);
      sel = P.rows.length ? P.rows[0].id : null;
      document.querySelectorAll('.quick-start-btn.active').forEach(function (b) { b.classList.remove('active'); });
      syncProj();
      refresh(true);
      var r = res.report, lines = [];
      r.errors.forEach(function (m) { lines.push(m); });
      r.warns.forEach(function (m) { lines.push(m); });
      r.notes.forEach(function (m) { lines.push(m); });
      report({ kind: r.errors.length ? 'bad' : r.warns.length ? 'warn' : 'ok', undo: true,
        title: 'Opened ' + file.name + ': ' + P.rows.length + ' row' + (P.rows.length === 1 ? '' : 's') + ', ' + P.res.length + ' resource' + (P.res.length === 1 ? '' : 's') + '.' +
          (r.errors.length ? ' ' + r.errors.length + ' entr' + (r.errors.length === 1 ? 'y' : 'ies') + ' could not be read; ' + (r.errors.length === 1 ? 'it is' : 'they are') + ' marked in the table.' : ''),
        lines: lines });
    }, function (e) {
      report({ kind: 'bad', title: 'Nothing was loaded from ' + file.name + '.', lines: [e.message, 'Your project is unchanged.'] });
    }).then(function () { busy(btn, false); $('fileInput').value = ''; });
  }
  function report(o) {
    var el = $('fileReport');
    el.className = 'file-report' + (o.kind === 'bad' ? ' bad' : o.kind === 'warn' ? ' warn' : '');
    el.innerHTML = SharedIcon.button('close', 'Close this message', 'fr-close') + '<h3>' + esc(o.title) + '</h3>' +
      (o.lines && o.lines.length ? '<ul>' + o.lines.slice(0, 80).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + (o.lines.length > 80 ? '<li>…and ' + (o.lines.length - 80) + ' more.</li>' : '') + '</ul>' : '') +
      (o.undo ? '<button type="button" class="btn-secondary btn-sm fr-undo" data-act="undo-load">↶ Undo, go back to the project before</button>' : '');
    el.hidden = false;
  }

  /* ── Project name and start ── */
  function syncProj() {
    if (document.activeElement !== $('projName')) $('projName').value = P.name || '';
    paintDate($('projStart'), P.start, 'Earliest Start');
  }

  /* ── The toolbar's Start: the day the schedule starts, and a way to move it ──
     It always shows the schedule's own start (the earliest scheduled start in
     the table, the Gantt chart's first bar, the arrow diagram's first event).
     Picking another day moves the whole schedule there: every date the
     project holds (each Start, Finish and Deadline, the project start
     and the resources' available dates) moves by the same number of days, so
     the plan is the same plan, only later or earlier. */
  function syncStart() {
    var el = $('tbStart');
    if (!el) return;
    var has = !!(S && S.acts.length);
    el.disabled = !has;
    paintDate(el, has ? PS.iso(S.start) : '', 'No tasks yet');
  }
  function shiftIso(v, by) { if (!v) return v; var d = PS.parseDate(v); return d == null ? v : PS.iso(d + by); }
  function pushStart(day) {
    if (!S || !S.acts.length || day == null) return;
    var by = day - S.start, p0 = S.p0;
    if (!by) return;
    P.rows.forEach(function (r) { r.start = shiftIso(r.start, by); r.finish = shiftIso(r.finish, by); r.deadline = shiftIso(r.deadline, by); if (r.aStart) r.aStart = shiftIso(r.aStart, by); if (r.aFinish) r.aFinish = shiftIso(r.aFinish, by); });
    P.res.forEach(function (r) { r.from = shiftIso(r.from, by); r.to = shiftIso(r.to, by); });
    if (P.start) P.start = shiftIso(P.start, by);
    compute();
    // No date in the project said where it starts (it began today): the project start now does.
    if (S.start !== day && !P.start) P.start = PS.iso(p0 + by);
    syncProj();
    refresh(true);
    var n = Math.abs(by);
    note('Moved the schedule ' + n + ' day' + (n === 1 ? '' : 's') + (by > 0 ? ' later' : ' earlier') + ': it now starts on ' + PS.fmt(S.start) +
      ', every date with it. Undo (Ctrl+Z) puts it back.', 'info');
  }

  /* ── Quick Start ── */
  function loadPreset(key, btn) {
    var p = Q.build(key);
    if (!p) return;
    pushHist();
    P = clean(p);
    sel = P.rows[0] ? P.rows[0].id : null;
    document.querySelectorAll('.quick-start-btn').forEach(function (b) { b.classList.toggle('active', b === btn); });
    syncProj();
    refresh(true);
    $('fileReport').hidden = true;
  }
  function clearAll() {
    if (!P.rows.length && !P.res.length) return;
    pushHist();
    P = blank();
    P.rows.push(newRow(0));
    P.rows[0].dur = null;
    sel = P.rows[0].id;
    document.querySelectorAll('.quick-start-btn.active').forEach(function (b) { b.classList.remove('active'); });
    syncProj();
    refresh(true);
    note('Cleared. Undo (↶) brings the project back.', 'info');
    if (view() !== 'table') setView('table');
    focusCell(sel, 'name');
  }

  /* ── Full screen ── */
  function setFull(on) {
    var ws = $('workspace');
    ws.classList.toggle('is-full', on);
    document.documentElement.classList.toggle('ws-full-open', on);
    var b = $('fullBtn');
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.title = on ? 'Back to the page' : 'Fill the screen with the workspace';
    b.setAttribute('aria-label', b.title);
    drawView();
  }

  /* ══ Wiring ═════════════════════════════════════════════════════════════ */
  /* Every figure field groups its thousands as it is typed (1,000, 1,000,000),
     the caret staying after the same digit. A figure with a word in it
     (2w, 5k) is left as typed; the readers (PS.parseAmount, parseDays,
     parsePct) take the commas. */
  function groupTyped(e) {
    var t = e.target;
    if (!t || t.tagName !== 'INPUT' || !/^(decimal|numeric)$/.test(t.getAttribute('inputmode') || '')) return;
    if (!t.closest('#workspace, #taskPop, #psPick, #resBody, #projectCard')) return;
    var v = t.value, m = /^(\s*[-−]?)([\d,]*)(\.\d*)?$/.exec(v);
    if (!m || !m[2]) return;
    var digits = m[2].replace(/,/g, ''), grouped = digits.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var out = m[1] + grouped + (m[3] || '');
    if (out === v) return;
    var at = t.selectionStart == null ? v.length : t.selectionStart;
    var before = v.slice(0, at).replace(/[^\d.]/g, '').length;
    t.value = out;
    var pos = 0, seen = 0;
    while (pos < out.length && seen < before) { if (/[\d.]/.test(out.charAt(pos))) seen++; pos++; }
    if (pos === 0) pos = m[1].length;
    if (document.activeElement === t) try { t.setSelectionRange(pos, pos); } catch (err) {}
  }
  function wire() {
    document.addEventListener('input', groupTyped, true);
    // The toolbar's switches keep their compact size (SharedSegFit would stretch one alone in its group).
    [['viewSel', 'View'], ['scaleSel', 'Time scale']].forEach(function (p) {
      var seg = SharedSeg.fromSelect($(p[0]), { labelOf: function (o) { return o.textContent; }, ariaLabel: p[1], className: 'ps-seg' });
      if (seg) seg.group.setAttribute('data-seg-fit', 'off');
    });
    $('viewSel').addEventListener('change', function () { setView(view()); });
    $('scaleSel').addEventListener('change', function () { refresh(false); });

    var body = $('sheetBody');
    function tp0() { return $('taskPop'); }
    body.addEventListener('input', onSheetInput);
    body.addEventListener('change', onSheetChange);
    body.addEventListener('keydown', onSheetKey);
    body.addEventListener('paste', onSheetPaste);
    body.addEventListener('focusin', function (e) {
      var t = e.target;
      if (!t.getAttribute('data-f')) return;
      var tr = t.closest('tr[data-id]');
      if (tr) select(+tr.getAttribute('data-id'));
      focusSnap = snap(); focusVal = t.value;
    });
    body.addEventListener('focusout', cellLeft);
    body.addEventListener('click', function (e) {
      if (onPickClick(e)) return;
      var b = e.target.closest('[data-act="fold"]');
      if (b) { toggleFold(rowOf(b)); return; }
      var tr = e.target.closest('tr[data-id]');
      if (tr && !e.target.closest('input,button')) select(+tr.getAttribute('data-id'));
    });
    $('addRowBtn').addEventListener('click', function () { addRow('below'); });
    $('addRowEnd').addEventListener('click', function () { sel = null; addRow('end'); });
    $('indentBtn').addEventListener('click', function () { shiftLevel(1); });
    $('outdentBtn').addEventListener('click', function () { shiftLevel(-1); });
    $('upBtn').addEventListener('click', function () { moveRow(-1); });
    $('downBtn').addEventListener('click', function () { moveRow(1); });
    $('dupBtn').addEventListener('click', dupRow);
    $('delBtn').addEventListener('click', delRow);
    $('undoBtn').addEventListener('click', undo);
    $('redoBtn').addEventListener('click', redo);
    document.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
      var t = e.target;
      // The toolbar's Start keeps its move as it loses focus, so let go of it first and undo that.
      if (t && t.id === 'tbStart') { t.blur(); t = document.body; }
      if (t && (t.tagName === 'INPUT' && t.type !== 'checkbox' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
    });

    var rb = $('resBody');
    rb.addEventListener('input', onResInput);
    rb.addEventListener('change', function (e) { if (e.target.getAttribute('data-rf') === 'type') onResInput(e); else onResChange(e); });
    rb.addEventListener('focusin', function () { focusSnap = snap(); });
    rb.addEventListener('focusout', function (e) {
      if (focusSnap && snap() !== focusSnap) pushHist(focusSnap);
      focusSnap = null;
      var t = e.target, f = t.getAttribute && t.getAttribute('data-rf');
      if (f === 'from' || f === 'to') { var r = resById(+t.closest('tr[data-id]').getAttribute('data-id')); if (r) t.value = dateShown(r[f]); }
    });
    rb.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act="delres"]');
      if (b) delRes(+b.closest('tr[data-id]').getAttribute('data-id'));
    });
    $('addResBtn').addEventListener('click', addRes);
    $('checkList').addEventListener('click', onCheckClick);

    $('projName').addEventListener('input', function () { P.name = $('projName').value; if (persist) persist.schedule(); });
    $('projName').addEventListener('focus', function () { focusSnap = snap(); });
    $('projName').addEventListener('blur', function () { if (focusSnap && snap() !== focusSnap) pushHist(focusSnap); focusSnap = null; drawView(); });
    // Project start and the toolbar's Start (SharedDate's typed dates) report a day once typed or picked: one step of history each.
    var ps = $('projStart');
    ps.addEventListener('change', function () {
      var v = ps.value;
      if ((v && !plausible(v)) || v === (P.start || '')) return;
      pushHist(); P.start = v; refresh(false); syncProj();
    });
    var tb = $('tbStart');
    tb.addEventListener('change', function () {
      if (!plausible(tb.value) || !S || PS.parseDate(tb.value) === S.start) { syncStart(); return; }
      pushHist(); pushStart(PS.parseDate(tb.value));
    });
    // A date cell's calendar button, in the table and in the editor over a chart.
    document.addEventListener('mousedown', function (e) { if (e.target.closest && e.target.closest('.dpick .dcal')) e.preventDefault(); });
    document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.dpick .dcal'); if (b) openCal(b); });
    document.addEventListener('change', function (e) { if (e.target.classList && e.target.classList.contains('dnat')) calPicked(e.target); }, true);

    document.querySelectorAll('.quick-start-btn').forEach(function (b) {
      b.addEventListener('click', function () { loadPreset(b.getAttribute('data-preset'), b); });
    });
    $('clearBtn').addEventListener('click', clearAll);

    $('templateBtn').addEventListener('click', function () { download(true); });
    $('downloadBtn').addEventListener('click', function () { download(false); });
    $('uploadBtn').addEventListener('click', function () { $('fileInput').click(); });
    $('fileInput').addEventListener('change', function () { upload($('fileInput').files[0]); });
    $('fileReport').addEventListener('click', function (e) {
      if (e.target.closest('.fr-close')) $('fileReport').hidden = true;
      if (e.target.closest('[data-act="undo-load"]')) { undo(); $('fileReport').hidden = true; }
    });
    // A file dropped anywhere on the workspace opens like Upload.
    var ws = $('workspace');
    ws.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); ws.classList.add('is-drop'); } });
    ws.addEventListener('dragleave', function () { ws.classList.remove('is-drop'); });
    ws.addEventListener('drop', function (e) { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); ws.classList.remove('is-drop'); upload(e.dataTransfer.files[0]); });

    $('fullBtn').addEventListener('click', function () { setFull(!$('workspace').classList.contains('is-full')); });
    document.addEventListener('keydown', function (e) {
      var t = e.target, typing = t && ((t.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset)$/.test(t.type)) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if (e.key === 'Escape' && drag && drag.kind !== 'pan') { var dv = drag.view; drag = null; $(dv + 'Scroll').classList.remove('is-linking', 'is-moving', 'is-resizing'); paintOv(dv); return; }
      if (e.key === 'Escape' && pop && !typing) { closePop(); return; }
      if (e.key === 'Escape' && pin && !typing) { setPin(null); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && pin && pin.link && !typing) { e.preventDefault(); removeLink(pin.link.from, pin.link.to); return; }
      if (e.key === 'Escape' && $('workspace').classList.contains('is-full') && !(t && t.getAttribute && t.getAttribute('data-f'))) setFull(false);
    });

    // The pickers, in the table and in the editor over a chart.
    [body, tp0()].forEach(function (root) {
      root.addEventListener('focusin', function (e) { if (e.target.classList.contains('pk-in')) pkOpen(e.target); });
      root.addEventListener('input', function (e) {
        var t = e.target;
        if (!t.classList.contains('pk-in')) return;
        if (pk && pk.input === t) { pk.at = null; pkList(); } else pkOpen(t);
      });
      root.addEventListener('focusout', function (e) {
        var t = e.target, to = e.relatedTarget;
        if (!t.classList.contains('pk-in') || !pk || pk.input !== t) return;
        if (to && pickEl() && pickEl().contains(to)) return;
        pkClose();
      });
    });
    // A press outside an open link menu puts it away.
    document.addEventListener('pointerdown', function (e) {
      if (!pk || !pk.menu) return;
      var el = pickEl();
      if ((el && el.contains(e.target)) || pk.chip.contains(e.target)) return;
      pkClose();
    }, true);
    window.addEventListener('scroll', pkPlace, { passive: true, capture: true });
    window.addEventListener('resize', pkPlace, { passive: true });

    // Gantt.
    $('ganttScroll').addEventListener('scroll', stick, { passive: true });
    $('gLinks').addEventListener('change', drawGantt);
    $('gFloat').addEventListener('change', drawGantt);
    $('gRes').addEventListener('change', drawGantt);
    $('gActual').addEventListener('change', drawGantt);
    $('gZoomIn').addEventListener('click', function () { zoomGanttAt(1.4, null); });
    $('gZoomOut').addEventListener('click', function () { zoomGanttAt(1 / 1.4, null); });
    $('ganttResetBtn').addEventListener('click', function () { gZoom[gran()] = 1; drawGantt(); $('ganttScroll').scrollLeft = 0; $('ganttScroll').scrollTop = 0; stick(); });
    stageEvents('gantt');
    $('ganttSvgBtn').addEventListener('click', function () { exportSvg('gantt'); });
    $('ganttPngBtn').addEventListener('click', function () { exportPng('gantt'); });
    $('ganttCopyBtn').addEventListener('click', function () { var b = this; SharedShare.copyImage(function () { return D.toPngBlob(exportScene('gantt')); }, b); });

    // Arrow.
    $('aCodes').addEventListener('change', drawArrow);
    $('aActual').addEventListener('change', drawArrow);
    $('aZoomIn').addEventListener('click', function () { zoomNetAt('arrow', 1.25); });
    $('aZoomOut').addEventListener('click', function () { zoomNetAt('arrow', 0.8); });
    $('arrowResetBtn').addEventListener('click', function () { nZoom.arrow = null; drawArrow(); $('arrowScroll').scrollLeft = 0; $('arrowScroll').scrollTop = 0; syncOv('arrow'); paintOv('arrow'); });
    stageEvents('arrow');
    $('arrowSvgBtn').addEventListener('click', function () { exportSvg('arrow'); });
    $('arrowPngBtn').addEventListener('click', function () { exportPng('arrow'); });
    $('arrowCopyBtn').addEventListener('click', function () { var b = this; SharedShare.copyImage(function () { return D.toPngBlob(exportScene('arrow')); }, b); });

    // Node.
    $('nActual').addEventListener('change', drawNode);
    $('nZoomIn').addEventListener('click', function () { zoomNetAt('node', 1.25); });
    $('nZoomOut').addEventListener('click', function () { zoomNetAt('node', 0.8); });
    ['arrow', 'node'].forEach(function (v) {
      $(v + 'CompactBtn').addEventListener('click', function () { closeCompactMenu(); compactNet(v, fitOf()); });
      $(v + 'CompactChev').addEventListener('click', function (e) { e.stopPropagation(); compactMenu(v); });
      $(v + 'CompactChev').addEventListener('keydown', function (e) { if (e.key === 'ArrowDown') { e.preventDefault(); if (!cmenu) compactMenu(v); } });
    });
    document.addEventListener('pointerdown', function (e) { if (cmenu && !cmenu.el.contains(e.target) && !cmenu.chev.contains(e.target)) closeCompactMenu(); }, true);
    window.addEventListener('resize', function () { closeCompactMenu(); });
    $('nodeResetBtn').addEventListener('click', function () { nZoom.node = null; drawNode(); $('nodeScroll').scrollLeft = 0; $('nodeScroll').scrollTop = 0; syncOv('node'); paintOv('node'); });
    stageEvents('node');
    $('nodeSvgBtn').addEventListener('click', function () { exportSvg('node'); });
    $('nodePngBtn').addEventListener('click', function () { exportPng('node'); });
    $('nodeCopyBtn').addEventListener('click', function () { var b = this; SharedShare.copyImage(function () { return D.toPngBlob(exportScene('node')); }, b); });

    // The editor over a chart: its fields are read as a table row's are.
    var tp = $('taskPop');
    tp.addEventListener('input', onSheetInput);
    tp.addEventListener('change', onSheetChange);
    tp.addEventListener('focusin', function (e) { if (e.target.getAttribute('data-f')) { focusSnap = snap(); focusVal = e.target.value; } });
    tp.addEventListener('focusout', cellLeft);
    tp.addEventListener('keydown', function (e) {
      var t = e.target;
      if (onPickKey(e)) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(); return; }
      if (e.key === 'Enter' && t.tagName === 'INPUT' && t.type !== 'checkbox') { e.preventDefault(); commitFocused(t); }
    });
    tp.addEventListener('click', function (e) {
      if (onPickClick(e)) return;
      if (e.target.closest('[data-act="pop-close"]')) { closePop(); return; }
      if (e.target.closest('[data-act="pop-del"]') && pop) { var id = pop.id; closePop(); sel = id; delRow(); }
    });
    // A press anywhere but the editor and the chart under it puts the editor away.
    document.addEventListener('pointerdown', function (e) {
      if (!pop || tp.contains(e.target) || (pickEl() && pickEl().contains(e.target))) return;
      var sc = $(pop.view + 'Scroll');
      if (sc && sc.contains(e.target)) return;
      closePop();
    }, true);
    window.addEventListener('resize', function () { placePop(false); });
    window.addEventListener('scroll', followPop, { passive: true });

    // A new theme redraws the charts in its colours.
    new MutationObserver(function () { drawView(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    var rz = null;
    window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(drawView, 180); });
  }

  /* ══ AI links ═══════════════════════════════════════════════════════════
     A link an AI assistant wrote (SharedAgent, shared.js) opens the tool on a
     project. The view and the chart options are form fields like any tool's;
     the project is JS state (P, saved in the mini cache's extra slot), so the
     adapter reads five keys for it, written out for the assistant in
     agent-notes.md:

       name       the project name
       start      the project start
       tasks      the task table, a row each   WBS:Task name:Duration:Predecessors:Start:Finish:Resources:% complete:Deadline;...
       resources  the resources table          Name:Type:Capacity:Available from:Available to:Unit price;...
       json       the whole project, as the tool saves it (P)
       dur.<WBS>  one task's duration in days, over the tasks in hand    dur.1.2=42

     tasks and resources are read the way an opened workbook is (PSFile.fromTables),
     so a link and an Excel file take the same rules and report the same problems.
     tasks replaces the rows whole; resources replaces the resources list.
     Deadline came last, after links were written with a Finish beside a
     Duration as the deadline: a row of tasks with no Deadline is still read
     that way (fromTables' legacyFinish), so every link means what it did. A
     value that cannot be read is reported and marked in the table, as an opened
     file's is, and nothing here throws. The keys only record what they were
     given and patch() applies them together, so their order does not matter. */
  var AGENT_MAX = { tasks: 400, resources: 60, dur: 3650 };
  // Each list's fields in order, as headings the workbook reader knows. % complete, Deadline and Unit price
  // came last, so a link written before them, with fewer fields, reads as it did.
  var ACT_HEAD = ['WBS', 'Task name', 'Duration (days)', 'Predecessors', 'Start', 'Finish', 'Resources', 'Milestone', '% complete', 'Deadline', 'Actual start', 'Actual finish'];
  var RES_HEAD = ['Resource', 'Type', 'Capacity', 'Available from', 'Available to', 'Unit price'];
  var agentJob = null;
  function agentOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function agentLine(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 120); }
  // A part of a link as text. A + is a space, as in any link, except in Predecessors, where it is a lag (1.2SS+3).
  function agentDecode(s, keepPlus) {
    s = String(s == null ? '' : s);
    if (!keepPlus) s = s.replace(/\+/g, ' ');
    try { return decodeURIComponent(s).trim(); } catch (e) {
      return s.replace(/(?:%[0-9A-Fa-f]{2})+/g, function (m) { try { return decodeURIComponent(m); } catch (e2) { return m; } }).trim();
    }
  }
  // A list into its rows and their parts, the separators read as typed or encoded.
  function agentList(raw, plusAt) {
    return String(raw == null ? '' : raw).replace(/%3A/gi, ':').replace(/%3B/gi, ';').split(';')
      .map(function (it) { return it.split(':').map(function (p, j) { return agentDecode(p, j === plusAt); }); })
      .filter(function (parts) { return parts.join('') !== ''; });
  }
  // "1.2SS 3", a lag whose + became a space on the way, back to 1.2SS+3.
  function agentLinks(text) {
    return String(text).split(/[,;]/).map(function (t) {
      return t.trim().replace(/^(\d+(?:\.\d+)*)\s*(FS|SS|FF|SF)?\s+(\d+(?:\.\d+)?\s*(?:d|days?|w|wks?|weeks?)?)$/i, function (m, c, ty, lag) { return c + (ty || '') + '+' + lag; });
    }).filter(Boolean).join(', ');
  }
  function agentCapped(lines, max, api, key) {
    if (lines.length > max) api.error(key + ': only the first ' + max + ' were used');
    return lines.slice(0, max);
  }
  // A workbook message as the link's own words: its rows counted from 1, with no heading row.
  function agentMsg(m) {
    return String(m).replace(/^Resources row (\d+)/, function (x, n) { return 'resources row ' + (n - 1); })
      .replace(/^Row (\d+)/, function (x, n) { return 'tasks row ' + (n - 1); })
      .replace(/ in the file\b/g, '').replace(/ Check the Predecessors of those rows\./, '');
  }
  // The project as the two tables a workbook holds, so a link that sends only one keeps the other.
  function agentTasksOf(p) {
    var ol = PS.outline(p.rows), byId = {}, names = {};
    p.rows.forEach(function (r, i) { byId[r.id] = ol.code[i]; });
    p.res.forEach(function (r) { names[r.id] = r.name; });
    return p.rows.map(function (r, i) {
      var pred = p.links.filter(function (L) { return L.to === r.id && byId[L.from]; })
        .map(function (L) { return PS.linkText(byId[L.from], L.type, L.lag); }).join(', ');
      var asg = r.asg.filter(function (a) { return names[a.r] != null; })
        .map(function (a) { return names[a.r] + (a.q != null ? '[' + a.q + ']' : ''); }).join(', ');
      return [ol.code[i], r.name, r.dur == null ? '' : r.dur, pred, r.start, r.finish, asg, r.ms ? 'Yes' : '', r.pct == null ? '' : r.pct, r.deadline || '', r.aStart || '', r.aFinish || ''];
    });
  }
  function agentResOf(list) {
    return list.map(function (r) { return [r.name, PS.RES_TYPES[r.type] || 'Man', r.cap == null ? '' : r.cap, r.from, r.to, r.price == null ? '' : r.price]; });
  }
  // What each key records for patch(); the banner's value for it is filled in there.
  function agentDefer(kind) {
    return function (raw) {
      var res = { value: '' };
      (agentJob = agentJob || {})[kind] = { raw: String(raw == null ? '' : raw), res: res };
      return res;
    };
  }
  // dur.<WBS>: each key is recorded under its code, the last one for a code winning.
  function agentDurKey(raw, extra, api, key) {
    var res = { value: '', label: 'Duration of ' + agentLine(key.slice(4), 30) };
    var job = agentJob = agentJob || {};
    (job.dur = job.dur || []).push({ key: key, code: key.slice(4).trim(), raw: String(raw == null ? '' : raw), res: res });
    return res;
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function agentTasksText(p) {
    var ol = PS.outline(p.rows), phases = 0, ms = 0;
    p.rows.forEach(function (r, i) { if (ol.isParent[i]) phases++; else if (r.ms || r.dur === 0) ms++; });
    return plural(p.rows.length, 'row') + ' (' + plural(phases, 'phase') + ', ' + plural(ms, 'milestone') + '), ' + plural(p.links.length, 'link');
  }
  function agentResText(p) {
    if (!p.res.length) return 'none';
    var all = p.res.map(function (r) { return r.name + ' (' + (PS.RES_TYPES[r.type] || 'Man') + (r.cap != null ? ', ' + r.cap : '') + (r.price != null && r.type !== 'money' ? ', ' + r.price + ' a unit' : '') + ')'; });
    return all.length > 8 ? all.slice(0, 8).join(', ') + ' and ' + (all.length - 8) + ' more' : all.join(', ');
  }

  // The project into the saved state, its diagram layout with it (or none, so an old one does not linger).
  /* Where the project sits in the saved extra: the extra itself, unless the page
     keeps it inside something of its own (the S-Curve Generator: { v: 2, project, ... }). */
  function agentBox(extra) { return typeof PAGE.agentBox === 'function' ? PAGE.agentBox(extra) : extra; }
  function agentKeep(p, extra) {
    Object.keys(blank()).forEach(function (k) { extra[k] = p[k]; });
    if (p.lay) extra.lay = p.lay; else delete extra.lay;
  }
  // layout: both diagrams compacted to a shape, as Compact does, or back to the automatic layout.
  function agentLayout(p, j, api) {
    var t = agentDecode(j.raw).toLowerCase().replace(/\s+/g, '').replace(/[x\/×]/g, ':');
    if (/^auto(matic)?$/.test(t)) { delete p.lay; j.res.value = 'automatic: each diagram draws itself'; return; }
    if (!FITS[t]) { api.error('layout "' + agentLine(j.raw, 30) + '" is not a shape. Use 1:1, 4:3, 16:9, 21:9 or auto'); j.res.value = 'not applied'; return; }
    var sx = PS.schedule(p, { projectStart: p.start ? PS.parseDate(p.start) : null });
    if (!sx.acts.length) { api.error('layout: there are no tasks to arrange'); j.res.value = 'not applied'; return; }
    var g = String(api.field('scaleSel') || gran()), done = [];
    p.lay = { fit: t };
    [['arrow', PS.aoa(sx), 'arrow diagram'], ['node', PS.aon(sx), 'node diagram']].forEach(function (it) {
      var L = it[1] && it[1].nodes.length ? Arr.compact(it[1], sx, it[0], FITS[t], Arr.geo(it[0], it[1], g)) : null;
      if (!L) return;
      p.lay[it[0]] = Arr.record(L, Arr.keys(it[0], it[1], sx));
      done.push(it[2] + ' in ' + plural(L.bands, 'band'));
    });
    j.res.value = t + ': ' + (done.join(', ') || 'nothing to arrange');
  }

  // json: the project as the tool saves it, made safe by the same clean() the cache and files go through.
  function agentJson(obj, extra, api) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || !Array.isArray(obj.rows)) {
      api.error('json: needs the project as the tool saves it, {"name","start","rows":[...],"links":[...],"res":[...]}');
      return false;
    }
    var p = clean(obj);
    var lost = { rows: obj.rows.length - p.rows.length, links: (Array.isArray(obj.links) ? obj.links.length : 0) - p.links.length };
    if (lost.rows > 0) api.error('json: ' + plural(lost.rows, 'row') + ' without a number id of its own (or with one used twice) left out');
    if (lost.links > 0) api.error('json: ' + plural(lost.links, 'link') + ' to a missing row, repeated or closing a circle left out');
    if (p.rows.length > AGENT_MAX.tasks) { api.error('json: only the first ' + AGENT_MAX.tasks + ' rows were used'); p = clean(Object.assign({}, p, { rows: p.rows.slice(0, AGENT_MAX.tasks) })); }
    agentKeep(p, agentBox(extra));
    return { value: agentTasksText(p) + '; resources: ' + agentResText(p) };
  }

  // Last, once json is in: the tables, then the name and the start over them.
  function agentPatch(extra, api) {
    var job = agentJob;
    agentJob = null;
    if (!job) return;
    var box = agentBox(extra), p = clean(box);
    // Without a Quick Start or json the project in hand is only the page's default (the house build): new tasks
    // start a project of their own, with no name, start or resources from it.
    if (job.tasks && !api.given('qs') && !api.given('json')) { p.name = ''; p.start = ''; p.res = []; p.rows.forEach(function (r) { r.asg = []; }); }
    if (job.tasks || job.resources) {
      var resIn = job.resources ? agentCapped(agentList(job.resources.raw), AGENT_MAX.resources, api, 'resources') : null;
      var actIn = job.tasks ? agentCapped(agentList(job.tasks.raw, 3), AGENT_MAX.tasks, api, 'tasks') : null;
      var act = null, res = null;
      if (actIn) {
        act = [];
        actIn.forEach(function (parts, i) {
          if (parts.length > 11) { api.error('tasks row ' + (i + 1) + ' has ' + parts.length + ' fields and a row has at most 11 (WBS, Task name, Duration, Predecessors, Start, Finish, Resources, % complete, Deadline, Actual start, Actual finish), so it was skipped. A name may not hold : or ;'); return; }
          var c = parts.concat(['', '', '', '', '', '', '', '', '', '', '']);
          act.push([c[0], agentLine(c[1], 120), c[2], agentLinks(c[3]), c[4], c[5], c[6], '', c[7], c[8], c[9], c[10]]);
        });
      } else act = agentTasksOf(p);
      if (resIn) {
        res = [];
        resIn.forEach(function (parts, i) {
          if (parts.length > 6) { api.error('resources row ' + (i + 1) + ' has ' + parts.length + ' fields and a row has at most 6 (Name, Type, Capacity, Available from, Available to, Unit price), so it was skipped'); return; }
          var c = parts.concat(['', '', '', '', '', '']);
          res.push([agentLine(c[0], 80), c[1], c[2], c[3], c[4], c[5]]);
        });
      } else {
        // The resources the new tasks name keep their type and capacity; the others go with the old rows.
        var used = {};
        act.forEach(function (row) { PS.parseAssignText(String(row[6] || '')).items.forEach(function (it) { used[it.name.toLowerCase()] = 1; }); });
        res = agentResOf(p.res.filter(function (r) { return !actIn || used[r.name.toLowerCase()]; }));
      }
      var listed = {};
      res.forEach(function (r) { if (r[0]) listed[String(r[0]).toLowerCase()] = 1; });
      var out = null;
      if (!act.length) {
        if (job.tasks) job.tasks.res.value = 'no row could be read, so the table keeps its rows';
      } else {
        try { out = F.fromTables([ACT_HEAD].concat(act), [RES_HEAD].concat(res), null, '', { legacyFinish: !!actIn }); }
        catch (e) { api.error('tasks: ' + agentMsg(e.message)); if (job.tasks) job.tasks.res.value = 'nothing could be read, so the table keeps its rows'; }
      }
      if (out) {
        var r0 = out.report;
        r0.errors.concat(r0.warns).forEach(function (m) { api.error(agentMsg(m)); });
        var q = clean(out.project);
        if (!actIn) q.rows.forEach(function (r, i) { r.col = !!(p.rows[i] && p.rows[i].col); });
        var added = q.res.filter(function (r) { return !listed[r.name.toLowerCase()]; }).map(function (r) { return r.name; });
        q.name = p.name; q.start = p.start;
        p = q;
        if (job.tasks) job.tasks.res.value = agentTasksText(p) + (actIn.length > act.length ? ', ' + plural(actIn.length - act.length, 'row') + ' skipped' : '') +
          (r0.errors.length ? '; ' + plural(r0.errors.length, 'entry', 'entries') + ' could not be read and ' + (r0.errors.length === 1 ? 'is' : 'are') + ' marked in the table' : '');
        if (job.resources) job.resources.res.value = agentResText(p);
        if (added.length) (job.tasks || job.resources).res.value += '; ' + added.join(', ') + (added.length === 1 ? ' is' : ' are') + ' not in the resources list, so ' +
          (added.length === 1 ? 'it was' : 'they were') + ' added as people (Man) with no limit';
      } else if (job.resources && !job.resources.res.value) job.resources.res.value = 'not applied, as the tasks could not be read';
    }
    // One task's duration, by its code in the tasks as they now stand (the Quick Start's, or the link's).
    (job.dur || []).forEach(function (j) {
      var ol = PS.outline(p.rows), i = ol.code.indexOf(j.code), text = agentDecode(j.raw);
      if (i < 0) { api.error(j.key + ': there is no row ' + agentLine(j.code, 30)); j.res.value = 'not applied'; return; }
      var r = p.rows[i];
      j.res.label = 'Duration of ' + j.code + (r.name ? ' ' + agentLine(r.name, 60) : '');
      if (ol.isParent[i]) { api.error(j.key + ': ' + j.code + ' is a phase, whose dates roll up from the rows under it'); j.res.value = 'not applied'; return; }
      var n = PS.parseDays(text);
      if (n == null || isNaN(n)) { api.error(j.key + ' "' + agentLine(text, 30) + '" is not a number of days'); j.res.value = 'not applied'; return; }
      var used = Math.min(AGENT_MAX.dur, Math.max(0, n));
      if (used !== n) api.clamp(j.key, n, used);
      r.dur = used;
      if (used === 0) r.ms = true; else if (r.ms) r.ms = false;
      if (r.start && r.finish) r.finish = '';     // as in the table: a Duration beside both dates and the Finish follows it
      j.res.value = used === 0 ? '0 days (a milestone)' : plural(used, 'day');
    });
    if (job.name) {
      p.name = agentLine(agentDecode(job.name.raw), 80);
      job.name.res.value = p.name || '(none)';
      if (typeof PAGE.agentName === 'function') PAGE.agentName(extra, p.name);
    }
    if (job.start) {
      var s = agentDecode(job.start.raw), d = s ? PS.parseDate(s) : null;
      if (s && d == null) { api.error('start "' + agentLine(s, 30) + '" is not a date. Write it as 2027-03-04'); job.start.res.value = p.start ? PS.fmt(PS.parseDate(p.start)) + ' (kept)' : 'blank: the earliest Start in the table'; }
      else { p.start = d == null ? '' : PS.iso(d); job.start.res.value = d == null ? 'blank: the earliest Start in the table' : PS.fmt(d); }
    }
    // Last, so the shape is fitted to the project as everything above left it.
    if (job.layout) agentLayout(p, job.layout, api);
    agentKeep(p, box);
  }
  function agentDescribe(key) {
    var d = { name: ['Project name', 'projName'], start: ['Project start', 'projStart'], tasks: ['Tasks', 'sheetBody'],
      resources: ['Resources', 'resBody'], json: ['Project', 'sheetBody'], layout: ['Diagram layout', 'arrowCompactBtn'] };
    if (!agentOwn(d, key)) return null;
    var id = has(d[key][1]) ? d[key][1] : has('nodeCompactBtn') && key === 'layout' ? 'nodeCompactBtn' : 'sheetBody';
    return { label: d[key][0], el: $(id) };
  }
  var agentCompact = { name: agentDefer('name'), start: agentDefer('start'), tasks: agentDefer('tasks'), resources: agentDefer('resources'), layout: agentDefer('layout') };
  // A page's own list keys (the S-curve's periods), each given the saved extra as it stands.
  if (PAGE.agentCompact) Object.keys(PAGE.agentCompact).forEach(function (k) { if (!agentOwn(agentCompact, k)) agentCompact[k] = PAGE.agentCompact[k]; });
  if (window.SharedAgent) SharedAgent.register({
    tool: TOOL,
    compact: agentCompact,
    family: { 'dur.': agentDurKey },
    json: agentJson,
    patch: agentPatch,
    // A page whose Quick Starts are its own (data-sc, not the workspace's projects) opens them itself.
    preset: typeof PAGE.agentPreset === 'function' ? function (key) { return PAGE.agentPreset(key); } : undefined,
    describe: function (key) { return (typeof PAGE.agentDescribe === 'function' && PAGE.agentDescribe(key)) || agentDescribe(key); }
  });

  /* For the AI link checks (_ref/agent-lib.mjs, psVirtualRead and psVirtualWrite): a dur.<WBS> key read
     from the project, and typed into that row's Duration cell as a reader would. */
  window.PS_AGENT = {
    row: function (key) { var ol = PS.outline(P.rows); return ol.code.indexOf(String(key).slice(4)); },
    get: function (key) { var i = this.row(key); return i < 0 || P.rows[i].dur == null ? '' : String(P.rows[i].dur); },
    set: function (key, value) {
      var el = document.querySelector('#sheetBody tr[data-k="' + this.row(key) + '"] [data-f="dur"]');
      if (!el) return;
      el.value = String(value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new FocusEvent('blur'));
      el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    }
  };

  /* The Quick Starts as the docs print them (_ref/agent-lib.mjs, psQuickStarts): each one's
     tables in the tasks= and resources= syntax, written from the same project the button loads. */
  window.PS_QS = {
    keys: function () { return Array.prototype.map.call(document.querySelectorAll('.quick-start-btn[data-preset]'), function (b) { return b.getAttribute('data-preset'); }); },
    preset: function (key) { return this.of(Q.build(key)); },
    // Any project, as the docs print it: its tables in the link's syntax.
    of: function (p0) {
      if (!p0) return null;
      var p = clean(p0), sx = PS.schedule(p, { projectStart: p.start ? PS.parseDate(p.start) : null });
      var cell = function (v) { return String(v == null ? '' : v); };
      var tasks = agentTasksOf(p).map(function (r) { return [r[0], r[1], cell(r[2]), r[3], r[4], r[5], r[6], cell(r[8]), r[9], r[10], r[11]].join(':').replace(/:+$/, ''); }).join(';');
      var resources = agentResOf(p.res).map(function (r) { return r.map(cell).join(':').replace(/:+$/, ''); }).join(';');
      return { name: p.name, start: p.start, tasks: tasks, resources: resources, rows: p.rows.length, links: p.links.length, res: p.res.length,
        finish: sx.acts.length ? PS.iso(sx.finish - 1) : '' };
    }
  };

  /* ══ One project across the tools ══════════════════════════════════════
     The Gantt Chart Maker, the Project Schedule Network Diagram Maker and the S-Curve
     Generator show the same project: each keeps its own mini cache (its
     views and chart options), and the project itself is also written to one
     shared place in this browser (SHARED) every time any of them saves. A
     page opens on that project, so a reader who moves from one tool to
     another, by See as or by any link, finds the work they left. When the
     project a page had of its own differs, it goes into Undo with a note.
     A Share link, an AI assistant's link, an embed and a guide's demo open
     on what they carry, never on the shared project. Before the split the
     Project Scheduler's cache held the project: a page with nothing else
     reads it from there once. */
  var SHARED = 'abt:project:v1', LEGACY = 'abt:save:project-scheduler:v1', sharedT = 0;
  function linkOpen() {
    var h = location.hash || '';
    return document.documentElement.classList.contains('abt-embed') || /^#load(?:[&=?\/]|$)/.test(h) || /(?:^#|&)(?:open|embed|s)=/.test(h) ||
      !!(window.SharedAgent && window.SharedAgent.link);
  }
  function readShared() {
    try { var o = JSON.parse(localStorage.getItem(SHARED) || 'null'); return o && o.p && typeof o.p === 'object' ? o : null; } catch (e) { return null; }
  }
  function writeShared() {
    if (document.documentElement.classList.contains('abt-embed')) return;
    sharedT = Date.now();
    try { localStorage.setItem(SHARED, JSON.stringify({ t: sharedT, from: TOOL, p: P })); } catch (e) {}
  }
  var TOOL_NAME = { 'gantt-chart-maker': 'the Gantt Chart Maker', 'network-diagram-maker': 'the Project Schedule Network Diagram Maker', 's-curve-generator': 'the S-Curve Generator', 'project-scheduler': 'the Project Scheduler' };
  // The shared project, when it is newer than the one on this page.
  function takeShared(why) {
    var o = readShared();
    if (!o || !(o.t > sharedT)) return false;
    var mine = snap(), next = clean(o.p);
    sharedT = o.t;
    if (JSON.stringify(next) === mine) return false;
    if (why === 'open' && P && (P.rows.length || P.res.length)) pushHist(mine);
    P = next;
    sel = P.rows.length ? P.rows[0].id : null;
    document.querySelectorAll('.quick-start-btn.active').forEach(function (b) { b.classList.remove('active'); });
    syncProj();
    refresh(true);
    if (why === 'open' && hist.length && o.from && o.from !== TOOL) note('Opened the project you last worked on in ' + (TOOL_NAME[o.from] || 'another tool') + '. Undo (↶) brings back the one this page had.', 'info');
    return true;
  }

  /* ══ See as: the same project in another tool's view ═══════════════════
     Each chart card carries a See as menu beside its Share menu (a
     [data-see-as] holder in its button cluster). It lists the other views of
     the project: one on this page switches to it; one in another tool is a
     link there (?view=), the project saved first so it opens on arrival. */
  // Named by the chart alone: each name says what it draws.
  var SEE = [
    { v: 'gantt', label: 'Gantt Chart', tool: 'gantt-chart-maker' },
    { v: 'scurve', label: 'S-curve', tool: 's-curve-generator' },
    { v: 'node', label: 'Activity on Node', tool: 'network-diagram-maker' },
    { v: 'arrow', label: 'Activity on Arrow', tool: 'network-diagram-maker' }
  ];
  var SEE_CHEV = '<svg class="share-chev" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
  var seeOpen = null;
  function seeHref(it) { return it.tool === TOOL ? '#' : '../' + it.tool + '/?view=' + it.v; }
  function seeFlush() { try { if (persist) persist.save(); } catch (e) {} writeShared(); }
  function seeClose(refocus) {
    if (!seeOpen) return;
    seeOpen.list.classList.remove('is-open');
    seeOpen.btn.setAttribute('aria-expanded', 'false');
    if (refocus) seeOpen.btn.focus({ preventScroll: true });
    seeOpen = null;
  }
  function seeMount(holder) {
    var card = holder.closest('[data-view]'), here = card ? card.getAttribute('data-view') : '';
    holder.className = 'see-as';
    holder.innerHTML = '<button type="button" class="btn-secondary btn-sm see-toggle" aria-haspopup="menu" aria-expanded="false" title="See this project as another chart" data-no-abbr>' +
      '<span class="see-label">See as</span>' + SEE_CHEV + '</button>';
    var btn = holder.firstChild, list = document.createElement('ul');
    list.className = 'combo-list share-list see-list';
    list.setAttribute('role', 'menu');
    list.setAttribute('data-no-abbr', '');
    list.innerHTML = SEE.filter(function (it) { return it.v !== here; }).map(function (it) {
      // Another tool's view opens in a new tab, so the work on this one stays where it was.
      var away = it.tool !== TOOL;
      return '<li role="none"><a role="menuitem" class="combo-opt share-opt see-opt" data-see="' + it.v + '" href="' + seeHref(it) + '"' + (away ? ' target="_blank" rel="noopener"' : '') + '>' +
        '<span class="combo-text"><span class="combo-main">' + it.label + '</span></span></a></li>';
    }).join('');
    var m = { btn: btn, list: list };
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (seeOpen === m) { seeClose(); return; }
      seeClose();
      if (list.parentNode !== document.body) document.body.appendChild(list);
      list.classList.add('is-open');
      btn.setAttribute('aria-expanded', 'true');
      if (window.SharedDropdown) SharedDropdown.place(btn, list, { minWidth: 180, align: 'end', maxHeight: 340, onAway: function () { seeClose(); } });
      seeOpen = m;
      var first = list.querySelector('.see-opt');
      if (first) first.focus({ preventScroll: true });
    });
    list.addEventListener('click', function (e) {
      var a = e.target.closest('.see-opt');
      if (!a) return;
      var v = a.getAttribute('data-see');
      if (hasView(v)) { e.preventDefault(); seeClose(); setView(v); return; }
      seeFlush();
      seeClose();
    });
    list.addEventListener('keydown', function (e) {
      var opts = Array.prototype.slice.call(list.querySelectorAll('.see-opt')), i = opts.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); seeClose(true); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); var n = opts[(i + (e.key === 'ArrowDown' ? 1 : opts.length - 1)) % opts.length]; if (n) n.focus(); }
      else if (e.key === 'Tab') seeClose();
    });
  }
  function seeWire() {
    document.querySelectorAll('[data-see-as]').forEach(seeMount);
    document.addEventListener('pointerdown', function (e) { if (seeOpen && !seeOpen.list.contains(e.target) && !seeOpen.btn.contains(e.target)) seeClose(); }, true);
    window.addEventListener('resize', function () { seeClose(); });
  }

  /* ══ Start ══════════════════════════════════════════════════════════════ */
  function init() {
    var first = PAGE.preset && Q.keys.indexOf(PAGE.preset) >= 0 ? PAGE.preset : 'house';
    P = typeof PAGE.firstProject === 'function' ? clean(PAGE.firstProject()) : Q.build(first);
    wire();
    seeWire();
    var qs0 = document.querySelector('.quick-start-btn[data-preset="' + first + '"]');
    if (qs0) qs0.classList.add('active');
    var own = false;
    persist = Persist.init(NS, {
      extra: {
        save: function () { return typeof PAGE.extraSave === 'function' ? PAGE.extraSave(P) : P; },
        restore: function (o) {
          var p = typeof PAGE.extraRestore === 'function' ? PAGE.extraRestore(o) : o;
          if (p) { P = clean(p); own = true; }
          document.querySelectorAll('.quick-start-btn.active').forEach(function (b) { b.classList.remove('active'); });
        }
      },
      onRestore: function (saved) {
        if (typeof PAGE.onRestore === 'function') { try { PAGE.onRestore(saved || {}, API); } catch (e) { if (window.console) console.error(e); } }
        syncProj(); refresh(true); setView(view());
      },
      onSave: writeShared
    });
    if (window.SharedShare) {
      // A Share link names its view: one this page does not draw opens in the tool that does.
      SharedShare.state({ save: function () { return persist.snapshot(); }, load: function (blob) {
        var v = blob && blob.__fields && blob.__fields['v:viewSel'];
        var to = v && !hasView(v) && SEE.filter(function (it) { return it.v === v; })[0];
        if (to) { location.replace('../' + to.tool + '/' + location.search + location.hash); return; }
        persist.load(blob);
      }, sync: true });
      ['gantt', 'arrow', 'node'].forEach(function (v) {
        if (has(v + 'Stage')) SharedShare.view(v + 'Stage', { save: function () { return {}; }, load: function () { setView(v); } });
      });
    }
    // An AI assistant's link that names no view opens where the page's links always have (the Gantt Chart
    // Maker: the table, as the Project Scheduler's did), whatever view the reader left the page on.
    if (PAGE.agentView && hasView(PAGE.agentView) && /^#load(?:[&=?\/]|$)/.test(location.hash || '') && !/[#&]viewSel=/.test(location.hash)) $('viewSel').value = PAGE.agentView;
    sel = P.rows.length ? P.rows[0].id : null;
    syncProj();
    refresh(true);
    if (!linkOpen()) {
      if (!takeShared(own ? 'open' : 'first') && !own) {
        // Nothing of this page's own and nothing shared yet: the Project Scheduler's project, from before the split.
        try { var old = JSON.parse(localStorage.getItem(LEGACY) || 'null'); if (old && old.__extra && Array.isArray(old.__extra.rows)) { P = clean(old.__extra); syncProj(); refresh(true); if (qs0) qs0.classList.remove('active'); } } catch (e) {}
      }
    }
    // ?view= (See as, or a link from another tool) opens that view; the address keeps no trace of it.
    var want = /[?&]view=([a-z]+)/.exec(location.search);
    if (want && hasView(want[1])) {
      $('viewSel').value = want[1];
      $('viewSel').dispatchEvent(new Event('change', { bubbles: true }));
      try { history.replaceState(null, '', location.pathname + location.search.replace(/([?&])view=[a-z]+&?/, '$1').replace(/[?&]$/, '') + location.hash); } catch (e) {}
    }
    setView(view());
    syncTools();
    // Back from another tool (the page kept in memory), or its tab changed the project: take that one.
    window.addEventListener('pageshow', function (e) { if (e.persisted && !linkOpen()) takeShared('back'); });
    window.addEventListener('storage', function (e) { if (e.key === SHARED && !linkOpen()) takeShared('back'); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && !linkOpen()) takeShared('back'); });
    if (typeof PAGE.onReady === 'function') PAGE.onReady(API);
  }
  // For the audit, the tour and a page's own view (PS_PAGE.views, onRefresh).
  var API = window.PSApp = {
    tool: TOOL, project: function () { return P; }, schedule: function () { return S; },
    // quiet: a project made from state being opened (the S-curve's old periods), not an edit to undo.
    load: function (p, o) { if (!(o && o.quiet)) pushHist(); P = clean(p); syncProj(); refresh(true); },
    preset: function (k) { loadPreset(k, document.querySelector('.quick-start-btn[data-preset="' + k + '"]')); },
    setView: setView, view: view, views: function () { return VIEWS.slice(); }, gran: gran, refresh: function () { refresh(false); },
    save: function () { if (persist) persist.schedule(); }, persist: function () { return persist; }, note: note, esc: esc,
    weekday: function (d) { return weekday(d); }, spanText: function (n) { return spanText(n, gran()); },
    exportScene: exportScene, svgOf: function (kind) { return D.toSvg(exportScene(kind)); }
  };
  init();
})();
