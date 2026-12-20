/* Organisation Chart Maker: the page.

   The organisation (M) is three lists, People, Roles and Team, the same as the workbook's
   three sheets (oc-file.js). The Table edits them a side at a time; the Hierarchy and the
   Matrix draw them (oc-core.js), redrawn as they change. Undo keeps each committed state.

   What is kept, and where:
     mini cache    the organisation (Persist's extra, with the cards opened or closed by hand
                   as its fold) and the page's fields: the view, the table side, the style and
                   each chart's options. The organisation's name is in the organisation, so
                   its field is data-no-persist.
     Share link    the same blob, with pictures chosen from the device left out (they would
                   make the link too long); a picture's web address travels.
     AI link       name=, people=, roles=, teams= or json= (SharedAgent, below), with the
                   chart options as plain fields.
     Excel         the three sheets, written and read by oc-file.js.                        */
(function () {
  'use strict';
  var TOOL = 'organisation-chart-maker';
  var MARK = 'Made using tool.adjiebrotots.com/organisation-chart-maker';
  var $ = function (id) { return document.getElementById(id); };
  var EMBED = document.documentElement.classList.contains('abt-embed');
  var Q = window.OCPresets, F = window.OCFile;
  var key = OC.key, tidy = OC.tidy;

  var M = Q.build('software'), A = OC.analyse(M);
  var persist = null, side = 'people', sel = { people: 0, roles: 0, teams: 0 };
  var tableDirty = true;

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function andList(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function uniq(list) { var out = [], seen = {}; list.forEach(function (v) { var k = key(v); if (k && !seen[k]) { seen[k] = 1; out.push(tidy(v)); } }); return out; }
  function rows() { return M[side]; }

  /* ══ The table ═════════════════════════════════════════════════════════ */
  /* Every column has its width (w, in pixels): the table fits the card on a widescreen, a column
     with w 0 takes what the others leave, and min is the narrowest the table goes before it scrolls.
     A pick column (Role, Team, Line manager, Coordinates with, Location, Role group) is a chip
     with a search after it, as the Links and Resources of the project tools are. */
  var COLS = {
    people: [
      { f: 'name', h: 'Name', c: 'c-name', kind: 'text', ph: 'Full name', w: 170 },
      { f: 'title', h: 'Title', c: 'c-title', kind: 'text', w: 0 },
      { f: 'role', h: 'Role', c: 'c-pick', kind: 'pick', w: 150 },
      { f: 'team', h: 'Team', c: 'c-pick', kind: 'pick', w: 150 },
      { f: 'lead', h: 'Team leader', c: 'c-lead', kind: 'check', w: 62 },
      { f: 'mgr', h: 'Line manager', c: 'c-pick', kind: 'pick', w: 160 },
      { f: 'coord', h: 'Coordinates with', c: 'c-coord', kind: 'pick', w: 0 },
      { f: 'photo', h: 'Photo', c: 'c-photo', kind: 'photo', w: 64 },
      { f: 'loc', h: 'Location', c: 'c-loc', kind: 'pick', w: 120 },
      { f: 'level', h: 'Level', c: 'c-level', kind: 'level', w: 66 },
      { f: 'group', h: 'Role group', c: 'c-out c-group', kind: 'out', w: 120 },
      { f: 'checks', h: 'Checks', c: 'c-check', kind: 'checks', w: 170 }
    ],
    roles: [
      { f: 'name', h: 'Role name', c: 'c-name', kind: 'text', w: 0 },
      { f: 'group', h: 'Role group', c: 'c-group', kind: 'pick', w: 0 },
      { f: 'colour', h: 'Role colour', c: 'c-colour', kind: 'colour', w: 140 },
      { f: 'count', h: 'People', c: 'c-out c-n', kind: 'out', w: 90 },
      { f: 'checks', h: 'Checks', c: 'c-check', kind: 'checks', w: 300 }
    ],
    teams: [
      { f: 'name', h: 'Team name', c: 'c-name', kind: 'text', w: 220 },
      { f: 'colour', h: 'Team colour', c: 'c-colour', kind: 'colour', w: 140 },
      { f: 'leaders', h: 'Team leader(s)', c: 'c-out c-people', kind: 'out', w: 0 },
      { f: 'members', h: 'Team member(s)', c: 'c-out c-people', kind: 'out', w: 0 },
      { f: 'count', h: 'Headcount', c: 'c-out c-n', kind: 'out', w: 100 },
      { f: 'checks', h: 'Checks', c: 'c-check', kind: 'checks', w: 220 }
    ]
  };
  var MIN_W = { people: 1560, roles: 915, teams: 1115 };
  var NOUN = { people: 'person', roles: 'role', teams: 'team' };
  var NUM_W = 54;   // the first column: the row's grip and its number
  var SHEET = { people: 'People', roles: 'Roles', teams: 'Team' };

  // The photo: a button to choose a picture, or the picture itself in a circle (a click changes it).
  var UPLOAD_SVG = '<svg class="tico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15.5V5M7.5 9.5 12 5l4.5 4.5"/><path d="M4.5 15v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3"/></svg>';
  function photoHtml(v) {
    var ok = OC.safePhoto(v), h = '<div class="photo-cell">';
    if (ok) h += '<button type="button" class="photo-chip" data-f="photo" data-act="pick-photo" title="Change the photo" aria-label="Change the photo"><img alt="" src="' + esc(ok) + '"></button>';
    else if (tidy(v)) h += '<button type="button" class="photo-chip is-bad" data-f="photo" data-act="pick-photo" title="This photo cannot be shown. Choose a picture" aria-label="Choose a picture">!</button>';
    else h += '<button type="button" class="photo-up" data-f="photo" data-act="pick-photo" title="Choose a picture from this device" aria-label="Choose a photo">' + UPLOAD_SVG + '</button>';
    if (tidy(v)) h += SharedIcon.button('close', 'Remove the photo', 'photo-x', 'data-act="clear-photo"');
    return h + '</div>';
  }
  function cellHtml(col, r) {
    var v = r[col.f];
    if (col.kind === 'text') return '<input class="cell" data-f="' + col.f + '" value="' + esc(v) + '"' + (col.ph ? ' placeholder="' + esc(col.ph) + '"' : '') +
      ' aria-label="' + esc(col.h) + '" autocomplete="off" spellcheck="false">';
    if (col.kind === 'pick') return pickerField(col.f, col.h);
    if (col.kind === 'check') return '<input type="checkbox" data-f="lead"' + (v ? ' checked' : '') + ' aria-label="Team leader">';
    if (col.kind === 'photo') return photoHtml(v);
    if (col.kind === 'colour') return '<div class="colour-cell"><button type="button" class="swatch-btn" data-act="colour" title="Pick a colour" aria-label="Pick the ' + esc(col.h.toLowerCase()) + '"><span class="sw"></span></button>' +
      '<input class="cell" data-f="colour" value="' + esc(v) + '" placeholder="Auto" maxlength="20" aria-label="' + esc(col.h) + ', a hex code" autocomplete="off" spellcheck="false"></div>';
    if (col.kind === 'level') return '<input class="cell" type="number" data-f="level" value="' + esc(v) + '" min="1" max="' + OC.MAX_LEVEL + '" step="1" inputmode="numeric" placeholder="Auto" aria-label="Level in the hierarchy" title="The level the card is drawn at in the hierarchy, 1 at the top. Leave it empty to draw the card one below its line manager">';
    if (col.kind === 'checks') return '<div class="chips"></div>';
    return '';
  }
  function rowHtml(r, i) {
    var label = tidy(r.name) || 'row ' + (i + 1);
    var h = '<tr data-i="' + i + '"><td class="c-num"><span class="rn-in"><button type="button" class="drag-handle" title="Drag to reorder. The order is the order on the charts" aria-label="Reorder ' + esc(label) + ': drag, or press the up and down arrow keys">⠿</button><span class="rn">' + (i + 1) + '</span></span></td>';
    COLS[side].forEach(function (col) { h += '<td class="' + col.c + '" data-col="' + col.f + '">' + cellHtml(col, r) + '</td>'; });
    return h + '</tr>';
  }
  function renderTable() {
    tableDirty = false;
    var cols = COLS[side];
    pkClose();
    $('sheetCols').innerHTML = '<col style="width:' + NUM_W + 'px">' + cols.map(function (c) { return '<col' + (c.w ? ' style="width:' + c.w + 'px"' : '') + '>'; }).join('');
    $('sheet').style.minWidth = MIN_W[side] + 'px';
    $('sheetHead').innerHTML = '<tr><th class="c-num" aria-label="Row">#</th>' + cols.map(function (c) { return '<th class="' + c.c + '">' + esc(c.h) + '</th>'; }).join('') + '</tr>';
    $('sheetBody').innerHTML = rows().map(rowHtml).join('');
    var word = NOUN[side];
    $('addRowBtn').textContent = '+ Add ' + word;
    $('addRowEnd').textContent = '+ Add ' + word;
    $('addRowBtn').title = 'Add a ' + word + ' under the selected row (Ctrl+Enter)';
    $('dupBtn').title = side === 'people' ? 'Duplicate the selected row (a second team or role for the same person)' : 'Duplicate the selected row';
    if (sel[side] >= rows().length) sel[side] = Math.max(0, rows().length - 1);
    updateCalc();
    markSel();
  }
  // What the table works out, put in its cells without building them again.
  function outVal(f, i) {
    var r = rows()[i];
    if (side === 'people') return key(r.role) ? A.groupOf(i) : '';
    if (side === 'roles') { var ro = A.roles.filter(function (x) { return x.k === key(r.name); })[0]; return ro ? String(ro.count) : ''; }
    var t = A.teams.filter(function (x) { return x.k === key(r.name); })[0];
    if (!t) return '';
    return f === 'leaders' ? t.leaders : f === 'members' ? t.members : String(t.count);
  }
  function updateCalc() {
    var body = $('sheetBody'), checks = A.rowChecks[side], LV = side === 'people' ? OC.levelsOf(A) : null;
    var ck = side === 'people' ? null : OC.colourKeys(A, side === 'roles' ? 'role' : 'team'), th = ck ? theme() : null;
    Array.prototype.forEach.call(body.rows, function (tr) {
      var i = +tr.getAttribute('data-i'), list = checks[i] || [], bad = {};
      list.forEach(function (c) { bad[c.field] = 1; });
      Array.prototype.forEach.call(tr.cells, function (td) {
        var f = td.getAttribute('data-col');
        if (!f) return;
        if (td.classList.contains('c-people')) { var hp = personChips(outVal(f, i)); if (td._h !== hp) { td._h = hp; td.innerHTML = hp; } }
        else if (td.classList.contains('c-out')) td.textContent = outVal(f, i);
        else if (f === 'colour') { paintSwatch(td, rows()[i], ck, th); td.classList.toggle('is-err', !!bad[f]); }
        else if (f === 'level') { var li = td.firstChild, lw = LV && LV.lv[i]; li.placeholder = lw ? 'Auto · ' + lw : 'Auto'; td.classList.toggle('is-low', !!(lw && +M.people[i].level && +M.people[i].level < lw)); }
        else if (f === 'checks') td.firstChild.innerHTML = list.map(function (c) { return '<span class="chip err">' + esc(c.msg) + '</span>'; }).join('');
        else td.classList.toggle('is-err', !!bad[f]);
      });
      if (side === 'people') tr.classList.toggle('is-lead', !!M.people[i].lead);
      fillPickers(tr, side, i);
    });
  }
  // A colour cell's swatch: its own colour, or (faded) the one the chart's palette gives it.
  function paintSwatch(td, r, ck, th) {
    var b = td.querySelector('.swatch-btn'), hx = OC.hex(r.colour), auto = ck.paint(ck.idx(r.name), th).c;
    if (!b) return;
    b.firstChild.style.background = hx || auto;
    b.classList.toggle('is-auto', !hx);
  }
  function markSel() {
    Array.prototype.forEach.call($('sheetBody').rows, function (tr) { tr.classList.toggle('is-sel', +tr.getAttribute('data-i') === sel[side]); });
    var n = rows().length, i = sel[side];
    $('upBtn').disabled = !n || i <= 0;
    $('downBtn').disabled = !n || i >= n - 1;
    $('dupBtn').disabled = $('delBtn').disabled = !n;
  }
  function focusCell(i, f) {
    var tr = $('sheetBody').querySelector('tr[data-i="' + i + '"]');
    if (!tr) return;
    var el = tr.querySelector('[data-f="' + f + '"]') || tr.querySelector('[data-f]');
    if (el) { el.focus(); if (el.select && el.type !== 'checkbox') try { el.select(); } catch (e) {} }
    tr.scrollIntoView({ block: 'nearest' });
  }
  function blankRow() {
    return side === 'people' ? OC.person({}) : side === 'roles' ? { id: OC.uid('r'), name: '', group: '', colour: '' } : { id: OC.uid('t'), name: '', colour: '' };
  }
  function addRow(at, focusF) {
    var list = rows();
    at = at == null ? list.length : Math.max(0, Math.min(at, list.length));
    list.splice(at, 0, blankRow());
    sel[side] = at;
    commit();
    refresh(true);
    focusCell(at, focusF || 'name');
  }
  function moveRow(d) {
    var list = rows(), i = sel[side], j = i + d;
    if (j < 0 || j >= list.length) return;
    var t = list[i]; list[i] = list[j]; list[j] = t;
    sel[side] = j;
    commit();
    refresh(true);
  }
  function dupRow() {
    var list = rows(), i = sel[side];
    if (!list[i]) return;
    var c = JSON.parse(JSON.stringify(list[i]));
    c.id = OC.uid(side === 'people' ? 'p' : side === 'roles' ? 'r' : 't');
    if (side === 'people') c.lead = false;
    list.splice(i + 1, 0, c);
    sel[side] = i + 1;
    commit();
    refresh(true);
    focusCell(i + 1, side === 'people' ? 'team' : 'name');
  }
  function delRow(i) {
    var list = rows();
    i = i == null ? sel[side] : i;
    if (!list[i]) return;
    list.splice(i, 1);
    if (sel[side] >= list.length) sel[side] = Math.max(0, list.length - 1);
    commit();
    refresh(true);
  }
  /* ══ Pickers: Role, Team, Line manager, Coordinates with, Location, Role group ══
     Each is a chip for what the row holds, with a search after it (Coordinates with holds a chip
     for each name). Focus or typing opens the site's searchable list under the field: the
     roles, the teams or the people, each with a word on what it is; a pick puts its chip in.
     A role, team, location or role group not on the list is added from the list's last line;
     a line manager is always someone in People. The row still holds plain text (the names in
     Coordinates with joined by semicolons, as the workbook writes them), so nothing saved changes. */
  var PK_MULTI = { coord: 1 };
  var PK_WORD = { role: 'role', team: 'team', mgr: 'line manager', coord: 'person', loc: 'location', group: 'role group' };
  function pickerField(f, label) {
    var ph = f === 'coord' ? 'Add a person…' : f === 'mgr' ? 'Search people…' : 'Search or add…';
    return '<div class="pk" data-pk="' + f + '"><span class="pk-chips"></span>' +
      '<input class="cell pk-in" data-f="' + f + '" placeholder="' + ph + '" aria-label="' + esc(label) + ': search" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="ocPick"></div>';
  }
  // The row a picker edits: the table's (on the sheet on show) or the person open over a chart.
  function pkRow(el) {
    if (el.closest('#personPop')) { var j = popIndex(); return j < 0 ? null : { sheet: 'people', i: j, r: M.people[j] }; }
    var tr = el.closest('tr[data-i]');
    if (!tr) return null;
    var i = +tr.getAttribute('data-i');
    return M[side][i] ? { sheet: side, i: i, r: M[side][i] } : null;
  }
  function pkValues(r, f) { return PK_MULTI[f] ? OC.splitNames(r[f]) : tidy(r[f]) ? [tidy(r[f])] : []; }
  // Whether a value a row holds is one the sheet knows (a chip that is not turns red, as its check says).
  function pkKnown(f, v) {
    if (f === 'role') return M.roles.some(function (x) { return key(x.name) === key(v); });
    if (f === 'team') return M.teams.some(function (x) { return key(x.name) === key(v); });
    if (f === 'mgr' || f === 'coord') return !!OC.rowsFor(A, v);
    return true;
  }
  function pkChips(r, f) {
    return pkValues(r, f).map(function (v) {
      var ok = pkKnown(f, v);
      return '<span class="pk-chip' + (ok ? '' : ' is-bad') + '" data-v="' + esc(v) + '"><span class="pk-lab" title="' + esc(ok ? v : v + ': not on the ' + (f === 'role' ? 'Roles sheet' : f === 'team' ? 'Team sheet' : 'People sheet')) + '">' + esc(v) + '</span>' +
        SharedIcon.button('trash', 'Remove ' + v, 'pk-x sm', 'data-act="pk-del" tabindex="-1"') + '</span>';
    }).join('');
  }
  function fillPickers(root, sheet, i) {
    var r = M[sheet][i];
    if (!r) return;
    Array.prototype.forEach.call(root.querySelectorAll('.pk'), function (el) {
      var f = el.getAttribute('data-pk'), box = el.querySelector('.pk-chips'), h = pkChips(r, f);
      if (box._h !== h) { box._h = h; box.innerHTML = h; }
      el.classList.toggle('has-chips', !!h);
      el.classList.toggle('is-one', !PK_MULTI[f] && !!h);
    });
  }
  // A read-only chip for each name the Team sheet works out.
  function personChips(list) {
    if (!list || !list.length) return '';
    return '<div class="pk-chips pk-ro-list">' + list.map(function (n) { return '<span class="pk-chip pk-ro"><span class="pk-lab">' + esc(n) + '</span></span>'; }).join('') + '</div>';
  }

  var pk = null;   // { input, f, opts, at } while a list is open
  function pickEl() { return document.getElementById('ocPick'); }
  function pkEl() {
    var el = pickEl(), touch = false;
    if (!el) {
      el = document.createElement('div');
      el.id = 'ocPick';
      el.className = 'combo-list oc-pick';
      el.setAttribute('role', 'listbox');
      el.setAttribute('data-no-abbr', '');
      el.setAttribute('data-no-persist', '');
      el.hidden = true;
      document.body.appendChild(el);
      // A mouse picks on press; a finger picks on its tap (click), so a swipe scrolls the list.
      el.addEventListener('pointerdown', function (e) {
        e.preventDefault();                   // the search keeps its focus
        touch = e.pointerType === 'touch' || e.pointerType === 'pen';
        if (touch) return;
        var o = e.target.closest('[data-i]');
        if (o && pk) pkPick(+o.getAttribute('data-i'));
      });
      el.addEventListener('click', function (e) {
        if (!touch) return;
        touch = false;
        var o = e.target.closest('[data-i]');
        if (o && pk) pkPick(+o.getAttribute('data-i'));
      });
    }
    return el;
  }
  function pkClose() {
    var el = pickEl();
    if (el) { el.hidden = true; el.innerHTML = ''; }
    if (pk && pk.input) pk.input.setAttribute('aria-expanded', 'false');
    pk = null;
  }
  function pkPlace() {
    var el = pickEl();
    if (!pk || !el || el.hidden) return;
    var anchor = pk.input.closest('.pk');
    if (!document.contains(anchor)) { pkClose(); return; }
    SharedDropdown.place(anchor, el, { minWidth: 260, maxWidth: 400, maxHeight: Math.min(380, Math.max(220, window.innerHeight - 16)), onAway: function () { pkClose(); } });
  }
  // What a person's row says about them in a list: their title, else their role, and their team.
  function personSub(j) {
    var p = M.people[j];
    return [tidy(p.title) || tidy(p.role), tidy(p.team)].filter(Boolean).join(' · ');
  }
  // The choices for a picker, those that match the search first by how they start.
  function pkSearch() {
    var f = pk.f, row = pkRow(pk.input), q = tidy(pk.input.value), qk = key(q), terms = qk.split(/\s+/).filter(Boolean), opts = [];
    if (!row) return [];
    var have = {}; pkValues(row.r, f).forEach(function (v) { have[key(v)] = 1; });
    function add(label, sub, off) {
      var hay = key(label + ' ' + (sub || ''));
      if (!terms.every(function (t) { return hay.indexOf(t) >= 0; })) return;
      opts.push({ v: label, sub: sub || '', off: off || '', on: !PK_MULTI[f] && have[key(label)], score: qk && key(label) === qk ? 0 : qk && key(label).indexOf(qk) === 0 ? 1 : 2 });
    }
    if (f === 'role') M.roles.forEach(function (x) { if (tidy(x.name)) { var ro = A.roles.filter(function (y) { return y.k === key(x.name); })[0]; add(tidy(x.name), [tidy(x.group), ro && ro.count ? plural(ro.count, 'person', 'people') : ''].filter(Boolean).join(' · ')); } });
    else if (f === 'team') M.teams.forEach(function (x) { if (tidy(x.name)) { var t = A.teams.filter(function (y) { return y.k === key(x.name); })[0]; add(tidy(x.name), t && t.count ? plural(t.count, 'person', 'people') : 'no one yet'); } });
    else if (f === 'mgr') {
      OC.managerChoices(M).forEach(function (lab) {
        var to = OC.rowsFor(A, lab) || [], self = row.sheet === 'people' && to.indexOf(row.i) >= 0;
        add(lab, to.length ? personSub(to[0]) : '', self ? 'this row' : '');
      });
    } else if (f === 'coord') {
      var me = key(row.r.name), seen = {};
      M.people.forEach(function (p, j) {
        var k = key(p.name);
        if (!k || seen[k]) return;
        seen[k] = 1;
        add(tidy(p.name), personSub(j), k === me ? 'this person' : have[k] ? 'added' : '');
      });
    } else {
      var src = f === 'loc' ? M.people.map(function (p) { return p.loc; }) : M.roles.map(function (x) { return x.group; });
      uniq(src).forEach(function (v) {
        var n = (f === 'loc' ? M.people.filter(function (p) { return key(p.loc) === key(v); }) : M.roles.filter(function (x) { return key(x.group) === key(v); })).length;
        add(v, plural(n, f === 'loc' ? 'row' : 'role'));
      });
    }
    opts.sort(function (x, y) { return x.score - y.score; });
    // Something not on the list: a new role, team, location or role group, or a name to coordinate with.
    if (q && f !== 'mgr' && !opts.some(function (o) { return key(o.v) === qk; }))
      opts.push({ v: q.slice(0, 120), create: true, sub: f === 'role' ? 'new role, added to Roles' : f === 'team' ? 'new team, added to Team' : f === 'coord' ? 'not in People yet' : 'new ' + PK_WORD[f] });
    return opts.slice(0, 200);
  }
  function pkList() {
    if (!pk) return;
    var el = pkEl(), opts = pk.opts = pkSearch(), q = tidy(pk.input.value), first = -1;
    opts.forEach(function (o, i) { if (first < 0 && !o.off) first = i; });
    if (pk.at == null || pk.at >= opts.length || (opts[pk.at] && opts[pk.at].off)) pk.at = q ? first : -1;
    var h = opts.map(function (o, i) {
      var cls = 'combo-opt' + (o.off ? ' disabled' : '') + (o.on ? ' selected' : '') + (i === pk.at ? ' focused' : '');
      if (o.create) return '<div class="' + cls + ' pk-new" role="option" data-i="' + i + '"><span class="combo-text"><span class="combo-main">Add “' + esc(o.v) + '”</span><span class="combo-sub">' + esc(o.sub) + '</span></span></div>';
      return '<div class="' + cls + '" role="option" aria-selected="' + !!o.on + '" data-i="' + i + '"><span class="combo-text"><span class="combo-main">' + esc(o.v) + '</span>' + (o.sub ? '<span class="combo-sub">' + esc(o.sub) + '</span>' : '') + '</span>' +
        (o.off ? '<span class="combo-chip">' + esc(o.off) + '</span>' : '') + '</div>';
    }).join('');
    if (!opts.length) h = '<div class="combo-empty">' + (pk.f === 'mgr' ? (q ? 'No one in People matches. Add them as a row first.' : 'No one in People yet.') : 'Type to add one.') + '</div>';
    el.innerHTML = h;
    el.setAttribute('aria-label', PK_WORD[pk.f].replace(/^./, function (c) { return c.toUpperCase(); }) + ' choices');
    el.hidden = false;
    pk.input.setAttribute('aria-expanded', 'true');
    pkPlace();
    var on = el.querySelector('.focused') || el.querySelector('.selected');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  }
  function pkOpen(input) {
    if (pk && pk.input === input) return;
    pk = { input: input, f: input.getAttribute('data-f'), at: null };
    pkList();
  }
  // The row's value after a pick, or after a chip is taken away.
  function pkSet(row, f, list) {
    row.r[f] = PK_MULTI[f] ? list.join('; ') : list[0] || '';
    commit();
    refresh(false);
  }
  function pkPick(i) {
    var o = pk && pk.opts[i];
    if (!o || o.off) return;
    var input = pk.input, f = pk.f, row = pkRow(input);
    if (!row) return;
    if (o.create && (f === 'role' || f === 'team')) {
      var list = f === 'role' ? M.roles : M.teams;
      if (!list.some(function (x) { return key(x.name) === key(o.v); })) list.push(f === 'role' ? { id: OC.uid('r'), name: o.v, group: '', colour: '' } : { id: OC.uid('t'), name: o.v, colour: '' });
    }
    var vals = pkValues(row.r, f);
    if (PK_MULTI[f]) { if (!vals.some(function (v) { return key(v) === key(o.v); })) vals.push(o.v); }
    else vals = [o.v];
    input.value = '';
    pkSet(row, f, vals);
    if (PK_MULTI[f]) { if (pk && pk.input === input) { pk.at = null; pkList(); } }
    else pkClose();
  }
  function pkRemove(chip) {
    var el = chip.closest('.pk'), row = pkRow(el), f = el.getAttribute('data-pk'), v = chip.getAttribute('data-v');
    if (!row) return;
    var inp = el.querySelector('.pk-in');
    pkSet(row, f, pkValues(row.r, f).filter(function (x) { return key(x) !== key(v); }));
    if (document.activeElement !== inp) inp.focus();
    else if (pk && pk.input === inp) pkList();
  }
  // Keys in a picker's search, before the table's own: the list's arrows, Enter, Escape, and Backspace on an empty search.
  function onPickKey(e) {
    var t = e.target;
    if (!t.classList || !t.classList.contains('pk-in')) return false;
    var list = pickEl(), open = !!(pk && pk.input === t && list && !list.hidden);
    if (e.key === 'Backspace' && !t.value) {
      var chips = t.closest('.pk').querySelectorAll('.pk-chip'), last = chips[chips.length - 1];
      if (last) { e.preventDefault(); pkRemove(last); }
      return true;
    }
    if (!open) return false;
    var n = pk.opts.length;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && n) {
      e.preventDefault(); e.stopPropagation();
      var d = e.key === 'ArrowDown' ? 1 : -1, i = pk.at == null ? -1 : pk.at;
      for (var s2 = 0; s2 < n; s2++) { i = (i + d + n) % n; if (!pk.opts[i].off) break; }
      pk.at = i; pkList();
      return true;
    }
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (pk.at != null && pk.at >= 0 && pk.opts[pk.at]) { e.preventDefault(); e.stopPropagation(); pkPick(pk.at); return true; }
      if (t.value.trim()) { e.preventDefault(); e.stopPropagation(); return true; }
      pkClose();
      return false;                           // an empty Enter moves down a row, as in a spreadsheet
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (t.value) { t.value = ''; pkList(); } else pkClose(); return true; }
    if (e.key === 'Tab') pkClose();
    return false;
  }
  // A click in a picker: a chip's bin, or the empty part of the field, which goes to the search.
  function onPickClick(e) {
    var t = e.target, box = t.closest && t.closest('.pk');
    if (!box) return false;
    var act = t.closest('[data-act="pk-del"]');
    if (act) { pkRemove(act.closest('.pk-chip')); return true; }
    var inp = box.querySelector('.pk-in');
    if (t !== inp) { if (document.activeElement === inp) { if (!pk) pkOpen(inp); } else inp.focus(); }
    else if (!pk) pkOpen(inp);
    return true;
  }
  function wirePickers(root) {
    root.addEventListener('focusin', function (e) { if (e.target.classList.contains('pk-in')) pkOpen(e.target); });
    root.addEventListener('input', function (e) {
      var t = e.target;
      if (!t.classList.contains('pk-in')) return;
      if (pk && pk.input === t) { pk.at = null; pkList(); } else pkOpen(t);
    });
    root.addEventListener('focusout', function (e) {
      var t = e.target;
      if (!t.classList.contains('pk-in')) return;
      t.value = '';
      if (pk && pk.input === t) pkClose();
    });
  }
  function setField(i, f, v) {
    var r = rows()[i];
    if (!r) return;
    r[f] = f === 'lead' ? !!v : f === 'level' ? OC.levelOf(v) : v;
  }
  function wireTable() {
    var body = $('sheetBody');
    wirePickers(body);
    body.addEventListener('input', function (e) {
      var t = e.target, f = t.getAttribute('data-f');
      if (!f || t.classList.contains('pk-in')) return;
      setField(+t.closest('tr').getAttribute('data-i'), f, t.type === 'checkbox' ? t.checked : t.value);
      softSoon();
    });
    body.addEventListener('change', function (e) {
      var t = e.target, f = t.getAttribute('data-f');
      if (!f || t.classList.contains('pk-in')) return;
      var i = +t.closest('tr').getAttribute('data-i');
      if (f === 'colour' && OC.hex(t.value)) t.value = OC.hex(t.value);
      if (f === 'level') t.value = OC.levelOf(t.value);
      setField(i, f, t.type === 'checkbox' ? t.checked : t.value);
      commit();
      refresh(f === 'name' && side !== 'people');
    });
    body.addEventListener('focusin', function (e) {
      var tr = e.target.closest('tr');
      if (tr) { sel[side] = +tr.getAttribute('data-i'); markSel(); }
    });
    body.addEventListener('click', function (e) {
      if (onPickClick(e)) return;
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var i = +b.closest('tr').getAttribute('data-i');
      sel[side] = i;
      markSel();
      if (b.getAttribute('data-act') === 'colour') openSwatch(b, i);
      else if (b.getAttribute('data-act') === 'pick-photo') pickPhoto(i);
      else if (b.getAttribute('data-act') === 'clear-photo') { M.people[i].photo = ''; commit(); refresh(true); focusCell(i, 'photo'); }
    });
    body.addEventListener('keydown', function (e) {
      if (onPickKey(e)) return;
      var t = e.target, tr = t.closest('tr');
      if (!tr) return;
      var i = +tr.getAttribute('data-i'), f = t.getAttribute('data-f');
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); addRow(i + 1); return; }
      if (e.key === 'Enter' && t.tagName === 'INPUT' && t.type !== 'checkbox') {
        e.preventDefault();
        var d = e.shiftKey ? -1 : 1;
        if (i + d >= rows().length) addRow(rows().length, f);
        else if (i + d >= 0) focusCell(i + d, f);
      } else if (e.key === 'Escape') t.blur();
    });
    body.addEventListener('paste', onPaste);
    wireGrip(body);
    window.addEventListener('scroll', function (e) { var el = pickEl(); if (!(el && e.target && el.contains(e.target))) pkPlace(); }, { passive: true, capture: true });   // the list's own scroll leaves it be
    window.addEventListener('resize', pkPlace, { passive: true });
    $('addRowBtn').addEventListener('click', function () { addRow(rows().length ? sel[side] + 1 : 0); });
    $('addRowEnd').addEventListener('click', function () { addRow(rows().length); });
    $('upBtn').addEventListener('click', function () { moveRow(-1); });
    $('downBtn').addEventListener('click', function () { moveRow(1); });
    $('dupBtn').addEventListener('click', dupRow);
    $('delBtn').addEventListener('click', function () { delRow(); });
    $('undoBtn').addEventListener('click', undo);
    $('redoBtn').addEventListener('click', redo);
    $('sideSel').addEventListener('change', function () { setSide($('sideSel').value); });
  }
  /* ⠿ on each row: drag it up or down (a mouse, a finger or a pen), or focus it and press the
     arrow keys. The order of People is the order of the cards under one line manager and of the
     people in a matrix cell; the order of Roles and Team is the matrix's and the team boxes'. */
  function reorder(ids, keep) {
    var list = rows(), by = {};
    list.forEach(function (r) { by[r.id] = r; });
    var next = ids.map(function (id) { return by[id]; }).filter(Boolean);
    if (next.length !== list.length) return;
    list.length = 0;
    Array.prototype.push.apply(list, next);
    sel[side] = Math.max(0, ids.indexOf(keep));
    commit();
    refresh(true);
  }
  function rowIds() { return Array.prototype.map.call($('sheetBody').rows, function (tr) { return rows()[+tr.getAttribute('data-i')].id; }); }
  function wireGrip(body) {
    body.addEventListener('pointerdown', function (e) {
      var h = e.target.closest('.drag-handle');
      if (!h || e.button !== 0) return;
      e.preventDefault();
      pkClose();
      var row = h.closest('tr'), start = rowIds().join('|'), id = rows()[+row.getAttribute('data-i')].id;
      row.classList.add('is-dragging');
      body.classList.add('is-sorting');
      var mv = function (ev) {
        var over = document.elementFromPoint(ev.clientX, ev.clientY), r = over && over.closest && over.closest('tr');
        if (!r || r === row || r.parentNode !== body) return;
        var b = r.getBoundingClientRect();
        body.insertBefore(row, ev.clientY < b.top + b.height / 2 ? r : r.nextSibling);
      };
      var up = function () {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        row.classList.remove('is-dragging');
        body.classList.remove('is-sorting');
        var ids = rowIds();
        if (ids.join('|') !== start) reorder(ids, id);
      };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
    body.addEventListener('keydown', function (e) {
      var h = e.target.closest('.drag-handle');
      if (!h || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      e.stopPropagation();
      var ids = rows().map(function (r) { return r.id; }), i = +h.closest('tr').getAttribute('data-i'), j = i + (e.key === 'ArrowUp' ? -1 : 1), id = ids[i];
      if (j < 0 || j >= ids.length) return;
      ids.splice(i, 1); ids.splice(j, 0, id);
      reorder(ids, id);
      var nh = $('sheetBody').querySelector('tr[data-i="' + j + '"] .drag-handle');
      if (nh) nh.focus();
    });
  }
  // Rows copied from a spreadsheet: pasted from the cell they land on, across and down.
  var PASTE = { people: ['name', 'title', 'role', 'team', 'lead', 'mgr', 'coord', 'photo', 'loc', 'level'], roles: ['name', 'group', 'colour'], teams: ['name', 'colour'] };
  function onPaste(e) {
    var t = e.target, f = t.getAttribute && t.getAttribute('data-f'), text = e.clipboardData && e.clipboardData.getData('text/plain');
    if (!f || !text || !/[\t\n]/.test(text.replace(/\n+$/, ''))) return;
    e.preventDefault();
    var cols = PASTE[side], c0 = Math.max(0, cols.indexOf(f)), i0 = +t.closest('tr').getAttribute('data-i');
    var lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
    lines.forEach(function (line, r) {
      var i = i0 + r;
      while (rows().length <= i) rows().push(blankRow());
      line.split('\t').forEach(function (v, c) {
        var fc = cols[c0 + c];
        if (!fc) return;
        setField(i, fc, fc === 'lead' ? OC.truthy(v) : fc === 'coord' ? OC.splitNames(v).join('; ') : v.trim());
      });
    });
    commit();
    refresh(true);
    focusCell(i0, f);
  }
  function setSide(s) {
    if (!COLS[s]) s = 'people';
    side = s;
    if ($('sideSel').value !== s) $('sideSel').value = s;
    tableDirty = true;
    if (view() === 'table') renderTable();
  }

  /* ══ A role's or a team's colour: swatches, the palette's own (Automatic) or any colour ══ */
  var SWATCHES = [
    '#3A71C8', '#1F7F63', '#B45309', '#7E4FA8', '#B4536A', '#0E7490', '#6B7A22', '#C2410C',
    '#2563EB', '#16A34A', '#DC2626', '#9333EA', '#DB2777', '#0891B2', '#CA8A04', '#64748B',
    '#1E3A8A', '#14532D', '#7C2D12', '#4C1D95', '#831843', '#164E63', '#3F6212', '#14203A'
  ];
  var cpop = null, cfor = null;
  function closeSwatch(refocus) {
    if (!cpop || cpop.hidden) return;
    cpop.hidden = true;
    var b = cfor && cfor.btn;
    cfor = null;
    if (refocus && b && document.body.contains(b)) b.focus();
  }
  function setColour(v, done) {
    if (!cfor) return;
    var r = M[cfor.side][cfor.i];
    if (!r) return;
    r.colour = v;
    var inp = cfor.btn.parentNode.querySelector('[data-f="colour"]');
    if (inp) inp.value = v;
    if (done) { commit(); refresh(false); } else softSoon();
  }
  function openSwatch(btn, i) {
    if (cpop && !cpop.hidden && cfor && cfor.btn === btn) { closeSwatch(true); return; }
    if (!cpop) {
      cpop = document.createElement('div');
      cpop.className = 'swatch-pop';
      cpop.hidden = true;
      cpop.setAttribute('role', 'dialog');
      cpop.setAttribute('aria-label', 'Pick a colour');
      cpop.setAttribute('data-no-abbr', '');
      cpop.setAttribute('data-no-persist', '');
      document.body.appendChild(cpop);
      cpop.addEventListener('click', function (e) {
        var b = e.target.closest('[data-c]');
        if (!b) return;
        setColour(b.getAttribute('data-c'), true);
        closeSwatch(true);
      });
      cpop.addEventListener('input', function (e) { if (e.target.type === 'color') setColour(e.target.value.toUpperCase(), false); });
      cpop.addEventListener('change', function (e) { if (e.target.type === 'color') setColour(e.target.value.toUpperCase(), true); });
      cpop.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSwatch(true); } });
      document.addEventListener('pointerdown', function (e) {
        if (cpop.hidden || cpop.contains(e.target) || (cfor && cfor.btn.contains(e.target))) return;
        closeSwatch();
      }, true);
      window.addEventListener('resize', function () { closeSwatch(); });
    }
    cfor = { btn: btn, i: i, side: side };
    var hx = OC.hex(rows()[i].colour), h = '<p class="pop-title">' + (side === 'roles' ? 'Role colour' : 'Team colour') + '</p><div class="swatch-grid">';
    SWATCHES.forEach(function (c) {
      h += '<button type="button" data-c="' + c + '" style="background:' + c + '" title="' + c + '" aria-label="' + c + '"' + (c === hx ? ' class="is-on"' : '') + '></button>';
    });
    h += '</div><div class="swatch-row"><button type="button" class="btn-secondary btn-sm" data-c="" title="The next colour of the style\'s palette">Automatic</button>' +
      '<label>Custom <input type="color" value="' + (hx || '#3A71C8').toLowerCase() + '" aria-label="Custom colour"></label></div>';
    cpop.innerHTML = h;
    cpop.hidden = false;
    var r = btn.getBoundingClientRect(), pw = cpop.offsetWidth, ph = cpop.offsetHeight;
    cpop.style.left = Math.max(8, Math.min(r.left, innerWidth - pw - 8)) + 'px';
    cpop.style.top = (r.bottom + 6 + ph > innerHeight - 8 ? Math.max(8, r.top - ph - 6) : r.bottom + 6) + 'px';
    var on = cpop.querySelector('.is-on') || cpop.querySelector('[data-c]');
    if (on) on.focus();
  }

  /* ══ A picture from the device: cut square, 96 pixels, kept as a data URL ══ */
  var photoFor = -1;
  function pickPhoto(i) { photoFor = i; $('photoInput').value = ''; $('photoInput').click(); }
  function readPhoto(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var s = 96, cv = document.createElement('canvas'), g = cv.getContext('2d'), w = im.naturalWidth, h = im.naturalHeight, d = Math.min(w, h);
        cv.width = cv.height = s;
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
        g.drawImage(im, (w - d) / 2, (h - d) / 2, d, d, 0, 0, s, s);
        URL.revokeObjectURL(url);
        res(cv.toDataURL('image/jpeg', 0.85));
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('That file is not a picture this browser can open.')); };
      im.src = url;
    });
  }

  /* ══ Checks and the summary ════════════════════════════════════════════ */
  function updateChecks() {
    var list = A.checks, box = $('checks');
    box.hidden = !list.length;
    $('checkCount').textContent = list.length ? plural(list.length, 'to fix', 'to fix') : '';
    $('checkList').innerHTML = list.slice(0, 300).map(function (c) {
      var fix = '', m = /^(Role|Team) "(.+)" is not on the (Roles|Team) sheet$/.exec(c.msg);
      if (m) fix = ' <button type="button" data-fix="' + (m[1] === 'Role' ? 'role' : 'team') + '" data-name="' + esc(m[2]) + '">Add to ' + m[3] + '</button>';
      return '<li><button type="button" data-go="' + c.sheet + ':' + c.row + ':' + c.field + '">' + SHEET[c.sheet] + ' row ' + (c.row + 1) + '</button><span>' + esc(c.msg) + fix + '</span></li>';
    }).join('') + (list.length > 300 ? '<li>and ' + (list.length - 300) + ' more</li>' : '');
    var note = list.length ? plural(list.length, 'check') + ' to fix in the table. ' : '';
    ['treeNote', 'matrixNote'].forEach(function (id) {
      var el = $(id);
      el.hidden = !note;
      el.innerHTML = note ? esc(note) + '<button type="button" data-show-checks>Show them</button>' : '';
    });
  }
  function goTo(sheet, row, field) {
    setView('table');
    setSide(sheet);
    sel[sheet] = row;
    markSel();
    focusCell(row, field || 'name');
  }
  function updateSummary() {
    var n = A.persons, el = $('orgSum'), tb = $('tbSummary');
    if (!n) {
      el.innerHTML = 'No people yet. Add them in the table, or open a workbook.';
      tb.textContent = '';
    } else {
      var s = '<strong>' + plural(n, 'person', 'people') + '</strong>' + (A.entries !== n ? ' in ' + plural(A.entries, 'row') : '') + ', ' +
        plural(A.teams.filter(function (t) { return t.entries; }).length, 'team') + ' and ' + plural(A.roles.filter(function (r) { return r.count; }).length, 'role') + '.';
      if (A.checks.length) s += ' <span class="bad">' + plural(A.checks.length, 'check') + ' to fix.</span>';
      el.innerHTML = s;
      tb.innerHTML = (tidy(M.name) ? '<strong>' + esc(M.name) + '</strong> · ' : '') + s;
    }
    $('treeTitle').textContent = tidy(M.name) || 'Organisation chart';
    $('matrixTitle').textContent = tidy(M.name) ? tidy(M.name) + (turned() ? ', by role and team' : ', by team and role') : 'Team and role matrix';
  }
  // What this assumes, said of this organisation: each line leads with its figure.
  function updateAssumptions() {
    var P = M.people, L = [];
    function nameOf(i) { return tidy(P[i].name); }
    function more(list, n) { return andList(list.slice(0, n)) + (list.length > n ? ' and ' + (list.length - n) + ' more' : ''); }
    if (A.multi.length) {
      var g0 = A.multi[0];
      L.push([A.multi.length === 1 ? nameOf(g0[0]) + ' has ' + g0.length + ' rows' : plural(A.multi.length, 'person', 'people') + ' have more than one row',
        (A.multi.length === 1 ? ' (' + g0.map(function (i) { return tidy(P[i].team) || tidy(P[i].role) || 'no team'; }).join(', ') + '), one for each team or role,' : ' (' + more(A.multi.map(function (g) { return nameOf(g[0]); }), 3) + '),') +
        ' so each row is a card of its own and counts in its own team. A report sits under the row in their own team, or else under the first row.']);
      // Someone in two roles is picked as a line manager by name and role.
      var two = A.multi.filter(function (g) { return uniq(g.map(function (i) { return P[i].role; })).length > 1; })[0];
      if (two) {
        var ex = OC.pickLabel(P, two[two.length - 1]);
        L.push([nameOf(two[0]) + ' holds ' + andList(uniq(two.map(function (i) { return P[i].role; }))) + ',', ' so Line manager lists them once for each role. A report whose line manager is ' + ex + ' sits under that card, whatever team they are in.']);
      }
    } else if (A.persons) L.push(['Every person has one row,', ' so one team and one role. A second team or role is a second row with the same name.']);
    if (A.roots.length === 1) L.push([nameOf(A.roots[0]) + ' has no line manager,', ' so the hierarchy starts with them.']);
    else if (A.roots.length > 1) L.push([plural(A.roots.length, 'person', 'people') + ' have no line manager', ' (' + more(A.roots.map(nameOf), 6) + '), so the hierarchy has ' + A.roots.length + ' tops, side by side.']);
    var noLead = A.teams.filter(function (t) { return t.entries && !t.leaders.length; }).map(function (t) { return t.name; });
    if (noLead.length) L.push([more(noLead, 4) + (noLead.length === 1 ? ' has' : ' have') + ' no team leader,', ' so line managers alone place ' + (noLead.length === 1 ? 'its' : 'their') + ' people.']);
    var lv = levels(), fo = foldNow(), hb = OC.hiddenBelow(A, { levels: lv, fold: fo });
    if (hb.cards && !Object.keys(fo).length) L.push(['The hierarchy stops at level ' + lv + ',', ' and the ' + plural(hb.cards, 'card') + ' below it ' + (hb.cards === 1 ? 'is' : 'are') + ' counted on ' + (lv === 1 ? 'the top' : 'the cards at that level') + '. The matrix still shows everyone.']);
    else if (hb.cards) L.push([plural(hb.cards, 'card') + ' ' + (hb.cards === 1 ? 'is' : 'are') + ' folded away', ' under ' + plural(hb.closed, 'closed card') + ', each counted on the card above it. The matrix still shows everyone.']);
    if ($('tBoxes').checked) {
      var cross = 0;
      A.rows.forEach(function (r) { var j = A.parent[r.i]; if (r.on && r.k && j >= 0 && key(P[r.i].team) !== key(P[j].team)) cross++; });
      if (cross) L.push([plural(cross, 'person', 'people') + ' report' + (cross === 1 ? 's' : '') + ' to a line manager in another team,', ' so their team\'s box hangs under that manager\'s card.']);
    }
    var f = fitOf(), sc = CH.tree.sc && !CH.tree.dirty ? CH.tree.sc : null;
    if (f && sc && sc.shape) {
      var sh = sc.shape, how = [];
      if (sh.lv === 'one') how.push('reports with no reports of their own stack one under another');
      if (sh.lv === 'two') how.push('reports with no reports of their own stack two abreast');
      if (sh.lv === 'row') how.push('every report sits side by side');
      if (sh.br !== Infinity && sh.br != null) how.push('a manager with ' + sh.br + ' or more such reports has them either side of the line down');
      if (sh.rw !== Infinity && sh.rw != null) how.push('the ' + (sc.tops || A.roots.length) + ' tops go in rows of ' + sh.rw);
      if (sh.bs !== Infinity && sh.bs != null && $('tBoxes').checked) how.push('a card with ' + sh.bs + ' or more team boxes under it stacks them down one line');
      if (sh.bw !== Infinity && sh.bw != null && $('tBoxes').checked) how.push('the team boxes under one card go in ' + sh.bw + ' rows');
      L.push(['The hierarchy is compacted to ' + f, how.length ? ': ' + andList(how) + '.' : ', and its own layout is already the nearest to that shape.']);
    }
    var off = hiddenFields();
    if (off.length) L.push(['The cards leave out the ' + andList(off.map(function (k) { return SHOW_WORD[k]; })) + ',', ' as Display is set. The table and the workbook keep every field.']);
    var by = $('tColour').value, own = by === 'team' ? M.teams : by === 'role' ? M.roles : [];
    var coloured = own.filter(function (x) { return tidy(x.name) && OC.hex(x.colour); }).length;
    if (coloured) L.push([plural(coloured, by === 'team' ? 'team' : 'role') + (coloured === 1 ? ' has its' : ' have their') + ' own colour,', ' kept in every style; the others take the style\'s palette in turn.']);
    var pc = perCell(), past = pastCells(pc);
    if (past) L.push(['A matrix cell shows ' + plural(pc, 'person', 'people') + ',', ' team leaders first, and counts the other ' + past + ' as more. The hierarchy still shows everyone.']);
    if (A.coords.length) L.push([plural(A.coords.length, 'pair') + ' of people coordinate', ' with each other' + ($('tCoord').checked ? '' : ' (hidden in the hierarchy now)') + '. Coordinating never changes who reports to whom.']);
    if (A.loops.length) L.push([plural(A.loops.length, 'circle') + ' of line managers', ' (each reports to the next, round to the first) ' + (A.loops.length === 1 ? 'has' : 'have') + ' no top, so the hierarchy starts ' + (A.loops.length === 1 ? 'it' : 'each') + ' at its first row.']);
    var unnamed = A.rows.filter(function (r) { return r.on && !r.k; }).length;
    if (unnamed) L.push([plural(unnamed, 'row') + ' without a name', ' ' + (unnamed === 1 ? 'is' : 'are') + ' left out of both charts.']);
    $('assumptions').innerHTML = L.length ? L.map(function (x) { return '<li><strong>' + esc(x[0]) + '</strong>' + esc(x[1]) + '</li>'; }).join('')
      : '<li>Add people with a name, a role and a team, and give each their line manager.</li>';
  }

  /* ══ Changes, undo and redo ════════════════════════════════════════════ */
  var hist = [], at = -1;
  function resetHistory() { hist = [JSON.stringify(M)]; at = 0; syncUndo(); }
  function commit() {
    var s = JSON.stringify(M);
    if (s === hist[at]) return;
    hist = hist.slice(0, at + 1);
    hist.push(s);
    if (hist.length > 120) hist.shift();
    at = hist.length - 1;
    syncUndo();
    if (persist) persist.schedule();
  }
  function syncUndo() { $('undoBtn').disabled = at <= 0; $('redoBtn').disabled = at >= hist.length - 1; }
  function back(d) {
    var j = at + d;
    if (j < 0 || j >= hist.length) return;
    at = j;
    M = OC.clean(JSON.parse(hist[at]));
    markPreset('');
    syncName();
    syncUndo();
    refresh(true);
    if (persist) persist.schedule();
  }
  function undo() { back(-1); }
  function redo() { back(1); }
  var softT = 0;
  function softSoon() { clearTimeout(softT); softT = setTimeout(function () { refresh(false); }, 140); }
  // Everything read again from M: the table's worked-out cells (or the whole table), the checks,
  // the words about it, and the chart on show.
  function refresh(full) {
    clearTimeout(softT);
    A = OC.analyse(M);
    if (full) tableDirty = true;
    if (view() === 'table') { if (tableDirty) renderTable(); else updateCalc(); }
    updateChecks();
    updateSummary();
    updateAssumptions();
    CH.tree.dirty = CH.matrix.dirty = true;
    drawShown();
    syncFold();
    if (pop.id) fillPopWarn();
    if (persist) persist.schedule();
  }

  /* ══ The views ═════════════════════════════════════════════════════════ */
  function view() { var v = $('viewSel').value; return v === 'table' || v === 'matrix' ? v : 'tree'; }
  function setView(v) {
    if (v !== 'table' && v !== 'matrix') v = 'tree';
    if ($('viewSel').value !== v) { $('viewSel').value = v; if (persist) persist.schedule(); }
    document.querySelectorAll('#workspace [data-view]').forEach(function (c) { c.hidden = c.getAttribute('data-view') !== v; });
    $('styleGroup').hidden = v === 'table';
    closePop();
    closeSwatch();
    closeCompactMenu();
    closeDisplay();
    ghost.hover = '';
    if (!pop.id) pick = '';
    if (v === 'table') { if (tableDirty) renderTable(); else updateCalc(); }
    else drawShown();
    placeGhost();
  }
  function turned() { return $('mAxis').value === 'roles'; }

  /* ══ The charts ════════════════════════════════════════════════════════ */
  var CH = {
    tree: { stage: $('treeStage'), scroll: $('treeScroll'), zoom: 1, user: false, sc: null, dirty: true },
    matrix: { stage: $('matrixStage'), scroll: $('matrixScroll'), zoom: 1, user: false, sc: null, dirty: true }
  };
  // The page's own colours (day or night), which the Adjie Brotools style follows.
  function pageTheme() {
    var cs = getComputedStyle(document.body), g = function (n) { return cs.getPropertyValue(n).trim(); };
    var pal = [];
    for (var j = 1; j <= 10; j++) pal.push(g('--oc-c' + j) || '#3A71C8');
    return { bg: g('--panel') || '#ffffff', panel: g('--panel') || '#ffffff', ink: g('--text') || '#14203A', muted: g('--muted') || '#4C5B76', line: g('--oc-line') || '#9AA8C0',
      coord: g('--oc-coord') || '#B45309', inv: g('--text-inv') || '#ffffff', grid: g('--border') || '#DCE3F0', head: g('--input-bg') || '#F0F4FF', pal: pal };
  }
  function theme() { return OC.look($('chartStyle').value, pageTheme()); }
  var mctx = document.createElement('canvas').getContext('2d'), mcache = {}, mfont = OC.FONTS.dm;
  function measure(s, size, weight) {
    var k = mfont + '|' + weight + '|' + size + '|' + s;
    if (mcache[k] == null) { mctx.font = weight + ' ' + size + 'px ' + mfont; mcache[k] = mctx.measureText(s).width; }
    return mcache[k];
  }
  // Levels and Per cell: blank (or anything below 1) draws everyone.
  function capOf(id, max) {
    var el = $(id), n = Math.floor(Number(el.value));
    return el.value.trim() && n >= 1 ? Math.min(max, n) : 0;
  }
  function levels() { return capOf('tLevels', 20); }
  function perCell() { return capOf('mCell', 50); }
  // The people a matrix cell leaves out at Per cell n.
  function pastCells(n) {
    if (!n) return 0;
    var per = {}, hid = 0, turned = $('mAxis').value === 'roles';
    A.rows.forEach(function (r) {
      if (!r.on || !r.k) return;
      var p = M.people[r.i], c = key(turned ? p.team : p.role) + '\u0001' + key(turned ? p.role : p.team);
      per[c] = (per[c] || 0) + 1;
    });
    Object.keys(per).forEach(function (c) { if (per[c] > n) hid += per[c] - n; });
    return hid;
  }
  /* Fold: the cards opened (0) or closed (1) by hand, against what Levels gives them. Kept with
     the organisation; ids no longer in it are dropped. */
  var fold = {};
  function foldNow() {
    var out = {}, ids = {};
    M.people.forEach(function (p) { ids[p.id] = 1; });
    Object.keys(fold).forEach(function (k) { if (ids[k] && (fold[k] === 0 || fold[k] === 1)) out[k] = fold[k]; });
    return out;
  }
  function foldFrom(o) {
    fold = {};
    if (o && typeof o === 'object' && !Array.isArray(o)) Object.keys(o).forEach(function (k) { if (o[k] === 0 || o[k] === 1) fold[k] = o[k]; });
  }
  function depthOf() {
    var d = {};
    (function walk(list, n) { list.forEach(function (i) { if (d[i] == null) { d[i] = n; walk(A.kids[i], n + 1); } }); })(A.roots, 1);
    return d;
  }
  // A card's count clicked opens it; its button on the line down closes it. The card stays where it was on screen.
  function toggleFold(id) {
    var i = -1;
    M.people.forEach(function (p, j) { if (p.id === id) i = j; });
    if (i < 0) return;
    var lv = levels() || Infinity, def = (depthOf()[i] || 1) < lv, cur = fold[id] === 1 ? false : fold[id] === 0 ? true : def, next = !cur;
    if (next === def) delete fold[id]; else fold[id] = next ? 0 : 1;
    var c = CH.tree, g = c.stage.querySelector('[data-k="p:' + id + '"]'), r0 = g && g.getBoundingClientRect();
    c.dirty = true;
    drawShown();
    var g2 = c.stage.querySelector('[data-k="p:' + id + '"]'), r1 = g2 && g2.getBoundingClientRect();
    if (r0 && r1) { c.scroll.scrollLeft += r1.left - r0.left; c.scroll.scrollTop += r1.top - r0.top; }
    updateAssumptions();
    syncFold();
    if (persist) persist.schedule();
  }
  function allOpen() { return !OC.hiddenBelow(A, { levels: levels(), fold: foldNow() }).cards; }
  function syncFold() {
    var open = allOpen(), b = $('tFoldBtn');
    b.textContent = open ? 'Collapse all' : 'Expand all';
    b.title = open ? 'Show only the top of the chart. A click on a card\'s count opens it again' : 'Show every card';
  }
  // Compact: the shape the hierarchy is laid out to, or blank for its own layout.
  var lastFit = '16:9';
  function fitOf() { var v = $('tFit').value; return OC.FITS[v] ? v : ''; }
  function syncCompact() {
    var f = fitOf(), shown = f || lastFit, b = $('tCompactBtn');
    b.querySelector('[data-o="ratio"]').textContent = shown;
    b.setAttribute('aria-pressed', f ? 'true' : 'false');
    b.title = f ? 'The chart is laid out to fit ' + f + '. Click to go back to its own layout' : 'Lay the chart out to fit a ' + shown + ' shape';
  }
  function setFit(f) {
    f = OC.FITS[f] ? f : '';
    $('tFit').value = f;
    if (f) lastFit = f;
    CH.tree.dirty = true;
    CH.tree.user = false;
    drawShown();
    syncCompact();
    updateAssumptions();
    if (persist) persist.schedule();
  }
  var cmenu = null;
  function compactMenu() {
    var chev = $('tCompactChev');
    if (cmenu) { closeCompactMenu(true); return; }
    var el = document.createElement('div');
    el.className = 'combo-list ps-cmenu';
    el.id = 'ocCompactMenu';
    el.setAttribute('role', 'menu');
    el.setAttribute('aria-label', 'Compact to a shape');
    el.setAttribute('data-no-abbr', '');
    var f = fitOf(), WORD = { '1:1': 'Square', '4:3': 'A screen or a slide', '16:9': 'Widescreen', '21:9': 'Ultrawide' };
    var h = '<div class="combo-group">Compact to</div>';
    Object.keys(OC.FITS).forEach(function (k) {
      h += '<button type="button" class="combo-opt' + (k === f ? ' selected' : '') + '" role="menuitemradio" aria-checked="' + (k === f) + '" data-fit="' + k + '"><span class="combo-text"><span class="combo-main">' + k + '</span><span class="combo-sub">' + WORD[k] + '</span></span></button>';
    });
    h += '<button type="button" class="combo-opt ps-cauto" role="menuitem" data-fit=""' + (f ? '' : ' disabled') + '><span class="combo-text"><span class="combo-main">Automatic layout</span><span class="combo-sub">' +
      (f ? 'the layout the chart draws by itself' : 'already drawn by itself') + '</span></span></button>';
    el.innerHTML = h;
    document.body.appendChild(el);
    el.classList.add('is-open');
    chev.setAttribute('aria-expanded', 'true');
    cmenu = { el: el, chev: chev };
    SharedDropdown.place(chev, el, { minWidth: 250, align: 'end', maxHeight: 360, onAway: function () { closeCompactMenu(); } });
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-fit]');
      if (!b || b.disabled) return;
      var v = b.getAttribute('data-fit');
      closeCompactMenu(true);
      setFit(v);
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
  function opts(which) {
    return which === 'tree' ? { colour: $('tColour').value, coord: $('tCoord').checked, stack: $('tStack').checked, levels: levels(), boxes: $('tBoxes').checked, fit: fitOf(), fold: foldNow(), ui: !EMBED, show: showOf() }
      : { axis: $('mAxis').value, colour: $('mColour').value, perCell: perCell(), ui: !EMBED, show: showOf() };
  }

  /* ══ Display: what each card shows (a dialog, so the options row stays short) ══ */
  var SHOW_ID = { photo: 'cPhoto', title: 'cTitle', role: 'cRole', team: 'cTeam', loc: 'cLoc', reports: 'cReports', lead: 'cLead' };
  var SHOW_WORD = { photo: 'photo', title: 'title', role: 'role', team: 'team', loc: 'location', reports: 'number of reports', lead: 'Lead badge' };
  function showOf() { var o = {}; OC.SHOW.forEach(function (k) { o[k] = $(SHOW_ID[k]).checked; }); return o; }
  function hiddenFields() { var s = showOf(); return OC.SHOW.filter(function (k) { return !s[k]; }); }
  function syncDisplay() {
    var n = hiddenFields().length;
    document.querySelectorAll('[data-display] [data-o="hidden"]').forEach(function (el) { el.textContent = n ? ' · ' + n + ' hidden' : ''; });
  }
  var dispFrom = null;
  function openDisplay(btn) {
    closePop();
    closeCompactMenu();
    dispFrom = btn || null;
    // Colour by and the hierarchy's own options belong to the chart the dialog was opened from.
    var v = view() === 'matrix' ? 'matrix' : 'tree';
    $('displayModal').querySelectorAll('[data-for]').forEach(function (el) { el.hidden = el.getAttribute('data-for') !== v; });
    $('displayModal').hidden = false;
    var first = $('displayModal').querySelector('[data-for="' + v + '"] select') || $('displayModal').querySelector('input');
    if (first) first.focus();
  }
  function closeDisplay() {
    if ($('displayModal').hidden) return;
    $('displayModal').hidden = true;
    if (dispFrom && document.body.contains(dispFrom)) dispFrom.focus();
    dispFrom = null;
  }
  function wireDisplay() {
    var md = $('displayModal');
    document.querySelectorAll('[data-display]').forEach(function (b) { b.addEventListener('click', function () { openDisplay(b); }); });
    md.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (e.target === md || (b && b.getAttribute('data-act') === 'close')) { closeDisplay(); return; }
      if (b && b.getAttribute('data-act') === 'reset') {
        OC.SHOW.forEach(function (k) { $(SHOW_ID[k]).checked = true; });
        displayChanged();
        if (persist) persist.schedule();
      }
    });
    md.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeDisplay(); return; }
      if (e.key !== 'Tab') return;
      // Focus stays in the dialog while it is open.
      var f = Array.prototype.filter.call(md.querySelectorAll('button, input, select'), function (x) { return !x.disabled && x.offsetParent; });
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    OC.SHOW.forEach(function (k) { $(SHOW_ID[k]).addEventListener('change', displayChanged); });
  }
  function displayChanged() {
    CH.tree.dirty = CH.matrix.dirty = true;
    drawShown();
    syncDisplay();
    updateAssumptions();
  }
  function scene(which, th) {
    var o = Object.assign({ measure: measure }, opts(which));
    th = th || theme();
    mfont = th.font;
    return which === 'tree' ? OC.tree(A, th, o) : OC.matrix(A, th, o);
  }
  function fitZoom(c) {
    var w = c.scroll.clientWidth - 2;
    if (!c.sc || w <= 0) return 1;
    var z = w / c.sc.W;
    // On a phone the chart is not shrunk past the point its cards can be read: it scrolls sideways instead.
    return EMBED ? Math.min(z, 1.5) : Math.max(w < 640 ? 0.7 : 0.3, Math.min(1, z));
  }
  function draw(which) {
    var c = CH[which];
    c.sc = scene(which);
    c.dirty = false;
    if (!c.user) c.zoom = fitZoom(c);
    var label = which === 'tree' ? 'Organisation chart' : 'Team and role matrix';
    c.stage.innerHTML = OC.toSvg(c.sc, { size: c.zoom, idPrefix: which, attrs: ' role="img" aria-label="' + esc(label) + '"' });
    c.scroll.style.background = c.sc.items[0] && c.sc.items[0].fill || '';
    // A chart wider than its frame at the fitted size opens on its middle, where a hierarchy's top sits.
    if (which === 'tree' && !c.user && !c.scroll.scrollLeft && c.scroll.scrollWidth > c.scroll.clientWidth + 1) c.scroll.scrollLeft = (c.scroll.scrollWidth - c.scroll.clientWidth) / 2;
    c.stage.setAttribute('data-share-sig', hash(JSON.stringify([M.name, M.people, M.roles, M.teams, opts(which), $('chartStyle').value])));
    if (pick) markPicked();
    if (which === 'tree' && fitOf()) updateAssumptions();
    placeGhost();
  }
  var drawT = 0;
  function drawShown() {
    var v = view();
    if (v === 'table' || !CH[v].dirty) return;
    draw(v);
  }
  function zoomTo(which, z, cx, cy) {
    var c = CH[which], s = c.scroll, svg = c.stage.firstChild;
    if (!svg || !c.sc) return;
    z = Math.max(0.15, Math.min(3, z));
    var r = s.getBoundingClientRect();
    if (cx == null) { cx = r.left + s.clientWidth / 2; cy = r.top + s.clientHeight / 2; }
    var px = (s.scrollLeft + cx - r.left - svg.offsetLeft) / c.zoom, py = (s.scrollTop + cy - r.top - svg.offsetTop) / c.zoom;
    c.zoom = z;
    svg.setAttribute('width', Math.round(c.sc.W * z));
    svg.setAttribute('height', Math.round(c.sc.H * z));
    s.scrollLeft = px * z + svg.offsetLeft - (cx - r.left);
    s.scrollTop = py * z + svg.offsetTop - (cy - r.top);
    placeGhost();
  }
  function resetZoom(which) { var c = CH[which]; c.user = false; c.dirty = true; if (view() === which) draw(which); c.scroll.scrollLeft = c.scroll.scrollTop = 0; }

  // The person a card or chip stands for.
  function personAt(el) {
    var g = el && el.closest && el.closest('[data-k^="p:"]');
    if (!g) return -1;
    var id = g.getAttribute('data-k').slice(2);
    for (var i = 0; i < M.people.length; i++) if (M.people[i].id === id) return i;
    return -1;
  }
  var pick = '';
  function markPicked() {
    ['tree', 'matrix'].forEach(function (w) {
      CH[w].stage.querySelectorAll('.is-picked').forEach(function (g) { g.classList.remove('is-picked'); });
      if (pick) CH[w].stage.querySelectorAll('[data-k="p:' + pick + '"]').forEach(function (g) { g.classList.add('is-picked'); });
    });
  }
  function tipHtml(i) {
    var p = M.people[i], h = '<strong>' + esc(tidy(p.name)) + '</strong>';
    var line = [tidy(p.title), tidy(p.role)].filter(Boolean);
    if (line.length) h += '<div>' + esc(uniq(line).join(' · ')) + '</div>';
    h += '<div class="t-mute">' + esc(tidy(p.team) || 'No team') + (p.lead ? ' · team leader' : '') + (tidy(p.loc) ? ' · ' + esc(tidy(p.loc)) : '') + '</div>';
    if (tidy(p.mgr)) h += '<div>Line manager: ' + esc(tidy(p.mgr)) + '</div>';
    if (A.kids[i] && A.kids[i].length) h += '<div>' + plural(A.kids[i].length, 'report') + '</div>';
    var co = OC.splitNames(p.coord);
    if (co.length) h += '<div>Coordinates with ' + esc(andList(co)) + '</div>';
    var bad = A.rowChecks.people[i];
    if (bad && bad.length) h += '<div class="t-mute">' + esc(bad.map(function (c) { return c.msg; }).join('. ')) + '</div>';
    return h;
  }
  function wireChart(which) {
    var c = CH[which], s = c.scroll, tip = $('ocTip'), drag = null;
    s.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      // A hierarchy card can be moved: dragged with a mouse or a pen, or held still a moment with a finger.
      var ci = which === 'tree' && !EMBED && !e.target.closest('[data-k^="ph:"], [data-k^="fold:"]') ? personAt(e.target) : -1;
      drag = { x: e.clientX, y: e.clientY, l: s.scrollLeft, t: s.scrollTop, moved: false, id: e.pointerId, card: ci >= 0 ? M.people[ci].id : '' };
      if (drag.card && e.pointerType === 'touch') {
        var d0 = drag;
        d0.lp = setTimeout(function () { if (drag === d0 && !d0.moved) { startMove(which, d0, d0.x, d0.y); if (navigator.vibrate) try { navigator.vibrate(8); } catch (x) {} } }, 420);
      }
    });
    s.addEventListener('pointermove', function (e) {
      if (cardMove && cardMove.which === which) { if (e.pointerId === cardMove.pid) moveCard(e); return; }
      if (drag && drag.id === e.pointerId && e.pointerType !== 'mouse' && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 8) clearTimeout(drag.lp);
      if (drag && drag.id === e.pointerId && e.pointerType === 'mouse') {
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 4 && drag.card) { startMove(which, drag, drag.x, drag.y); moveCard(e); return; }
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 4) { drag.moved = true; s.classList.add('is-panning'); try { s.setPointerCapture(e.pointerId); } catch (x) {} }
        if (drag.moved) { s.scrollLeft = drag.l - dx; s.scrollTop = drag.t - dy; tip.classList.remove('is-on'); return; }
      }
      var i = personAt(e.target);
      if (e.pointerType === 'mouse' && !EMBED) { if (i >= 0) ghostOn(M.people[i].id); else ghostSoon(); }
      if (i < 0 || e.pointerType !== 'mouse') { tip.classList.remove('is-on'); return; }
      tip.innerHTML = tipHtml(i) + (!EMBED && e.target.closest('[data-k^="ph:"]') ? '<div class="t-mute">Click the circle to choose a picture.</div>' : '');
      tip.classList.add('is-on');
      var w = tip.offsetWidth, h = tip.offsetHeight, x = e.clientX + 14, y = e.clientY + 16;
      if (x + w > innerWidth - 8) x = e.clientX - w - 14;
      if (y + h > innerHeight - 8) y = e.clientY - h - 12;
      tip.style.left = Math.max(8, x) + 'px';
      tip.style.top = Math.max(8, y) + 'px';
    });
    function end(e) {
      if (cardMove && cardMove.which === which) { if (e.pointerId === cardMove.pid) { endMove(e.type !== 'pointercancel'); drag = null; } return; }
      if (!drag) return;
      clearTimeout(drag.lp);
      var moved = drag.moved;
      drag = null;
      s.classList.remove('is-panning');
      if (moved || EMBED || e.type === 'pointercancel') return;
      var fb = which === 'tree' && e.target.closest && e.target.closest('[data-k^="fold:"]');
      if (fb) { tip.classList.remove('is-on'); closePop(); toggleFold(fb.getAttribute('data-k').slice(5)); return; }
      var i = personAt(e.target);
      // The circle chooses a picture; anywhere else on the card opens the person to edit.
      if (i >= 0 && e.target.closest('[data-k^="ph:"]')) { tip.classList.remove('is-on'); closePop(); pickPhoto(i); return; }
      // On a phone the edit sheet would cover the chart, so a first tap picks the card and shows
      // its + buttons, and a second tap opens it to edit.
      if (i >= 0 && e.pointerType !== 'mouse' && innerWidth < 600 && pick !== M.people[i].id && !pop.id) { tip.classList.remove('is-on'); pick = M.people[i].id; markPicked(); placeGhost(); return; }
      if (i >= 0) { tip.classList.remove('is-on'); openPop(i, e.target.closest('[data-k^="p:"]')); }
      else if (pick && !pop.id) { pick = ''; markPicked(); placeGhost(); }
    }
    s.addEventListener('pointerup', end);
    s.addEventListener('pointercancel', end);
    s.addEventListener('pointerleave', function () { tip.classList.remove('is-on'); ghostSoon(); });
    // A card held still is moved, not the page scrolled under it.
    s.addEventListener('touchmove', function (e) { if (cardMove && cardMove.which === which && e.cancelable) e.preventDefault(); }, { passive: false });
    s.addEventListener('contextmenu', function (e) { if ((cardMove && cardMove.which === which) || (drag && drag.card)) e.preventDefault(); });
    s.addEventListener('scroll', function () { if (view() === which) placeGhost(); }, { passive: true });
    s.addEventListener('wheel', function (e) {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      c.user = true;
      var dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
      zoomTo(which, c.zoom * Math.exp(-Math.max(-300, Math.min(300, dy)) * 0.01), e.clientX, e.clientY);
    }, { passive: false });
    var p = which === 'tree' ? 't' : 'm';
    $(p + 'ZoomIn').addEventListener('click', function () { c.user = true; zoomTo(which, c.zoom * 1.2); });
    $(p + 'ZoomOut').addEventListener('click', function () { c.user = true; zoomTo(which, c.zoom / 1.2); });
    $(which + 'ResetBtn').addEventListener('click', function () { resetZoom(which); });
    $(which + 'SvgBtn').addEventListener('click', function () { exportSvg(which); });
    $(which + 'PngBtn').addEventListener('click', function () { exportPng(which); });
    $(which + 'CopyBtn').addEventListener('click', function () {
      if (window.SharedShare && SharedShare.copyImage) SharedShare.copyImage(function () { return pngCanvas(which); }, this);
    });
  }

  /* ══ Moving a card in the hierarchy ════════════════════════════════════
     A card dragged up or down takes the level it is let go at (its Level, kept in People), and
     everyone under it goes with it. Dragged along the people who share its line manager (or,
     for a top, along the other tops), it takes its place among them, by moving its row; let go
     on one of them, it takes that one's place. It never changes who reports to whom. */
  var cardMove = null;
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, at) { var el = document.createElementNS(SVGNS, tag); Object.keys(at).forEach(function (k) { el.setAttribute(k, at[k]); }); return el; }
  function startMove(which, d, x, y) {
    var c = CH[which], i = -1;
    M.people.forEach(function (p, j) { if (p.id === d.card) i = j; });
    var g = i >= 0 && c.stage.querySelector('[data-k="p:' + d.card + '"]'), svg = c.stage.firstChild;
    if (!g || !svg || !c.sc || !c.sc.pos[i]) return;
    d.moved = true;
    closePop();
    $('ocTip').classList.remove('is-on');
    cardMove = { which: which, i: i, id: d.card, g: g, t0: g.getAttribute('transform') || '', sx: x, sy: y, sl: c.scroll.scrollLeft, st: c.scroll.scrollTop, pid: d.id, plan: null };
    try { c.scroll.setPointerCapture(d.id); } catch (e) {}
    g.parentNode.appendChild(g);
    g.classList.add('is-moving');
    c.scroll.classList.add('is-moving');
    // Its marks go over the background, under the cards.
    var bg = svg.querySelector('[data-k="bg"]');
    cardMove.ui = svg.insertBefore(svgEl('g', { 'class': 'oc-move-ui' }), bg ? bg.nextSibling : svg.firstChild);
    placeGhost();
  }
  // Where the card would go, let go here: { level, before, after, onto } (rows by index).
  function planMove(i, dx, dy) {
    var sc = CH.tree.sc, P = sc.pos, cw = sc.cw, ch = sc.ch, now = sc.lv[i], min = sc.minLv[i], par = A.parent[i];
    var cx = P[i].x + cw / 2 + dx, cy = P[i].y + ch / 2 + dy;
    var sibs = Object.keys(P).map(Number).filter(function (j) { return j !== i && A.parent[j] === par; });
    var onto = -1;
    sibs.forEach(function (j) { if (cx >= P[j].x && cx <= P[j].x + cw && cy >= P[j].y && cy <= P[j].y + ch) onto = j; });
    if (onto >= 0) return { i: i, now: now, min: min, level: now, onto: onto, before: -1, after: -1 };
    var level = Math.max(min, Math.min(OC.MAX_LEVEL, now + Math.round(dy / sc.step))), before = -1, after = -1;
    // Along the others, when they stand side by side (not stacked in a column).
    var ord = sibs.slice().sort(function (a, b) { return P[a].x - P[b].x; });
    var apart = ord.every(function (j, k) { return !k || P[j].x - P[ord[k - 1]].x >= cw / 2; }) && ord.every(function (j) { return Math.abs(P[j].x - P[i].x) >= cw / 2; });
    if (ord.length && apart) {
      var own = ord.filter(function (j) { return P[j].x < P[i].x; }).length, at = ord.filter(function (j) { return P[j].x + cw / 2 < cx; }).length;
      if (at !== own) { if (at < ord.length) before = ord[at]; else after = ord[ord.length - 1]; }
    }
    return { i: i, now: now, min: min, level: level, onto: -1, before: before, after: after };
  }
  function moveCard(e) {
    var m = cardMove, c = CH[m.which], sc = c.sc, z = c.zoom;
    // Near an edge of the chart, it scrolls on.
    var r = c.scroll.getBoundingClientRect(), edge = 36, sp = 14;
    if (e.clientY < r.top + edge) c.scroll.scrollTop -= sp; else if (e.clientY > r.bottom - edge) c.scroll.scrollTop += sp;
    if (e.clientX < r.left + edge) c.scroll.scrollLeft -= sp; else if (e.clientX > r.right - edge) c.scroll.scrollLeft += sp;
    var dx = (e.clientX - m.sx + c.scroll.scrollLeft - m.sl) / z, dy = (e.clientY - m.sy + c.scroll.scrollTop - m.st) / z;
    m.g.setAttribute('transform', m.t0 + ' translate(' + dx.toFixed(1) + ' ' + dy.toFixed(1) + ')');
    var pl = m.plan = planMove(m.i, dx, dy), P = sc.pos, cw = sc.cw, ch = sc.ch, ui = m.ui;
    while (ui.firstChild) ui.removeChild(ui.firstChild);
    if (pl.onto >= 0) {
      ui.appendChild(svgEl('rect', { x: P[pl.onto].x - 5, y: P[pl.onto].y - 5, width: cw + 10, height: ch + 10, rx: 12, 'class': 'mv-target' }));
      moveTag(ui, P[pl.onto].x + cw / 2, P[pl.onto].y - 14, 'Swap places', true);
      return;
    }
    // The row it would land on, with its level; and where it would stand among the others.
    var y = P[m.i].y + (pl.level - pl.now) * sc.step, tx = P[m.i].x + cw / 2, ref = pl.before >= 0 ? pl.before : pl.after;
    ui.appendChild(svgEl('line', { x1: 8, x2: sc.W - 8, y1: y + ch / 2, y2: y + ch / 2, 'class': 'mv-row' }));
    if (ref >= 0) {
      // Taking a new place among the others: a bar where it goes in.
      tx = pl.before >= 0 ? P[ref].x - 11 : P[ref].x + cw + 11;
      ui.appendChild(svgEl('line', { x1: tx, x2: tx, y1: Math.min(y, P[ref].y) - 6, y2: Math.max(y, P[ref].y) + ch + 6, 'class': 'mv-bar' }));
    } else ui.appendChild(svgEl('rect', { x: P[m.i].x, y: y, width: cw, height: ch, rx: 10, 'class': 'mv-slot' }));
    moveTag(ui, tx, y - 14, 'Level ' + pl.level + (pl.level === pl.min ? ' · automatic' : ''), pl.level !== pl.now || ref >= 0);
  }
  function moveTag(ui, cx, y, text, on) {
    var w = Math.ceil(measure(text, 11, 700)) + 18;
    ui.appendChild(svgEl('rect', { x: cx - w / 2, y: y - 10, width: w, height: 20, rx: 10, 'class': 'mv-tag' + (on ? ' is-on' : '') }));
    var t = ui.appendChild(svgEl('text', { x: cx, y: y + 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, 'class': 'mv-tag-t' + (on ? ' is-on' : '') }));
    t.textContent = text;
  }
  // Let go: the move written into People (Level and the order of the rows), or put back.
  function endMove(keep) {
    var m = cardMove, c = CH[m.which], pl = m.plan;
    cardMove = null;
    c.scroll.classList.remove('is-moving');
    var changed = false;
    if (keep && pl) {
      var P = M.people, row = P[pl.i], ref = -1, after = false;
      if (pl.onto >= 0) { ref = pl.onto; after = pl.onto > pl.i; }
      else if (pl.before >= 0) ref = pl.before;
      else if (pl.after >= 0) { ref = pl.after; after = true; }
      if (pl.onto < 0 && pl.level !== pl.now) {
        // The card and everyone under it given a Level move by the same number of rows.
        var dl = pl.level - pl.now, under = [];
        (function walk(j) { A.kids[j].forEach(function (k) { under.push(k); walk(k); }); })(pl.i);
        row.level = pl.level === pl.min ? '' : String(pl.level);
        under.forEach(function (k) { if (+P[k].level) P[k].level = OC.levelOf(Math.max(1, +P[k].level + dl)); });
        var L = OC.levelsOf(A);
        under.forEach(function (k) { if (+P[k].level && +P[k].level <= L.min[k]) P[k].level = ''; });
        changed = true;
      }
      if (ref >= 0) {
        var refRow = P[ref];
        P.splice(pl.i, 1);
        P.splice(P.indexOf(refRow) + (after ? 1 : 0), 0, row);
        changed = true;
      }
    }
    if (changed) { markPreset(''); commit(); refresh(true); }
    else { c.dirty = true; drawShown(); }
    placeGhost();
  }

  /* ══ Adding someone from the chart ═════════════════════════════════════
     A card hovered (or clicked, on a phone) shows faint + buttons on its edges: the one above adds
     their line manager, below someone who reports to them, on the right someone they coordinate
     with. A matrix chip shows one button that adds a person to its team and role. The new row is
     named "New person" and opens to edit; until its pop closes, the name typed over it reaches the
     rows that name it as line manager or coordinates with them. */
  var ghost = { hover: '', t: 0 };
  var fresh = {};   // a row added from the chart (id) → the name the other rows know it by
  var PLUS_SVG = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M8 3v10M3 8h10"/></svg>';
  var GHOST_TREE = [['up', 'Add their line manager'], ['down', 'Add someone who reports to them'], ['right', 'Add someone they coordinate with']];
  function ghostEl(which) {
    var wrap = CH[which].scroll.parentNode, el = wrap.querySelector('.oc-ghost');
    if (el) return el;
    el = document.createElement('div');
    el.className = 'oc-ghost oc-ghost-' + which;
    el.setAttribute('data-no-abbr', '');
    el.innerHTML = which === 'tree'
      ? GHOST_TREE.map(function (b) { return '<button type="button" class="ghost-add" data-add="' + b[0] + '" title="' + b[1] + '" aria-label="' + b[1] + '">' + PLUS_SVG + '</button>'; }).join('')
      : '<button type="button" class="ghost-add ghost-wide" data-add="cell" title="Add a person to this team and role">' + PLUS_SVG + '<span>Add person</span></button>';
    el.hidden = true;
    wrap.appendChild(el);
    el.addEventListener('pointerenter', function () { clearTimeout(ghost.t); });
    el.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') ghostSoon(); });
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-add]');
      if (b) addFromChart(which, el.getAttribute('data-id'), b.getAttribute('data-add'));
    });
    return el;
  }
  function ghostOn(id) { clearTimeout(ghost.t); if (ghost.hover !== id) { ghost.hover = id; placeGhost(); } }
  function ghostSoon() { clearTimeout(ghost.t); ghost.t = setTimeout(function () { ghost.hover = ''; placeGhost(); }, 260); }
  // The buttons on the card hovered, else on the card picked; none on a card scrolled out of sight.
  function placeGhost() {
    if (EMBED) return;
    ['tree', 'matrix'].forEach(function (w) {
      var c = CH[w], el = c.scroll.parentNode.querySelector('.oc-ghost');
      var id = view() === w && !cardMove ? ghost.hover || pick : '', g = id && c.stage.querySelector('[data-k="p:' + id + '"]');
      if (!g) { if (el) el.hidden = true; return; }
      el = el || ghostEl(w);
      var box = (g.firstElementChild || g).getBoundingClientRect(), wr = el.parentNode.getBoundingClientRect(), sr = c.scroll.getBoundingClientRect();
      var vis = { l: sr.left + c.scroll.clientLeft, t: sr.top + c.scroll.clientTop };
      vis.r = vis.l + c.scroll.clientWidth; vis.b = vis.t + c.scroll.clientHeight;
      var cx = (box.left + box.right) / 2, cy = (box.top + box.bottom) / 2, at = {};
      if (w === 'tree') {
        var fb = g.querySelector('[data-k^="fold:"]'), below = fb ? Math.max(box.bottom, fb.getBoundingClientRect().bottom) : box.bottom;
        at.up = [cx, box.top - 14]; at.down = [cx, below + 14]; at.right = [box.right + 14, cy];
      } else at.cell = [box.right, box.bottom + 4, 1];   // hung under the chip's right end, clear of its words
      var any = false;
      Array.prototype.forEach.call(el.children, function (b) {
        var p = at[b.getAttribute('data-add')], on = p && p[0] >= vis.l && p[0] <= vis.r && p[1] >= vis.t && p[1] <= vis.b;
        b.hidden = !on;
        if (on) { any = true; b.style.left = (p[0] - wr.left) + 'px'; b.style.top = (p[1] - wr.top) + 'px'; b.classList.toggle('ghost-end', !!p[2]); }
      });
      el.setAttribute('data-id', id);
      el.hidden = !any;
    });
  }
  function newName() {
    var n = 1, nm;
    do { nm = 'New person' + (n > 1 ? ' ' + n : ''); n++; } while (M.people.some(function (p) { return key(p.name) === key(nm); }));
    return nm;
  }
  // A card whose reports were closed (by hand or by Levels) opens, so the one just added shows.
  function openUnder(j) {
    var id = M.people[j].id, lv = levels() || Infinity;
    if ((depthOf()[j] || 1) < lv) delete fold[id]; else fold[id] = 0;
  }
  function addFromChart(which, id, how) {
    var i = -1;
    M.people.forEach(function (p, j) { if (p.id === id) i = j; });
    if (i < 0) return;
    var p = M.people[i], nm = newName(), n = OC.person({ name: nm, team: p.team, loc: p.loc }), at = i + 1;
    if (how === 'up') { n.mgr = p.mgr; p.mgr = nm; at = i; }
    else if (how === 'down') n.mgr = OC.pickLabel(M.people, i);
    else if (how === 'right') { n.mgr = p.mgr; n.coord = OC.pickLabel(M.people, i); }
    else { n.mgr = p.mgr; n.role = p.role; }
    closePop();
    $('ocTip').classList.remove('is-on');
    M.people.splice(at, 0, n);
    A = OC.analyse(M);
    if (which === 'tree') openUnder(how === 'up' ? at : how === 'down' ? i : at);
    commit();
    refresh(true);
    // The new card brought into sight, then opened to edit with its name ready to type over.
    var c = CH[which], g = c.stage.querySelector('[data-k="p:' + n.id + '"]');
    if (g) {
      var r = g.getBoundingClientRect(), sr = c.scroll.getBoundingClientRect(), pad = 40;
      if (r.left < sr.left + pad) c.scroll.scrollLeft -= sr.left + pad - r.left;
      else if (r.right > sr.right - pad) c.scroll.scrollLeft += r.right - sr.right + pad;
      if (r.top < sr.top + pad) c.scroll.scrollTop -= sr.top + pad - r.top;
      else if (r.bottom > sr.bottom - pad) c.scroll.scrollTop += r.bottom - sr.bottom + pad;
    }
    ghost.hover = '';
    openPop(at, g || null);
    fresh[n.id] = nm;
    var f = $('personPop').querySelector('[data-f="name"]');
    if (f && document.activeElement === f) try { f.select(); } catch (e) {}
  }
  // The name of a row added from the chart, typed over: the rows that name it follow.
  function renameFresh(i) {
    var id = M.people[i].id, old = fresh[id], nv = tidy(M.people[i].name);
    if (old == null || !nv || key(nv) === key(old)) return;
    M.people.forEach(function (q) {
      if (q.id === id) return;
      if (key(q.mgr) === key(old)) q.mgr = nv;
      var co = OC.splitNames(q.coord);
      if (co.some(function (x) { return key(x) === key(old); })) q.coord = co.map(function (x) { return key(x) === key(old) ? nv : x; }).join('; ');
    });
    fresh[id] = nv;
  }

  /* ══ A person, edited where they are drawn ═════════════════════════════ */
  var pop = { id: '' };
  function popField(f, label, wide) {
    var p = M.people[popIndex()], v = p[f], ctl;
    if (PK_WORD[f]) return '<div class="pop-f' + (wide ? ' pop-wide' : '') + '"><span class="pop-l">' + label + '</span><span class="pop-ctl">' + pickerField(f, label) + '</span></div>';
    ctl = '<span class="pop-ctl"><input class="cell" data-f="' + f + '" value="' + esc(v) + '" aria-label="' + label + '" autocomplete="off" spellcheck="false"></span>';
    return '<label class="pop-f' + (wide ? ' pop-wide' : '') + '"><span class="pop-l">' + label + '</span>' + ctl + '</label>';
  }
  // The photo: a web address typed, or a picture chosen from the device (shown beside the box).
  function popPhoto() {
    var p = M.people[popIndex()], v = String(p.photo || ''), data = /^data:/i.test(v), ok = OC.safePhoto(v);
    return '<div class="pop-f pop-wide"><span class="pop-l">Photo</span><div class="pop-photo">' + (ok ? '<img alt="" src="' + esc(ok) + '">' : '') +
      '<span class="pop-ctl"><input class="cell" data-f="photo" value="' + esc(data ? '' : v) + '" placeholder="' + (data ? 'A picture from this device' : 'https://… or choose a picture') + '" aria-label="Photo web address" autocomplete="off" spellcheck="false"></span>' +
      SharedIcon.button('open', 'Choose a picture from this device', '', 'data-act="pick-photo"') +
      (tidy(v) ? SharedIcon.button('clear', 'Remove the photo', '', 'data-act="clear-photo"') : '') + '</div></div>';
  }
  // Level: a number, or empty for one below the line manager (its hint says which level that is).
  function popLevel(i) {
    var lw = OC.levelsOf(A).lv[i];
    return '<label class="pop-f"><span class="pop-l">Level</span><span class="pop-ctl"><input class="cell" type="number" data-f="level" value="' + esc(M.people[i].level) + '" min="1" max="' + OC.MAX_LEVEL + '" step="1" inputmode="numeric" placeholder="' + (lw ? 'Auto · ' + lw : 'Auto') + '" aria-label="Level in the hierarchy" autocomplete="off"></span></label>';
  }
  function popIndex() { for (var i = 0; i < M.people.length; i++) if (M.people[i].id === pop.id) return i; return -1; }
  function openPop(i, anchor) {
    var el = $('personPop'), p = M.people[i];
    pop.id = p.id;
    pick = p.id;
    markPicked();
    el.innerHTML = '<div class="pop-head"><span class="pop-kind">Person</span><strong data-pop-name>' + esc(tidy(p.name) || 'No name') + '</strong>' +
      SharedIcon.button('close', 'Close', 'pop-x', 'data-act="close"') + '</div><div class="pop-grid">' +
      popField('name', 'Name', true) + popField('title', 'Title', true) + popField('role', 'Role') + popField('team', 'Team') +
      popField('mgr', 'Line manager') + '<label class="pop-f pop-ms"><input type="checkbox" data-f="lead"' + (p.lead ? ' checked' : '') + '> Team leader</label>' +
      popField('coord', 'Coordinates with', true) + popField('loc', 'Location') + popLevel(i) + popPhoto() +
      '</div><ul class="pop-warn"></ul><div class="pop-foot">' +
      '<button type="button" class="btn-bare" data-act="table">Show in the table</button>' +
      '<button type="button" class="btn-bare" data-act="dup" data-icon="duplicate" title="A second row for this person, for another team or role">Add a team or role</button>' +
      '<button type="button" class="btn-bare pop-del" data-act="del" data-icon="trash" title="Delete this row">Delete</button></div>';
    SharedIcon.hydrate(el);
    fillPickers(el, 'people', i);
    fillPopWarn();
    el.hidden = false;
    var small = innerWidth < 600;
    el.classList.toggle('is-sheet', small);
    if (!small) {
      var r = anchor ? anchor.getBoundingClientRect() : { left: innerWidth / 2, right: innerWidth / 2, top: 80 }, w = el.offsetWidth, h = el.offsetHeight;
      var x = r.right + 12;
      if (x + w > innerWidth - 8) x = r.left - w - 12;
      if (x < 8) x = Math.max(8, Math.min(innerWidth - w - 8, r.left));
      el.style.left = x + 'px';
      el.style.top = Math.max(8, Math.min(innerHeight - h - 8, r.top - 10)) + 'px';
    } else { el.style.left = ''; el.style.top = ''; }
    var first = el.querySelector('[data-f="name"]');
    if (first && !small) first.focus({ preventScroll: true });
    placeGhost();
  }
  // The pop drawn again (a picture changed), beside its card where the chart shows one.
  function reopenPop(i) {
    var v = view(), g = v !== 'table' && CH[v].stage.querySelector('[data-k="p:' + M.people[i].id + '"]');
    openPop(i, g || null);
  }
  function closePop() {
    if (!pop.id) return;
    pkClose();
    pop.id = '';
    pick = '';
    fresh = {};
    $('personPop').hidden = true;
    markPicked();
    placeGhost();
  }
  function fillPopWarn() {
    var i = popIndex(), ul = $('personPop').querySelector('.pop-warn');
    if (i < 0) { closePop(); return; }
    if (ul) ul.innerHTML = (A.rowChecks.people[i] || []).map(function (c) { return '<li>' + esc(c.msg) + '</li>'; }).join('');
    fillPickers($('personPop'), 'people', i);
    var nm = $('personPop').querySelector('[data-pop-name]');
    if (nm) nm.textContent = tidy(M.people[i].name) || 'No name';
  }
  function wirePop() {
    var el = $('personPop'), t = 0;
    wirePickers(el);
    el.addEventListener('input', function (e) {
      var f = e.target.getAttribute('data-f'), i = popIndex();
      if (!f || i < 0 || e.target.classList.contains('pk-in')) return;
      M.people[i][f] = e.target.type === 'checkbox' ? e.target.checked : f === 'level' ? OC.levelOf(e.target.value) : e.target.value;
      if (f === 'name') renameFresh(i);
      clearTimeout(t);
      t = setTimeout(function () { refresh(true); }, 160);
    });
    el.addEventListener('change', function (e) {
      var f = e.target.getAttribute('data-f'), i = popIndex();
      if (!f || i < 0 || e.target.classList.contains('pk-in')) return;
      M.people[i][f] = e.target.type === 'checkbox' ? e.target.checked : f === 'level' ? OC.levelOf(e.target.value) : e.target.value;
      if (f === 'name') renameFresh(i);
      clearTimeout(t);
      commit();
      refresh(true);
    });
    el.addEventListener('click', function (e) {
      if (onPickClick(e)) return;
      var b = e.target.closest('[data-act]'), i = popIndex();
      if (!b || i < 0) return;
      var act = b.getAttribute('data-act');
      if (act === 'close') closePop();
      else if (act === 'table') { closePop(); goTo('people', i, 'name'); }
      else if (act === 'del') { closePop(); M.people.splice(i, 1); commit(); refresh(true); }
      else if (act === 'pick-photo') pickPhoto(i);
      else if (act === 'clear-photo') { M.people[i].photo = ''; commit(); refresh(true); reopenPop(i); }
      else if (act === 'dup') {
        var c = JSON.parse(JSON.stringify(M.people[i]));
        c.id = OC.uid('p'); c.lead = false;
        M.people.splice(i + 1, 0, c);
        commit();
        refresh(true);
        openPop(i + 1, null);
        var tm = $('personPop').querySelector('[data-f="team"]');
        if (tm) tm.focus();
      }
    });
    el.addEventListener('keydown', function (e) { if (onPickKey(e)) return; if (e.key === 'Escape') { e.preventDefault(); closePop(); } });
    document.addEventListener('pointerdown', function (e) {
      if (!pop.id || el.contains(e.target) || (pickEl() && pickEl().contains(e.target))) return;
      if (e.target.closest && e.target.closest('.oc-stage [data-k^="p:"], .oc-ghost')) return;
      closePop();
    }, true);
  }

  /* ══ Downloads: the chart as SVG or PNG, the organisation as Excel ═════ */
  function fileBase() { return (tidy(M.name) || 'organisation-chart').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'organisation-chart'; }
  function download(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function fontsReady() { return document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(); }
  function exportTitle(which) { return which === 'tree' ? $('treeTitle').textContent : $('matrixTitle').textContent; }
  function framed(which) {
    var th = theme();
    return OC.framed(scene(which, th), th, { title: exportTitle(which), mark: MARK });
  }
  function exportSvg(which) {
    var svg = '<?xml version="1.0" encoding="UTF-8"?>\n' + OC.toSvg(framed(which), { title: exportTitle(which), keys: false, idPrefix: 'x' + which });
    download(new Blob([svg], { type: 'image/svg+xml' }), fileBase() + (which === 'matrix' ? '-matrix' : '') + '.svg');
  }
  // Each picture loaded for the canvas; one that cannot be read there is left out, its initials showing.
  function loadImages(list) {
    var out = {};
    return Promise.all(list.map(function (src) {
      return new Promise(function (res) {
        var im = new Image();
        if (!/^data:/i.test(src)) im.crossOrigin = 'anonymous';
        var done = function (ok) { if (ok) out[src] = im; res(); };
        im.onload = function () { done(true); };
        im.onerror = function () { done(false); };
        setTimeout(function () { done(false); }, 6000);
        im.src = src;
      });
    })).then(function () { return out; });
  }
  function pngCanvas(which) {
    var fr = framed(which);
    return fontsReady().then(function () { return loadImages(OC.images(fr)); }).then(function (imgs) {
      var cv = OC.toCanvas(fr, 2, imgs);
      try { cv.getContext('2d').getImageData(0, 0, 1, 1); return cv; } catch (e) { return OC.toCanvas(fr, 2, {}); }
    });
  }
  function exportPng(which) {
    pngCanvas(which).then(function (cv) { cv.toBlob(function (b) { if (b) download(b, fileBase() + (which === 'matrix' ? '-matrix' : '') + '.png'); }, 'image/png'); });
  }
  function report(cls, title, items, undoTo) {
    var el = $('fileReport');
    el.className = 'file-report' + (cls ? ' ' + cls : '');
    el.innerHTML = '<h3>' + esc(title) + '</h3>' + (items.length ? '<ul>' + items.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '') +
      (undoTo ? '<button type="button" class="btn-secondary btn-sm fr-undo" data-act="undo">↶ Put back the organisation I had</button>' : '') +
      SharedIcon.button('close', 'Close', 'fr-close', 'data-act="close"');
    el.hidden = false;
    el.onclick = function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.getAttribute('data-act') === 'undo' && undoTo) { M = OC.clean(JSON.parse(undoTo)); markPreset(''); syncName(); commit(); refresh(true); }
      el.hidden = true;
    };
  }
  function wireFiles() {
    $('templateBtn').addEventListener('click', function () {
      var m = OC.blank();
      F.writeXlsx(m).then(function (b) { download(b, 'organisation-chart-template.xlsx'); });
    });
    $('downloadBtn').addEventListener('click', function () {
      F.writeXlsx(M).then(function (b) { download(b, fileBase() + '.xlsx'); }, function (e) { report('bad', 'The workbook could not be written.', [String(e && e.message || e)]); });
    });
    $('uploadBtn').addEventListener('click', function () { $('fileInput').value = ''; $('fileInput').click(); });
    $('fileInput').addEventListener('change', function () {
      var file = this.files && this.files[0];
      if (!file) return;
      var before = JSON.stringify(M);
      $('uploadBtn').classList.add('is-busy');
      F.readFile(file).then(function (out) {
        M = OC.clean(out.m);
        fold = {};
        markPreset('');
        syncName();
        commit();
        refresh(true);
        var r = out.report, items = r.errors.concat(r.warns, r.notes.slice(1));
        report(r.errors.length || r.warns.length ? 'warn' : '', r.notes[0] || 'Read.', items, before);
      }, function (e) {
        report('bad', 'This file could not be opened.', [String(e && e.message || e)]);
      }).then(function () { $('uploadBtn').classList.remove('is-busy'); });
    });
    $('photoInput').addEventListener('change', function () {
      var file = this.files && this.files[0], i = photoFor;
      if (!file || !M.people[i]) return;
      readPhoto(file).then(function (url) {
        M.people[i].photo = url;
        commit();
        refresh(true);
        if (pop.id && popIndex() === i) reopenPop(i);
      }, function (e) { report('bad', 'The picture could not be used.', [e.message]); });
    });
  }

  /* ══ Quick Starts, the name, full screen ═══════════════════════════════ */
  function markPreset(k) {
    document.querySelectorAll('.quick-start-btn[data-preset]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-preset') === k); });
  }
  function syncName() { $('orgName').value = M.name || ''; }
  function loadPreset(k) {
    if (Q.keys.indexOf(k) < 0) return false;
    M = Q.build(k);
    fold = {};
    markPreset(k);
    syncName();
    sel = { people: 0, roles: 0, teams: 0 };
    CH.tree.user = CH.matrix.user = false;
    commit();
    refresh(true);
    return true;
  }
  function toggleFull(on) {
    var ws = $('workspace');
    on = on == null ? !ws.classList.contains('is-full') : on;
    ws.classList.toggle('is-full', on);
    document.documentElement.classList.toggle('ws-full-open', on);
    $('fullBtn').setAttribute('aria-pressed', on ? 'true' : 'false');
    CH.tree.dirty = CH.matrix.dirty = true;
    if (!CH.tree.user || !CH.matrix.user) drawShown();
  }
  function wirePage() {
    document.querySelectorAll('.quick-start-btn[data-preset]').forEach(function (b) {
      b.addEventListener('click', function () { closePop(); loadPreset(b.getAttribute('data-preset')); });
    });
    $('clearBtn').addEventListener('click', function () {
      closePop();
      M = OC.blank();
      M.people.push(OC.person({}));
      fold = {};
      markPreset('');
      syncName();
      side = 'people';
      $('sideSel').value = 'people';
      commit();
      refresh(true);
      setView('table');
      focusCell(0, 'name');
    });
    $('orgName').addEventListener('input', function () { M.name = this.value.slice(0, 120); updateSummary(); CH.tree.dirty = CH.matrix.dirty = true; if (persist) persist.schedule(); });
    $('orgName').addEventListener('change', commit);
    $('viewSel').addEventListener('change', function () { setView($('viewSel').value); });
    ['tColour', 'tCoord', 'tStack', 'tBoxes'].forEach(function (id) { $(id).addEventListener('change', function () { CH.tree.dirty = true; drawShown(); updateAssumptions(); }); });
    $('tFit').addEventListener('change', function () { setFit($('tFit').value); });
    $('tCompactBtn').addEventListener('click', function () { setFit(fitOf() ? '' : lastFit); });
    $('tCompactChev').addEventListener('click', compactMenu);
    $('tFoldBtn').addEventListener('click', function () {
      var open = allOpen();
      fold = {};
      $('tLevels').value = open ? '1' : '';
      CH.tree.dirty = true;
      drawShown();
      updateAssumptions();
      syncFold();
      if (persist) persist.schedule();
    });
    $('chartStyle').addEventListener('change', function () { CH.tree.dirty = CH.matrix.dirty = true; drawShown(); if (view() === 'table') updateCalc(); });
    // Levels and Per cell redraw as they are typed, and tidy the box when it is left.
    [['tLevels', 'tree', levels], ['mCell', 'matrix', perCell]].forEach(function (b) {
      var el = $(b[0]);
      el.addEventListener('input', function () { if (b[1] === 'tree') fold = {}; CH[b[1]].dirty = true; drawShown(); updateAssumptions(); if (b[1] === 'tree') syncFold(); });
      el.addEventListener('change', function () {
        var n = b[2]();
        if (String(n || '') !== el.value) { el.value = n ? String(n) : ''; if (persist) persist.schedule(); }
        CH[b[1]].dirty = true; drawShown(); updateAssumptions();
        if (b[1] === 'tree') syncFold();
      });
    });
    ['mAxis', 'mColour'].forEach(function (id) { $(id).addEventListener('change', function () { CH.matrix.dirty = true; updateSummary(); drawShown(); updateAssumptions(); }); });
    $('fullBtn').addEventListener('click', function () { toggleFull(); });
    $('checkList').addEventListener('click', function (e) {
      var g = e.target.closest('[data-go]'), fx = e.target.closest('[data-fix]');
      if (fx) {
        var nm = fx.getAttribute('data-name'), f = fx.getAttribute('data-fix');
        (f === 'role' ? M.roles : M.teams).push(f === 'role' ? { id: OC.uid('r'), name: nm, group: '', colour: '' } : { id: OC.uid('t'), name: nm, colour: '' });
        commit();
        refresh(true);
        return;
      }
      if (g) { var p = g.getAttribute('data-go').split(':'); goTo(p[0], +p[1], p[2]); }
    });
    ['treeNote', 'matrixNote'].forEach(function (id) {
      $(id).addEventListener('click', function (e) { if (e.target.closest('[data-show-checks]')) { setView('table'); $('checks').scrollIntoView({ block: 'nearest' }); } });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && $('workspace').classList.contains('is-full') && !pop.id && $('displayModal').hidden) { toggleFull(false); return; }
      var a = document.activeElement, tag = a && a.tagName;
      if (a && (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || a.isContentEditable)) return;
      var mod = e.ctrlKey || e.metaKey, lower = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (mod && lower === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (mod && lower === 'y') { e.preventDefault(); redo(); }
    });
    var rq = false;
    window.addEventListener('resize', function () {
      if (rq) return;
      rq = true;
      requestAnimationFrame(function () { rq = false; ['tree', 'matrix'].forEach(function (w) { if (!CH[w].user) CH[w].dirty = true; }); drawShown(); });
    });
    // Day and night: the charts take the page's colours.
    new MutationObserver(function () { CH.tree.dirty = CH.matrix.dirty = true; drawShown(); if (view() === 'table') updateCalc(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  /* ══ An AI assistant's link (SharedAgent): name, people, roles, teams or json ══
     people=Name:Title:Role:Team:Lead:Line manager:Coordinates with:Location;...
       (Lead 1 for a team leader; Coordinates with names separated by ,)
     roles=Role name:Role group:Role colour;...   teams=Team:Team colour;...
       (a colour is a hex code, 3A71C8, with or without its #, written %23 in a link)
     Each list replaces its sheet whole. Without qs or json, people= starts an organisation of
     its own; roles and teams the people name but the lists leave out are added to them.   */
  var AGENT_MAX = 2000, agentJob = null;
  function agentLine(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 120); }
  function agentDecode(s) {
    s = String(s == null ? '' : s).replace(/\+/g, ' ');
    try { return decodeURIComponent(s).trim(); } catch (e) {
      return s.replace(/(?:%[0-9A-Fa-f]{2})+/g, function (m) { try { return decodeURIComponent(m); } catch (e2) { return m; } }).trim();
    }
  }
  function agentList(raw) {
    return String(raw == null ? '' : raw).replace(/%3A/gi, ':').replace(/%3B/gi, ';').split(';')
      .map(function (it) { return it.split(':').map(agentDecode); })
      .filter(function (parts) { return parts.join('') !== ''; });
  }
  // A colour in a link: a hex code, its # optional. Anything else is reported and left to the palette.
  function agentColour(v, where, api) {
    v = agentLine(v, 20);
    if (!v) return '';
    var hx = OC.hex(v);
    if (!hx) api.error(where + ': colour "' + v + '" is not a hex code such as 3A71C8, so the palette gives it one');
    return hx;
  }
  function agentDefer(kind) {
    return function (raw) { var res = { value: '' }; (agentJob = agentJob || {})[kind] = { raw: String(raw == null ? '' : raw), res: res }; return res; };
  }
  function agentSum(m) {
    var a = OC.analyse(m);
    return plural(a.entries, 'row') + ': ' + plural(a.persons, 'person', 'people') + ' in ' + plural(a.teams.filter(function (t) { return t.entries; }).length, 'team');
  }
  function agentKeep(m, extra) {
    Object.keys(extra).forEach(function (k) { delete extra[k]; });
    Object.assign(extra, JSON.parse(JSON.stringify(m)));
  }
  function agentAdded(m, api, res) {
    var add = OC.addMissing(m), bits = [];
    if (add.roles.length) bits.push('added to Roles: ' + andList(add.roles.slice(0, 6)) + (add.roles.length > 6 ? ' and ' + (add.roles.length - 6) + ' more' : ''));
    if (add.teams.length) bits.push('added to Team: ' + andList(add.teams.slice(0, 6)) + (add.teams.length > 6 ? ' and ' + (add.teams.length - 6) + ' more' : ''));
    if (bits.length && res) res.value += '; ' + bits.join('; ');
  }
  function agentJson(obj, extra, api) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || !Array.isArray(obj.people)) {
      api.error('json: needs the organisation as the tool saves it, {"name","people":[...],"roles":[...],"teams":[...]}');
      return false;
    }
    var m = OC.clean(obj);
    if (m.people.length > AGENT_MAX) { api.error('json: only the first ' + AGENT_MAX + ' people rows were used'); m.people = m.people.slice(0, AGENT_MAX); }
    var res = { value: agentSum(m) };
    agentAdded(m, api, res);
    agentKeep(m, extra);
    return res;
  }
  function agentPatch(extra, api) {
    var job = agentJob;
    agentJob = null;
    if (!job) return;
    var m = OC.clean(extra);
    if (job.people && !api.given('qs') && !api.given('json')) m = OC.blank();
    if (job.name) { m.name = agentLine(agentDecode(job.name.raw), 120); job.name.res.value = m.name || '(no name)'; }
    if (job.roles) {
      var rl = agentList(job.roles.raw);
      if (rl.length > 400) { api.error('roles: only the first 400 were used'); rl = rl.slice(0, 400); }
      m.roles = [];
      rl.forEach(function (p, i) {
        if (p.length > 3) { api.error('roles row ' + (i + 1) + ' has ' + p.length + ' fields and a row has at most 3 (Role name, Role group, Role colour), so it was skipped. A name may not hold : or ;'); return; }
        m.roles.push({ id: OC.uid('r'), name: agentLine(p[0], 80), group: agentLine(p[1] || '', 80), colour: agentColour(p[2], 'roles row ' + (i + 1), api) });
      });
      job.roles.res.value = plural(m.roles.length, 'role') + ' in ' + plural(uniq(m.roles.map(function (r) { return r.group; })).length, 'group');
    }
    if (job.teams) {
      var tl = agentList(job.teams.raw);
      if (tl.length > 400) { api.error('teams: only the first 400 were used'); tl = tl.slice(0, 400); }
      m.teams = [];
      tl.forEach(function (p, i) {
        if (p.length > 2) { api.error('teams row ' + (i + 1) + ' has ' + p.length + ' fields and a row has at most 2 (Team name, Team colour), so it was skipped. A name may not hold : or ;'); return; }
        m.teams.push({ id: OC.uid('t'), name: agentLine(p[0], 80), colour: agentColour(p[1], 'teams row ' + (i + 1), api) });
      });
      job.teams.res.value = plural(m.teams.length, 'team');
    }
    if (job.people) {
      var pl = agentList(job.people.raw);
      if (pl.length > AGENT_MAX) { api.error('people: only the first ' + AGENT_MAX + ' rows were used'); pl = pl.slice(0, AGENT_MAX); }
      m.people = [];
      pl.forEach(function (p, i) {
        if (p.length > 9) { api.error('people row ' + (i + 1) + ' has ' + p.length + ' fields and a row has at most 9 (Name, Title, Role, Team, Lead, Line manager, Coordinates with, Location, Level), so it was skipped. A name may not hold : or ;'); return; }
        var c = p.concat(['', '', '', '', '', '', '', '', '']), lead = c[4].trim(), lvl = c[8].trim();
        if (lvl && !OC.levelOf(lvl)) api.error('people row ' + (i + 1) + ': Level "' + agentLine(lvl, 20) + '" is not a whole number from 1 to ' + OC.MAX_LEVEL + ', so the card was drawn one below its line manager');
        if (lead && !OC.truthy(lead) && !/^(0|no|n|false|-)$/i.test(lead)) api.error('people row ' + (i + 1) + ': Lead "' + agentLine(lead, 20) + '" is not 1 or empty, so it was read as not a team leader');
        m.people.push(OC.person({ name: agentLine(c[0], 80), title: agentLine(c[1], 120), role: agentLine(c[2], 80), team: agentLine(c[3], 80), lead: OC.truthy(lead),
          mgr: agentLine(c[5], 80), coord: c[6].split(/[,;]/).map(function (x) { return agentLine(x, 80); }).filter(Boolean).join('; '), loc: agentLine(c[7], 80), level: OC.levelOf(lvl) }));
      });
      job.people.res.value = agentSum(m);
    }
    agentAdded(m, api, job.people ? job.people.res : job.roles ? job.roles.res : job.teams ? job.teams.res : null);
    agentKeep(m, extra);
  }
  function agentDescribe(k) {
    var d = { name: ['Organisation name', 'orgName'], people: ['People', 'workspace'], roles: ['Roles', 'workspace'], teams: ['Teams', 'workspace'], json: ['Organisation', 'workspace'] };
    return Object.prototype.hasOwnProperty.call(d, k) ? { label: d[k][0], el: $(d[k][1]) } : null;
  }
  if (window.SharedAgent) SharedAgent.register({
    tool: TOOL,
    preset: function (k) { return loadPreset(k) ? Q.label(k) : false; },
    compact: { name: agentDefer('name'), people: agentDefer('people'), roles: agentDefer('roles'), teams: agentDefer('teams') },
    json: agentJson,
    patch: agentPatch,
    describe: agentDescribe
  });
  // The organisation in the link's own syntax: the AI docs print the Quick Starts so, and the checks read it back.
  function compactOf(m) {
    function cell(v) { return String(v == null ? '' : v); }
    return {
      name: m.name,
      people: m.people.map(function (p) { return [p.name, p.title, p.role, p.team, p.lead ? '1' : '', p.mgr, OC.splitNames(p.coord).join(','), p.loc, p.level].map(cell).join(':').replace(/:+$/, ''); }).join(';'),
      roles: m.roles.map(function (r) { return (cell(r.name) + ':' + cell(r.group) + ':' + OC.hex(r.colour).slice(1)).replace(/:+$/, ''); }).join(';'),
      teams: m.teams.map(function (t) { return (cell(t.name) + ':' + OC.hex(t.colour).slice(1)).replace(/:+$/, ''); }).join(';')
    };
  }
  window.OC_QS = {
    keys: function () { return Q.keys.slice(); },
    label: function (k) { return Q.label(k); },
    preset: function (k) { var m = Q.build(k), a = OC.analyse(m); return Object.assign(compactOf(m), { rows: a.entries, persons: a.persons, teamCount: a.teams.length, roleCount: a.roles.length, tops: a.roots.map(function (i) { return tidy(m.people[i].name); }) }); }
  };
  window.OC_AGENT = { state: function () { var a = OC.analyse(M); return Object.assign(compactOf(M), { rows: a.entries, persons: a.persons, view: view() }); } };

  /* ══ Start ═════════════════════════════════════════════════════════════ */
  SharedIcon.hydrate(document);
  if (window.SharedSeg) [['viewSel', 'View'], ['sideSel', 'Sheet'], ['mAxis', 'Across']].forEach(function (p) {
    var seg = SharedSeg.fromSelect($(p[0]), { labelOf: function (o) { return o.textContent; }, ariaLabel: p[1], className: 'ps-seg' });
    if (seg) seg.group.setAttribute('data-seg-fit', 'off');
  });
  wireTable();
  ['tree', 'matrix'].forEach(wireChart);
  wirePop();
  wireFiles();
  wirePage();
  wireDisplay();

  var restored = false;
  function afterLoad() {
    A = OC.analyse(M);
    syncName();
    side = COLS[$('sideSel').value] ? $('sideSel').value : 'people';
    CH.tree.user = CH.matrix.user = false;
    resetHistory();
    tableDirty = true;
    lastFit = fitOf() || '16:9';
    syncCompact();
    syncDisplay();
    refresh(true);
    setView(view());
  }
  if (window.Persist) {
    persist = Persist.init(TOOL, {
      extra: {
        save: function () { var f = foldNow(); return Object.keys(f).length ? Object.assign({}, M, { fold: f }) : M; },
        restore: function (o) { if (o && typeof o === 'object' && Array.isArray(o.people)) { M = OC.clean(o); foldFrom(o.fold); restored = true; markPreset(''); } }
      },
      onRestore: afterLoad
    });
  }
  if (window.SharedShare) {
    // A Share link or an embed carries the organisation; a picture from the device stays behind.
    SharedShare.state({
      save: function () {
        var s = persist ? persist.snapshot() : { __extra: JSON.parse(JSON.stringify(M)) };
        if (s.__extra && Array.isArray(s.__extra.people)) s.__extra.people.forEach(function (p) { if (/^data:/i.test(String(p.photo || ''))) p.photo = ''; });
        return s;
      },
      load: function (blob) { if (persist) persist.load(blob); },
      sync: true
    });
    ['tree', 'matrix'].forEach(function (w) {
      SharedShare.view(w + 'Stage', { save: function () { return {}; }, load: function () { setView(w); } });
      if (SharedShare.fit) SharedShare.fit(w + 'Stage', function (width) {
        var c = CH[w];
        if (!c.sc || c.dirty) c.sc = scene(w);
        return (c.sc.H + 56) * Math.min(width / (c.sc.W + 56), 1.5);
      });
    });
  }
  if (!restored) {
    markPreset('software');
    syncName();
    syncCompact();
    syncDisplay();
    side = COLS[$('sideSel').value] ? $('sideSel').value : 'people';
    resetHistory();
    refresh(true);
    setView(view());
  }
  // A guide's link opens a Quick Start (#preset=<key>); the address then drops it, so a reload keeps the reader's changes.
  function presetFromHash() {
    var h = /(?:^#|&)preset=([\w-]+)/.exec(location.hash);
    if (!h || EMBED || Q.keys.indexOf(h[1]) < 0) return;
    loadPreset(h[1]);
    try { history.replaceState(null, '', location.pathname + location.search + location.hash.replace(/([#&])preset=[\w-]+&?/, '$1').replace(/[#&]$/, '')); } catch (x) {}
  }
  presetFromHash();
  window.addEventListener('hashchange', presetFromHash);
  fontsReady().then(function () { mcache = {}; CH.tree.dirty = CH.matrix.dirty = true; drawShown(); });

  // What the tour (tour.js) and the guide's demos read and set.
  window.OCApp = {
    model: function () { return JSON.parse(JSON.stringify(M)); },
    load: function (o) { closePop(); M = OC.clean(o); fold = {}; markPreset(''); syncName(); resetHistory(); refresh(true); return true; },
    preset: function (k) { closePop(); return loadPreset(k); },
    view: function (v) { if (v) setView(v); return view(); },
    side: function (s) { if (s) { setView('table'); setSide(s); } return side; },
    openPerson: function (name) {
      var i = M.people.findIndex(function (p) { return key(p.name) === key(name); });
      if (i < 0) return false;
      if (view() === 'table') setView('tree');
      var g = CH[view()].stage.querySelector('[data-k="p:' + M.people[i].id + '"]');
      if (g) g.scrollIntoView({ block: 'center', inline: 'center' });
      openPop(i, g);
      return true;
    },
    closePerson: closePop
  };
})();
