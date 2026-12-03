/* Project Scheduler: the page.

   One project, held in P and saved by the mini cache (Persist) as it changes:
     { v, name, start, rows:[{ id, lvl, name, start, finish, dur, ms, asg:[{r, q}], col }],
       links:[{ from, to, type, lag }], res:[{ id, name, type, cap, from, to }], nextId }
   Rows, links and resources refer to each other by id, never by WBS code, so
   a code can change (a row indented, moved, deleted) and every link still
   points where it did. Dates are kept as YYYY-MM-DD, durations in days.

   Every edit goes: P changes, the engine schedules it (PSched.schedule), and
   the table, the summary and the open view are drawn from that schedule.  */
(function () {
  'use strict';
  var PS = window.PSched, D = window.PSDraw, F = window.PSFile, Q = window.PSPresets;
  var $ = function (id) { return document.getElementById(id); };
  var NS = 'project-scheduler';

  var P = null;        // the project
  var S = null;        // its schedule
  var AOA = null;      // its arrow network, built when the arrow view is drawn
  var sel = null;      // the id of the selected row
  var hist = [], fut = [];
  var persist = null;
  var gZoom = { day: 1, week: 1, month: 1 }, aZoom = null;

  function blank() { return { v: 1, name: '', start: '', rows: [], links: [], res: [], nextId: 1 }; }
  function newRow(lvl) { return { id: P.nextId++, lvl: lvl || 0, name: '', start: '', finish: '', dur: 1, ms: false, asg: [], col: false }; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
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
        start: r.start ? String(r.start) : '', finish: r.finish ? String(r.finish) : '', dur: dur == null ? null : dur,
        ms: !!r.ms, asg: Array.isArray(r.asg) ? r.asg.filter(function (a) { return a && a.r != null; }).map(function (a) { return { r: +a.r, q: a.q == null || a.q === '' || !isFinite(+a.q) ? null : +a.q }; }) : [],
        col: !!r.col });
    });
    var rids = {};
    (Array.isArray(o.res) ? o.res : []).forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      var id = +r.id;
      if (!isFinite(id) || ids[id] || rids[id]) return;
      rids[id] = 1; max = Math.max(max, id);
      p.res.push({ id: id, name: String(r.name == null ? '' : r.name), type: PS.RES_TYPES[r.type] ? r.type : 'man',
        cap: r.cap == null || r.cap === '' || !isFinite(+r.cap) ? null : +r.cap, from: r.from ? String(r.from) : '', to: r.to ? String(r.to) : '' });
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
    return p;
  }

  /* ── Schedule and draw everything ── */
  function compute() {
    var ps = P.start ? PS.parseDate(P.start) : null;
    S = PS.schedule(P, { projectStart: ps });
    AOA = null;
  }
  var refreshTimer = null;
  function refreshSoon() { clearTimeout(refreshTimer); refreshTimer = setTimeout(function () { refresh(false); }, 140); }
  function refresh(full) {
    clearTimeout(refreshTimer);
    compute();
    if (full) renderSheet(); else updateSheet();
    renderRes();
    renderChecks();
    renderSummary();
    renderAssumes();
    drawView();
    if (persist) persist.schedule();
  }

  /* ══ The sheet ══════════════════════════════════════════════════════════ */
  var FIELDS = ['name', 'start', 'finish', 'dur', 'ms', 'pred', 'succ', 'res'];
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
  function renderSheet() {
    var codes = codeMap(), hide = hiddenRows(), html = '';
    P.rows.forEach(function (r, i) {
      if (hide[i]) return;
      var x = S.rows[i], par = x.isParent;
      html += '<tr data-k="' + i + '" data-id="' + r.id + '">' +
        '<td class="c-num">' + (i + 1) + '</td>' +
        '<td class="c-wbs">' + esc(x.code) + '</td>' +
        '<td class="c-name"><div class="name-cell" style="--lvl:' + x.level + '">' +
          (par ? '<button type="button" class="fold' + (r.col ? ' is-closed' : '') + '" data-act="fold" aria-expanded="' + (!r.col) + '" title="' + (r.col ? 'Show' : 'Hide') + ' the rows under it" aria-label="' + (r.col ? 'Show' : 'Hide') + ' the rows under ' + esc(x.code) + '">▾</button>' : '<span class="fold-gap"></span>') +
          '<input class="cell" data-f="name" value="' + esc(r.name) + '" placeholder="' + (par ? 'Phase name' : 'Task name') + '" aria-label="Task name, row ' + (i + 1) + '" autocomplete="off" spellcheck="false"></div></td>';
      if (par) {
        html += '<td class="c-date"><span class="ro" data-o="ps"></span></td><td class="c-date"><span class="ro" data-o="pf"></span></td>' +
          '<td class="c-dur"><span class="ro num" data-o="pd"></span></td><td class="c-ms"><span class="ro">–</span></td>';
      } else {
        html += '<td class="c-date"><input class="cell date" data-f="start" value="' + esc(dateShown(r.start)) + '" aria-label="Start, row ' + (i + 1) + '" autocomplete="off" spellcheck="false"></td>' +
          '<td class="c-date"><div class="date-wrap"><input class="cell date" data-f="finish" value="' + esc(dateShown(r.finish)) + '" aria-label="Finish, row ' + (i + 1) + '" autocomplete="off" spellcheck="false"><span class="dl-flag" aria-hidden="true"></span></div></td>' +
          '<td class="c-dur"><input class="cell num" data-f="dur" inputmode="decimal" value="' + esc(r.dur == null ? '' : r.dur) + '" aria-label="Duration in days, row ' + (i + 1) + '" autocomplete="off"></td>' +
          '<td class="c-ms"><input type="checkbox" data-f="ms"' + (x.ms ? ' checked' : '') + ' aria-label="Milestone, row ' + (i + 1) + '"></td>';
      }
      html += '<td class="c-link"><input class="cell" data-f="pred" value="' + esc(linkTextFor(r.id, 'pred', codes)) + '" placeholder="" aria-label="Predecessors, row ' + (i + 1) + '" autocomplete="off" spellcheck="false"></td>' +
        '<td class="c-link"><input class="cell" data-f="succ" value="' + esc(linkTextFor(r.id, 'succ', codes)) + '" aria-label="Successors, row ' + (i + 1) + '" autocomplete="off" spellcheck="false"></td>' +
        (par ? '<td class="c-res"><span class="ro">–</span></td>' :
          '<td class="c-res"><input class="cell" data-f="res" value="' + esc(resTextFor(r)) + '" aria-label="Resources, row ' + (i + 1) + '" autocomplete="off" spellcheck="false"></td>') +
        '<td class="c-out c-sep" data-o="es"></td><td class="c-out" data-o="ef"></td><td class="c-out c-float" data-o="tf"></td><td class="c-status" data-o="st"></td>' +
        '</tr>';
    });
    if (!P.rows.length) html = '<tr class="empty-row"><td colspan="14" class="stage-empty">No tasks yet. Pick a Quick Start above, open a file, or press <strong>+ Add task</strong>.</td></tr>';
    $('sheetBody').innerHTML = html;
    updateSheet();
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
      tr.children[1].textContent = x.code;
      var showStart = x.es == null ? null : (x.isParent ? x.es : PS.startShown(x));
      var showFin = x.es == null ? null : (x.isParent ? x.ef - 1 : PS.finishShown(x));
      if (x.isParent) {
        setText(tr, 'ps', PS.fmt(showStart)); setText(tr, 'pf', PS.fmt(showFin)); setText(tr, 'pd', x.D == null ? '' : String(x.D));
      } else {
        var si = tr.querySelector('[data-f="start"]'), fi = tr.querySelector('[data-f="finish"]'), di = tr.querySelector('[data-f="dur"]');
        si.placeholder = showStart == null ? 'Start' : PS.fmt(showStart);
        fi.placeholder = showFin == null ? 'Finish' : PS.fmt(showFin);
        di.placeholder = x.D == null ? 'days' : String(x.D);
        var wrap = fi.parentNode, flag = wrap.querySelector('.dl-flag');
        wrap.classList.toggle('has-dl', x.deadline != null);
        wrap.classList.toggle('is-late', x.late > 0);
        flag.textContent = x.deadline != null ? '⚑' : '';
        var ms = tr.querySelector('[data-f="ms"]');
        if (ms) ms.checked = !!x.ms;
      }
      ['pred', 'succ'].forEach(function (f) {
        var inp = tr.querySelector('[data-f="' + f + '"]');
        if (inp && inp !== active) inp.value = linkTextFor(r.id, f, codes);
      });
      var ri = tr.querySelector('[data-f="res"]');
      if (ri && ri !== active) ri.value = resTextFor(r);
      setText(tr, 'es', showStart == null ? '' : PS.fmt(showStart));
      setText(tr, 'ef', showFin == null ? '' : PS.fmt(showFin));
      setText(tr, 'tf', x.tf == null ? '' : D.inUnit(x.tf, g));
      tr.querySelector('[data-o="st"]').innerHTML = chipsFor(x);
      // Problems on their cells.
      var cells = { name: tr.children[2], start: tr.children[3], finish: tr.children[4], dur: tr.children[5], pred: tr.children[7], res: tr.children[9] };
      Object.keys(cells).forEach(function (c) {
        var td = cells[c], p = probs[i + ':' + c];
        td.classList.toggle('is-err', !!p && p.level === 'error');
        td.classList.toggle('is-warn', !!p && p.level !== 'error');
        if (p) td.setAttribute('data-tip', p.msg); else td.removeAttribute('data-tip');
      });
    });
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
  function rowOf(el) { var tr = el.closest('tr[data-k]'); return tr ? +tr.getAttribute('data-k') : -1; }
  function projYear() {
    var d = P.start ? PS.parseDate(P.start) : (S && S.start != null ? S.start : null);
    return d == null ? undefined : PS.ymd(d).y;
  }
  function readDateInput(v) {
    v = String(v || '').trim();
    if (!v) return '';
    var d = PS.parseDate(v, { year: projYear() });
    return d == null ? v : PS.iso(d);
  }
  function onSheetInput(e) {
    var t = e.target, f = t.getAttribute('data-f'), k = rowOf(t);
    if (k < 0 || !f) return;
    var r = P.rows[k];
    if (f === 'name') { r.name = t.value; refreshSoon(); return; }
    if (f === 'start' || f === 'finish') { r[f] = readDateInput(t.value); refreshSoon(); return; }
    if (f === 'dur') {
      var v = t.value.trim();
      if (!v) r.dur = null;
      else { var d = PS.parseDays(v); r.dur = d == null || isNaN(d) ? v : d; }
      if (r.dur === 0) r.ms = true;
      else if (typeof r.dur === 'number' && r.dur > 0 && r.ms) r.ms = false;
      refreshSoon();
    }
  }
  function onSheetChange(e) {
    var t = e.target, f = t.getAttribute('data-f'), k = rowOf(t);
    if (k < 0 || !f) return;
    var r = P.rows[k];
    if (f === 'ms') {
      r.ms = t.checked;
      if (t.checked) r.dur = 0;
      else if (r.dur === 0 || r.dur == null) r.dur = 1;
      var di = t.closest('tr').querySelector('[data-f="dur"]');
      if (di) di.value = r.dur == null ? '' : r.dur;
      refresh(false);
      return;
    }
    if (f === 'pred' || f === 'succ') { commitLinks(k, f, t.value, t); return; }
    if (f === 'res') { commitRes(k, t.value, t); return; }
    if (f === 'start' || f === 'finish') {
      r[f] = readDateInput(t.value);
      t.value = dateShown(r[f]);
      refresh(false);
    }
  }
  var noteTimer = null;
  function note(msg, kind) {
    var el = $('sheetNote');
    if (!el) return;
    el.textContent = msg;
    el.className = 'sheet-note ' + (kind || 'bad');
    el.hidden = !msg;
    clearTimeout(noteTimer);
    if (msg) noteTimer = setTimeout(function () { el.hidden = true; }, 9000);
  }
  function commitLinks(k, dir, text, input) {
    var r = P.rows[k], codes = codeMap(), byCode = {};
    P.rows.forEach(function (row, i) { byCode[S.rows[i].code] = row.id; });
    var parsed = PS.parseLinkText(text), fresh = [], bad = [];
    parsed.errors.forEach(function (m) { bad.push(m); });
    parsed.links.forEach(function (L) {
      var other = byCode[L.code];
      if (!other) { bad.push('There is no row ' + L.code + '.'); return; }
      if (other === r.id) { bad.push('A row cannot be linked to itself.'); return; }
      var link = dir === 'pred' ? { from: other, to: r.id, type: L.type, lag: L.lag } : { from: r.id, to: other, type: L.type, lag: L.lag };
      if (!fresh.some(function (x) { return x.from === link.from && x.to === link.to; })) fresh.push(link);
    });
    var label = dir === 'pred' ? 'Predecessors' : 'Successors';
    if (bad.length) {
      note('Row ' + codes[r.id] + ', ' + label + ' not changed: ' + bad.join(' '));
      input.value = linkTextFor(r.id, dir, codes);
      return;
    }
    // Keep the other direction's links, drop this row's old ones, add the new.
    var keep = P.links.filter(function (L) {
      if (dir === 'pred' ? L.to !== r.id : L.from !== r.id) return !fresh.some(function (x) { return x.from === L.from && x.to === L.to; });
      return false;
    });
    var cand = keep.concat(fresh);
    var loop = PS.loopWith({ rows: P.rows, links: cand }, null);
    if (loop) {
      note('Row ' + codes[r.id] + ', ' + label + ' not changed: that would make a loop (' + loop.join(' → ') + '). A task cannot end up waiting for itself.');
      input.value = linkTextFor(r.id, dir, codes);
      return;
    }
    P.links = cand;
    note('');
    refresh(false);
    input.value = linkTextFor(r.id, dir, codeMap());
  }
  function commitRes(k, text, input) {
    var r = P.rows[k], pa = PS.parseAssignText(text);
    if (pa.errors.length) { note('Row ' + S.rows[k].code + ', Resources not changed: ' + pa.errors.join(' ')); input.value = resTextFor(r); return; }
    var added = [];
    r.asg = pa.items.map(function (it) {
      var res = null;
      P.res.forEach(function (x) { if (!res && x.name.toLowerCase() === it.name.toLowerCase()) res = x; });
      if (!res) { res = { id: P.nextId++, name: it.name, type: 'man', cap: null, from: '', to: '' }; P.res.push(res); added.push(it.name); }
      return { r: res.id, q: it.q };
    });
    if (added.length) note(added.join(', ') + (added.length > 1 ? ' were' : ' was') + ' added to Resources as a person (Man). Set its type and capacity there.', 'info');
    else note('');
    refresh(false);
    input.value = resTextFor(r);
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
  // Moving off a link or resource cell by keyboard commits it first.
  function commitFocused(t) {
    if (focusVal != null && t.value !== focusVal && /^(pred|succ|res|start|finish)$/.test(t.getAttribute('data-f'))) {
      t.dispatchEvent(new Event('change', { bubbles: true }));
      focusVal = t.value;
    }
  }

  /* ── Pasting a block from a spreadsheet ── */
  function onSheetPaste(e) {
    var t = e.target, f = t.getAttribute && t.getAttribute('data-f');
    if (!f) return;
    var text = (e.clipboardData || window.clipboardData).getData('text');
    if (!/[\t\n]/.test(text.replace(/\r?\n$/, ''))) return;
    e.preventDefault();
    var grid = text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map(function (l) { return l.split('\t'); });
    var k = rowOf(t), c0 = FIELDS.indexOf(f);
    if (k < 0 || c0 < 0) return;
    pushHist();
    var lvl = S.rows[k].level, linkJobs = [];
    grid.forEach(function (cells, ri) {
      var i = k + ri;
      if (i >= P.rows.length) { P.rows.push(newRow(lvl)); P.rows[P.rows.length - 1].dur = null; }
      var r = P.rows[i];
      cells.forEach(function (v, ci) {
        var fld = FIELDS[c0 + ci];
        if (!fld) return;
        v = String(v).trim();
        if (fld === 'name') r.name = v;
        else if (fld === 'start' || fld === 'finish') r[fld] = readDateInput(v);
        else if (fld === 'dur') { var d = PS.parseDays(v); r.dur = !v ? null : d == null || isNaN(d) ? v : d; if (r.dur === 0) r.ms = true; }
        else if (fld === 'ms') { r.ms = /^(yes|y|true|1|x|✓)$/i.test(v); if (r.ms) r.dur = 0; }
        else if (fld === 'pred' || fld === 'succ') linkJobs.push({ id: r.id, dir: fld, text: v });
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
    refresh(true);
    note('Pasted ' + grid.length + ' row' + (grid.length > 1 ? 's' : '') + '.' + (skipped ? ' ' + skipped + ' link' + (skipped > 1 ? 's' : '') + ' could not be read or would loop, so ' + (skipped > 1 ? 'they were' : 'it was') + ' left out.' : ''), skipped ? 'bad' : 'info');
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
          '<td class="r-cap"><input class="cell num" data-rf="cap" inputmode="decimal" value="' + esc(r.cap == null ? '' : r.cap) + '" placeholder="No limit" aria-label="Capacity of resource ' + (i + 1) + '" autocomplete="off"></td>' +
          '<td class="r-date"><input class="cell date" data-rf="from" value="' + esc(dateShown(r.from)) + '" placeholder="Any time" aria-label="Available from, resource ' + (i + 1) + '" autocomplete="off"></td>' +
          '<td class="r-date"><input class="cell date" data-rf="to" value="' + esc(dateShown(r.to)) + '" placeholder="Any time" aria-label="Available to, resource ' + (i + 1) + '" autocomplete="off"></td>' +
          '<td class="r-out" data-o="peak"></td><td class="r-status" data-o="st"></td>' +
          '<td class="r-del">' + SharedIcon.button('trash', 'Delete resource ' + (r.name || i + 1), '', 'data-act="delres"') + '</td></tr>';
      }).join('');
    }
    Array.prototype.forEach.call(body.children, function (tr, i) {
      var info = S.res[i];
      if (!info) return;
      var peak = info.type === 'money' ? PS.roundNice(info.total) : PS.roundNice(info.peak);
      tr.querySelector('[data-o="peak"]').textContent = info.uses.length ? peak + (info.type === 'money' ? '' : ' a day') : '–';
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
    else if (f === 'from' || f === 'to') { r[f] = readDateInput(t.value); refreshSoon(); }
    else if (f === 'type') { pushHist(); r.type = t.value; refresh(false); }
  }
  function onResChange(e) {
    var t = e.target, f = t.getAttribute('data-rf');
    if (!f) return;
    var r = resById(+t.closest('tr[data-id]').getAttribute('data-id'));
    if (f === 'from' || f === 'to') { r[f] = readDateInput(t.value); t.value = dateShown(r[f]); refresh(false); }
    if (f === 'cap') { var n = PS.parseAmount(t.value.trim()); if (t.value.trim() && (n == null || isNaN(n))) { note('Capacity must be a number, such as 3 or 25000.'); t.value = r.cap == null ? '' : r.cap; } }
  }
  function refreshResNames() {
    Array.prototype.forEach.call($('sheetBody').querySelectorAll('[data-f="res"]'), function (inp) {
      if (inp === document.activeElement) return;
      var k = rowOf(inp);
      if (k >= 0) inp.value = resTextFor(P.rows[k]);
    });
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
    note((r && r.name ? r.name : 'The resource') + ' was deleted and taken off every task. Undo (↶) puts it back.', 'info');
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
    var f = { name: 'name', start: 'start', finish: 'finish', dur: 'dur', pred: 'pred', res: 'res' }[it.col] || 'name';
    focusCell(P.rows[it.row].id, f);
  }
  function spanText(days, g) {
    var v = D.inUnit(days, g);
    return v + ' ' + D.unitWord(g, +v === 1 ? 1 : 2);
  }
  function renderSummary() {
    var g = gran(), has = S.acts.length > 0;
    function set(id, v, sub) { $(id).textContent = v; if (sub != null) $(id + 'Sub').textContent = sub; }
    if (!has) {
      ['mStart', 'mFinish', 'mSpan', 'mCrit', 'mLate', 'mRes'].forEach(function (id) { set(id, '–', ''); $(id).parentNode.classList.remove('is-bad', 'is-crit'); });
      SharedVerdict.set('verdict', { tone: '', title: 'Add your first task to see the schedule.', body: 'Pick a Quick Start, open an Excel file, or type tasks into the table above.' });
      $('tbSummary').innerHTML = '';
      return;
    }
    var fin = S.finish - 1;
    set('mStart', PS.fmt(S.start), PS.ymd(S.start) ? weekday(S.start) : '');
    set('mFinish', PS.fmt(fin), weekday(fin));
    set('mSpan', spanText(S.span, g), g === 'day' ? 'calendar days' : S.span + ' calendar days');
    set('mCrit', S.counts.critical + ' of ' + S.counts.activities, critNames());
    set('mLate', String(S.counts.late), S.counts.late ? 'worst ' + S.counts.lateDays + ' day' + (S.counts.lateDays === 1 ? '' : 's') + ' late' : deadlineCount() ? 'all deadlines met' : 'no deadlines set');
    set('mRes', String(S.counts.conflicts), S.res.length ? S.res.length + ' resource' + (S.res.length === 1 ? '' : 's') : 'no resources');
    $('mCrit').parentNode.classList.toggle('is-crit', S.counts.critical > 0);
    $('mLate').parentNode.classList.toggle('is-bad', S.counts.late > 0);
    $('mRes').parentNode.classList.toggle('is-bad', S.counts.conflicts > 0);
    var errs = S.problems.filter(function (p) { return p.level === 'error'; }).length;
    var title = 'Finishes on ' + PS.fmt(fin) + ', ' + spanText(S.span, g) + ' after it starts.';
    var bits = [];
    if (S.counts.late) bits.push(S.counts.late + ' deadline' + (S.counts.late === 1 ? ' is' : 's are') + ' missed, by up to ' + S.counts.lateDays + ' day' + (S.counts.lateDays === 1 ? '' : 's'));
    if (S.counts.conflicts) bits.push(S.counts.conflicts + ' resource conflict' + (S.counts.conflicts === 1 ? '' : 's'));
    if (errs) bits.push(errs + ' entr' + (errs === 1 ? 'y needs' : 'ies need') + ' fixing (see Checks under the table)');
    var path = critPath();
    var body = (path ? 'Critical path: ' + path + '. ' : '') + (bits.length ? capital(bits.join(', ')) + '.' : 'Every deadline is met and no resource is over its limit.');
    SharedVerdict.set('verdict', { tone: bits.length ? 'warn' : 'good', title: title, body: body });
    $('tbSummary').innerHTML = 'Finish <strong>' + esc(PS.fmt(fin)) + '</strong> · <strong>' + esc(spanText(S.span, g)) + '</strong> · ' + S.counts.critical + ' critical' +
      (S.counts.late ? ' · <span class="bad">' + S.counts.late + ' late</span>' : '') + (S.counts.conflicts ? ' · <span class="bad">' + S.counts.conflicts + ' conflict' + (S.counts.conflicts > 1 ? 's' : '') + '</span>' : '');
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
    if (deadlineCount()) L.push('A Finish entered beside a Duration is a <strong>deadline</strong>: the schedule may run past it, and the backward pass counts back from it, so a missed deadline shows as negative float.');
    if (S.res.length) L.push('Resources are checked, not levelled: a task never moves to free up a resource. Man and Machine count units a day while a task runs; Money spreads each cost evenly over its task.');
    if (g !== 'day') L.push('Shown in <strong>' + (g === 'week' ? 'weeks of 7 days' : 'months of 30.44 days on average') + '</strong>. Dates and durations are still kept in days.');
    L.push('Nothing leaves your browser: the project is kept in this browser’s storage and in the files you download.');
    $('assumptions').innerHTML = L.map(function (s) { return '<li>' + s + '</li>'; }).join('');
  }

  /* ══ The views ══════════════════════════════════════════════════════════ */
  function setView(v) {
    if ($('viewSel').value !== v) $('viewSel').value = v;
    ['table', 'gantt', 'arrow'].forEach(function (k) { $(k + 'Card').hidden = k !== v; });
    drawView();
  }
  function drawView() {
    var v = view();
    if (v === 'gantt') drawGantt();
    else if (v === 'arrow') drawArrow();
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
      ($('gLinks').checked ? 1 : 0) + ($('gFloat').checked ? 1 : 0) + ($('aCodes').checked ? 1 : 0) + ':' + document.body.classList.contains('light') + ':' + P.rows.length + ':' + P.links.length;
  }
  var lastG = null;
  function drawGantt() {
    var host = $('ganttStage'), scroll = $('ganttScroll');
    if (!S.acts.length) { host.innerHTML = '<div class="stage-empty">Add tasks in the Table view to draw the Gantt chart.</div>'; host.setAttribute('data-share-sig', ''); lastG = null; return; }
    var C = D.palette(), g = gran();
    var w = scroll.clientWidth || 900, labelW = w < 640 ? 170 : 290;
    var ppd = D.fitPpd(S, P, g, Math.max(200, w - labelW - 4)) * gZoom[g];
    var rgDays = Math.max(1, (S.finish - S.start) + 60);
    if (rgDays * ppd > 60000) ppd = 60000 / rgDays;
    lastG = D.gantt(S, P, { gran: g, ppd: ppd, labelW: labelW, links: $('gLinks').checked, float: $('gFloat').checked, page: true, tags: tags() }, C);
    host.innerHTML = D.toSvg(lastG.scene, { page: true, layers: true, id: 'ganttSvg', role: 'Gantt chart of ' + (P.name || 'the project') });
    host.setAttribute('data-share-sig', sig('g'));
    stick();
    legend('ganttLegend', ganttKey(C, false));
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
    var k = [{ kind: 'bar', color: C['line-a'], label: 'Activity' }, { kind: 'bar', color: C.gold, label: 'Critical' },
             { kind: 'diamond', color: C['line-a'], label: 'Milestone' }];
    if (S.rows.some(function (x) { return x.isParent; })) k.push({ kind: 'line', color: C.text, sw: 5, label: 'Phase' });
    if ($('gFloat').checked && S.acts.some(function (a) { return S.rows[a].tf > 0; })) k.push({ kind: 'line', color: C['chart-text'], label: 'Total float' });
    if (deadlineCount()) k.push({ kind: 'flag', color: C.text, label: 'Deadline' });
    if (S.counts.late) k.push({ kind: 'bar', color: C.negative, label: 'Past deadline' });
    if (S.acts.some(function (a) { return S.rows[a].over.length; })) k.push({ kind: 'ring', color: C.negative, label: 'Resource conflict' });
    return k;
  }
  function arrowKey(C) {
    var k = [{ kind: 'line', color: C['line-a'], sw: 1.8, label: 'Activity' }, { kind: 'line', color: C.gold, sw: 2.4, label: 'Critical' },
             { kind: 'line', color: C['chart-text'], dash: '5 4', label: 'Dummy or link' }, { kind: 'ring', color: C['chart-text'], label: 'Event: number, earliest | latest' }];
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
      return '<span><svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">' + s + '</svg>' + esc(it.label) + '</span>';
    }).join('');
  }
  function ganttHover(k) {
    var box = $('ganttHover');
    if (k == null || !S.rows[k]) { box.innerHTML = defaultHover('gantt'); return; }
    box.innerHTML = describe(k);
  }
  function describe(k) {
    var x = S.rows[k], g = gran();
    var st = x.isParent ? x.es : PS.startShown(x), fn = x.isParent ? x.ef - 1 : PS.finishShown(x);
    var s = '<strong>' + esc(x.code + ' ' + (x.name || '(no name)')) + '</strong> · ';
    if (x.D === 0 && !x.isParent) s += 'milestone on <span class="mono">' + esc(PS.fmt(st)) + '</span>';
    else s += '<span class="mono">' + esc(PS.fmt(st)) + '</span> to <span class="mono">' + esc(PS.fmt(fn)) + '</span> · ' + esc(spanText(x.D, g));
    s += ' · total float <span class="mono">' + esc(D.inUnit(x.tf, g) + ' ' + D.unitShort(g)) + '</span>';
    if (!x.isParent && x.ff != null) s += ', free float <span class="mono">' + esc(D.inUnit(x.ff, g) + ' ' + D.unitShort(g)) + '</span>';
    if (x.critical) s += ' · <span class="crit">critical</span>';
    if (x.deadline != null) s += ' · deadline <span class="mono">' + esc(PS.fmt(x.deadline)) + '</span>' + (x.late ? ' <span class="bad">(' + x.late + ' d late)</span>' : ' (met)');
    if (x.over && x.over.length) s += ' · <span class="bad">' + esc(x.over.map(function (o) { return o.name + ' ' + o.why.join(', '); }).join('; ')) + '</span>';
    return s;
  }
  function defaultHover(v) {
    if (!S.acts.length) return '';
    return v === 'gantt' ? 'Point at a bar for its dates and float. The critical path is in gold.'
      : 'Point at an arrow or an event for its times. Each event shows its number, then its earliest and latest time in ' + D.unitWord(gran(), 2) + ' from the start.';
  }

  function arrowFitZoom(R) {
    var w = $('arrowScroll').clientWidth || 900;
    var z = (w - 4) / R.scene.w;
    return Math.max(0.75, Math.min(1, z));
  }
  function drawArrow() {
    var host = $('arrowStage');
    if (!S.acts.length) { host.innerHTML = '<div class="stage-empty">Add tasks in the Table view to draw the arrow diagram.</div>'; host.setAttribute('data-share-sig', ''); return; }
    var C = D.palette();
    if (!AOA) AOA = PS.aoa(S);
    var R = D.arrow(AOA, S, P, { gran: gran(), page: true, codes: $('aCodes').checked }, C);
    var z = aZoom == null ? arrowFitZoom(R) : aZoom;
    host.innerHTML = D.toSvg(R.scene, { page: true, id: 'arrowSvg', width: R.scene.w * z, height: R.scene.h * z, role: 'Arrow diagram of ' + (P.name || 'the project') });
    host.setAttribute('data-share-sig', sig('a') + ':' + AOA.nodes.length + ':' + AOA.arrows.length);
    legend('arrowLegend', arrowKey(C));
  }
  function arrowHover(t) {
    var box = $('arrowHover');
    var el = t && t.closest ? t.closest('[data-k]') : null;
    if (!el) { box.innerHTML = defaultHover('arrow'); return; }
    var k = el.getAttribute('data-k'), g = gran();
    if (/^n\d+$/.test(k)) {
      var num = +k.slice(1), N = AOA && AOA.nodes.filter(function (n) { return n.num === num; })[0];
      if (!N) return;
      box.innerHTML = '<strong>Event ' + num + '</strong> · earliest <span class="mono">' + esc(D.inUnit(N.eet, g) + ' ' + D.unitShort(g)) + '</span> (' + esc(PS.fmt(S.p0 + N.eet)) + ')' +
        ' · latest <span class="mono">' + esc(D.inUnit(N.let, g) + ' ' + D.unitShort(g)) + '</span> (' + esc(PS.fmt(S.p0 + N.let)) + ')' + (N.critical ? ' · <span class="crit">critical</span>' : ' · slack <span class="mono">' + esc(D.inUnit(N.let - N.eet, g) + ' ' + D.unitShort(g)) + '</span>');
      return;
    }
    box.innerHTML = describe(+k);
  }

  /* ── Exports ── */
  function exportScene(kind) {
    var C = D.palette(), g = gran(), title, sub, body, key;
    var span = spanText(S.span, g);
    sub = PS.fmt(S.start) + ' to ' + PS.fmt(S.finish - 1) + ' · ' + span + ' · critical path in gold';
    if (kind === 'gantt') {
      var ppd = D.fitPpd(S, P, g, 940 - 290 - 44);
      body = D.gantt(S, P, { gran: g, ppd: ppd, labelW: 290, links: $('gLinks').checked, float: $('gFloat').checked, page: false, tags: tags() }, C).scene;
      title = (P.name || 'Project') + ': Gantt chart';
      key = ganttKey(C, true);
    } else {
      if (!AOA) AOA = PS.aoa(S);
      body = D.arrow(AOA, S, P, { gran: g, page: false, codes: $('aCodes').checked }, C).scene;
      title = (P.name || 'Project') + ': arrow diagram';
      sub = 'Events show their number, then earliest | latest time in ' + D.unitWord(g, 2) + ' from ' + PS.fmt(S.p0) + ' · critical path in gold';
      key = arrowKey(C).slice(0, 3);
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
    if (document.activeElement !== $('projStart')) $('projStart').value = P.start ? dateShown(P.start) : '';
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
  function wire() {
    // The toolbar's switches keep their compact size (SharedSegFit would stretch one alone in its group).
    [['viewSel', 'View'], ['scaleSel', 'Time scale']].forEach(function (p) {
      var seg = SharedSeg.fromSelect($(p[0]), { labelOf: function (o) { return o.textContent; }, ariaLabel: p[1], className: 'ps-seg' });
      if (seg) seg.group.setAttribute('data-seg-fit', 'off');
    });
    $('viewSel').addEventListener('change', function () { setView(view()); });
    $('scaleSel').addEventListener('change', function () { refresh(false); });

    var body = $('sheetBody');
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
    body.addEventListener('focusout', function (e) {
      var t = e.target, f = t.getAttribute('data-f');
      if (!f) return;
      if (focusSnap && snap() !== focusSnap) pushHist(focusSnap);
      focusSnap = null; focusVal = null;
      if (f === 'dur' && S) {
        var k = rowOf(t);
        if (k >= 0) { var r = P.rows[k]; if (typeof r.dur === 'number') t.value = r.dur; }
      }
    });
    body.addEventListener('click', function (e) {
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
      if (t && (t.tagName === 'INPUT' && t.type !== 'checkbox' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
    });

    var rb = $('resBody');
    rb.addEventListener('input', onResInput);
    rb.addEventListener('change', function (e) { if (e.target.getAttribute('data-rf') === 'type') onResInput(e); else onResChange(e); });
    rb.addEventListener('focusin', function () { focusSnap = snap(); });
    rb.addEventListener('focusout', function () { if (focusSnap && snap() !== focusSnap) pushHist(focusSnap); focusSnap = null; });
    rb.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act="delres"]');
      if (b) delRes(+b.closest('tr[data-id]').getAttribute('data-id'));
    });
    $('addResBtn').addEventListener('click', addRes);
    $('checkList').addEventListener('click', onCheckClick);

    $('projName').addEventListener('input', function () { P.name = $('projName').value; if (persist) persist.schedule(); });
    $('projName').addEventListener('focus', function () { focusSnap = snap(); });
    $('projName').addEventListener('blur', function () { if (focusSnap && snap() !== focusSnap) pushHist(focusSnap); focusSnap = null; drawView(); });
    $('projStart').addEventListener('focus', function () { focusSnap = snap(); });
    $('projStart').addEventListener('input', function () { P.start = readDateInput($('projStart').value); refreshSoon(); });
    $('projStart').addEventListener('change', function () {
      var v = $('projStart').value.trim();
      P.start = readDateInput(v);
      if (v && PS.parseDate(P.start) == null) note('Project start "' + v + '" is not a date. Write it as 2027-03-04 or 4 Mar 2027.');
      else $('projStart').value = P.start ? dateShown(P.start) : '';
      if (focusSnap && snap() !== focusSnap) pushHist(focusSnap);
      focusSnap = null;
      refresh(false);
    });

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
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('workspace').classList.contains('is-full') && !(e.target && e.target.getAttribute && e.target.getAttribute('data-f'))) setFull(false); });

    // Gantt.
    $('ganttScroll').addEventListener('scroll', stick, { passive: true });
    $('gLinks').addEventListener('change', drawGantt);
    $('gFloat').addEventListener('change', drawGantt);
    function zoomG(f) {
      var g = gran(), sc = $('ganttScroll'), mid = (sc.scrollLeft + sc.clientWidth / 2 - (lastG ? lastG.labelW : 0)) / (lastG ? lastG.ppd : 1);
      gZoom[g] = Math.max(0.2, Math.min(10, gZoom[g] * f));
      drawGantt();
      if (lastG) sc.scrollLeft = Math.max(0, mid * lastG.ppd + lastG.labelW - sc.clientWidth / 2);
      stick();
    }
    $('gZoomIn').addEventListener('click', function () { zoomG(1.4); });
    $('gZoomOut').addEventListener('click', function () { zoomG(1 / 1.4); });
    $('ganttResetBtn').addEventListener('click', function () { gZoom[gran()] = 1; drawGantt(); $('ganttScroll').scrollLeft = 0; $('ganttScroll').scrollTop = 0; stick(); });
    $('ganttStage').addEventListener('mousemove', function (e) {
      var el = e.target.closest && e.target.closest('[data-k]');
      ganttHover(el ? +el.getAttribute('data-k') : null);
    });
    $('ganttStage').addEventListener('mouseleave', function () { ganttHover(null); });
    $('ganttStage').addEventListener('click', function (e) {
      var el = e.target.closest && e.target.closest('[data-k]');
      if (el) ganttHover(+el.getAttribute('data-k'));
    });
    $('ganttSvgBtn').addEventListener('click', function () { exportSvg('gantt'); });
    $('ganttPngBtn').addEventListener('click', function () { exportPng('gantt'); });
    $('ganttCopyBtn').addEventListener('click', function () { var b = this; SharedShare.copyImage(function () { return D.toPngBlob(exportScene('gantt')); }, b); });

    // Arrow.
    $('aCodes').addEventListener('change', drawArrow);
    function zoomA(f) {
      var svg = $('arrowSvg');
      var base = aZoom == null ? (svg ? (+svg.getAttribute('width') / +svg.viewBox.baseVal.width) : 1) : aZoom;
      aZoom = Math.max(0.25, Math.min(3, base * f));
      drawArrow();
    }
    $('aZoomIn').addEventListener('click', function () { zoomA(1.25); });
    $('aZoomOut').addEventListener('click', function () { zoomA(0.8); });
    $('arrowResetBtn').addEventListener('click', function () { aZoom = null; drawArrow(); $('arrowScroll').scrollLeft = 0; $('arrowScroll').scrollTop = 0; });
    $('arrowStage').addEventListener('mousemove', function (e) { arrowHover(e.target); });
    $('arrowStage').addEventListener('mouseleave', function () { arrowHover(null); });
    $('arrowStage').addEventListener('click', function (e) { arrowHover(e.target); });
    $('arrowSvgBtn').addEventListener('click', function () { exportSvg('arrow'); });
    $('arrowPngBtn').addEventListener('click', function () { exportPng('arrow'); });
    $('arrowCopyBtn').addEventListener('click', function () { var b = this; SharedShare.copyImage(function () { return D.toPngBlob(exportScene('arrow')); }, b); });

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
       tasks      the task table, a row each   WBS:Task name:Duration:Predecessors:Start:Finish:Resources;...
       resources  the resources table          Name:Type:Capacity:Available from:Available to;...
       json       the whole project, as the tool saves it (P)
       dur.<WBS>  one task's duration in days, over the tasks in hand    dur.1.2=42

     tasks and resources are read the way an opened workbook is (PSFile.fromTables),
     so a link and an Excel file take the same rules and report the same problems.
     tasks replaces the rows whole; resources replaces the resources list. A
     value that cannot be read is reported and marked in the table, as an opened
     file's is, and nothing here throws. The keys only record what they were
     given and patch() applies them together, so their order does not matter. */
  var AGENT_MAX = { tasks: 400, resources: 60, dur: 3650 };
  var ACT_HEAD = ['WBS', 'Task name', 'Duration (days)', 'Predecessors', 'Start', 'Finish', 'Resources', 'Milestone'];
  var RES_HEAD = ['Resource', 'Type', 'Capacity', 'Available from', 'Available to'];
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
      return [ol.code[i], r.name, r.dur == null ? '' : r.dur, pred, r.start, r.finish, asg, r.ms ? 'Yes' : ''];
    });
  }
  function agentResOf(list) {
    return list.map(function (r) { return [r.name, PS.RES_TYPES[r.type] || 'Man', r.cap == null ? '' : r.cap, r.from, r.to]; });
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
    var all = p.res.map(function (r) { return r.name + ' (' + (PS.RES_TYPES[r.type] || 'Man') + (r.cap != null ? ', ' + r.cap : '') + ')'; });
    return all.length > 8 ? all.slice(0, 8).join(', ') + ' and ' + (all.length - 8) + ' more' : all.join(', ');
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
    Object.keys(blank()).forEach(function (k) { extra[k] = p[k]; });
    return { value: agentTasksText(p) + '; resources: ' + agentResText(p) };
  }

  // Last, once json is in: the tables, then the name and the start over them.
  function agentPatch(extra, api) {
    var job = agentJob;
    agentJob = null;
    if (!job) return;
    var p = clean(extra);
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
          if (parts.length > 7) { api.error('tasks row ' + (i + 1) + ' has ' + parts.length + ' fields and a row has at most 7 (WBS, Task name, Duration, Predecessors, Start, Finish, Resources), so it was skipped. A name may not hold : or ;'); return; }
          var c = parts.concat(['', '', '', '', '', '', '']);
          act.push([c[0], agentLine(c[1], 120), c[2], agentLinks(c[3]), c[4], c[5], c[6], '']);
        });
      } else act = agentTasksOf(p);
      if (resIn) {
        res = [];
        resIn.forEach(function (parts, i) {
          if (parts.length > 5) { api.error('resources row ' + (i + 1) + ' has ' + parts.length + ' fields and a row has at most 5 (Name, Type, Capacity, Available from, Available to), so it was skipped'); return; }
          var c = parts.concat(['', '', '', '', '']);
          res.push([agentLine(c[0], 80), c[1], c[2], c[3], c[4]]);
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
        try { out = F.fromTables([ACT_HEAD].concat(act), [RES_HEAD].concat(res), null, ''); }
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
      j.res.value = used === 0 ? '0 days (a milestone)' : plural(used, 'day');
    });
    if (job.name) {
      p.name = agentLine(agentDecode(job.name.raw), 80);
      job.name.res.value = p.name || '(none)';
    }
    if (job.start) {
      var s = agentDecode(job.start.raw), d = s ? PS.parseDate(s) : null;
      if (s && d == null) { api.error('start "' + agentLine(s, 30) + '" is not a date. Write it as 2027-03-04'); job.start.res.value = p.start ? PS.fmt(PS.parseDate(p.start)) + ' (kept)' : 'blank: the earliest Start in the table'; }
      else { p.start = d == null ? '' : PS.iso(d); job.start.res.value = d == null ? 'blank: the earliest Start in the table' : PS.fmt(d); }
    }
    Object.keys(blank()).forEach(function (k) { extra[k] = p[k]; });
  }
  function agentDescribe(key) {
    var d = { name: ['Project name', 'projName'], start: ['Project start', 'projStart'], tasks: ['Tasks', 'sheetBody'],
      resources: ['Resources', 'resBody'], json: ['Project', 'sheetBody'] };
    return agentOwn(d, key) ? { label: d[key][0], el: $(d[key][1]) } : null;
  }
  if (window.SharedAgent) SharedAgent.register({
    tool: 'project-scheduler',
    compact: { name: agentDefer('name'), start: agentDefer('start'), tasks: agentDefer('tasks'), resources: agentDefer('resources') },
    family: { 'dur.': agentDurKey },
    json: agentJson,
    patch: agentPatch,
    describe: agentDescribe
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
    preset: function (key) {
      var p0 = Q.build(key);
      if (!p0) return null;
      var p = clean(p0), sx = PS.schedule(p, { projectStart: p.start ? PS.parseDate(p.start) : null });
      var cell = function (v) { return String(v == null ? '' : v); };
      var tasks = agentTasksOf(p).map(function (r) { return [r[0], r[1], cell(r[2]), r[3], r[4], r[5], r[6]].join(':').replace(/:+$/, ''); }).join(';');
      var resources = agentResOf(p.res).map(function (r) { return r.map(cell).join(':').replace(/:+$/, ''); }).join(';');
      return { name: p.name, start: p.start, tasks: tasks, resources: resources, rows: p.rows.length, links: p.links.length, res: p.res.length,
        finish: sx.acts.length ? PS.iso(sx.finish - 1) : '' };
    }
  };

  /* ══ Start ══════════════════════════════════════════════════════════════ */
  function init() {
    P = Q.build('house');
    wire();
    document.querySelector('.quick-start-btn[data-preset="house"]').classList.add('active');
    persist = Persist.init(NS, {
      extra: { save: function () { return P; }, restore: function (o) { P = clean(o); document.querySelectorAll('.quick-start-btn.active').forEach(function (b) { b.classList.remove('active'); }); } },
      onRestore: function () { syncProj(); refresh(true); setView(view()); }
    });
    if (window.SharedShare) {
      SharedShare.state({ save: function () { return persist.snapshot(); }, load: function (blob) { persist.load(blob); }, sync: true });
      SharedShare.view('ganttStage', { save: function () { return {}; }, load: function () { setView('gantt'); } });
      SharedShare.view('arrowStage', { save: function () { return {}; }, load: function () { setView('arrow'); } });
    }
    sel = P.rows.length ? P.rows[0].id : null;
    syncProj();
    refresh(true);
    setView(view());
    syncTools();
  }
  init();

  // For the audit and the tour.
  window.PSApp = {
    project: function () { return P; }, schedule: function () { return S; },
    load: function (p) { pushHist(); P = clean(p); syncProj(); refresh(true); },
    preset: function (k) { loadPreset(k, document.querySelector('.quick-start-btn[data-preset="' + k + '"]')); },
    setView: setView, exportScene: exportScene, svgOf: function (kind) { return D.toSvg(exportScene(kind)); }
  };
})();
