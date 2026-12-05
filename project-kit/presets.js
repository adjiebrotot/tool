/* Project tools: the Quick Start projects, shared by the Gantt Chart Maker,
   the Project Schedule Network Diagram Maker and the S-Curve Generator.

   Each is dated from today, so it always reads as a project under way: the
   project starts far enough back that today, its status date, falls part
   way through (at the share `at` of its planned length), and the work
   before today has actuals. The actuals are made by playing the project
   forward to today, task by task in the order the links allow: a task
   starts when its predecessors let it (late by `d` working days), takes its
   Duration (plus `o` days, minus for early), and is done, under way (its %
   complete the share of its days gone, unless `p` gives it) or not started
   by today. `h` holds a task that should have started, so it is flagged.
   `r` gives what a task really used, where it differs from the plan.

   A row: [level, name, duration, milestone, predecessors, resources, deadline, act]
     deadline  days after the task's planned finish (negative: before it, so
               the plan misses it), as a calendar date once dated.
     act       { d, o, p, h, r } as above, or nothing (as planned).
   Loaded as window.PSPresets, or in Node through module.exports.          */
(function (global) {
  'use strict';
  var PS = global.PSched || (typeof require === 'function' ? require('./engine.js') : null);
  var HOL = global.PSHolidays || (typeof require === 'function' ? require('./holidays.js') : null);

  var LIST = {
    house: {
      name: 'Two-storey house build', at: 0.5, cal: { mode: 'business', weekend: [6, 0], hol: 'wa-2027' }, weightBy: 'cost', cur: 'A$',
      res: [['Crew', 'man', 6, 480], ['Electrician', 'man', 1, 650], ['Crane', 'machine', 1, 1400], ['Budget', 'money', 200000]],
      rows: [
        [0, 'Design and approvals'],
        [1, 'Architect drawings', 10, 0, '', 'Budget[12000]', null, { o: 2 }],
        [1, 'Building permit', 15, 0, '1.1'],
        [1, 'Permit approved', 0, 1, '1.2'],
        [0, 'Groundworks'],
        [1, 'Site clearing', 3, 0, '1.3', 'Crew[3], Budget[4000]'],
        [1, 'Foundations', 8, 0, '2.1', 'Crew[4], Budget[22000]', null, { d: 1, r: 'Crew[4], Budget[24500]' }],
        [1, 'Slab pour', 2, 0, '2.2', 'Crew[4], Budget[15000]'],
        [0, 'Structure'],
        [1, 'Wall framing', 12, 0, '2.3FS+5', 'Crew[4], Crane, Budget[30000]', null, { o: 3, r: 'Crew[5]' }],
        [1, 'Roof trusses and cover', 8, 0, '3.1', 'Crew[3], Crane, Budget[26000]'],
        [1, 'Windows and doors', 5, 0, '3.2', 'Crew[2], Budget[11000]', 4],
        [1, 'Lock-up', 0, 1, '3.3'],
        [0, 'Services'],
        [1, 'Plumbing rough-in', 6, 0, '3.2', 'Crew[1], Budget[9000]'],
        [1, 'Electrical rough-in', 6, 0, '4.1SS+2', 'Electrician, Budget[8000]'],
        [0, 'Finishes'],
        [1, 'Insulation and plasterboard', 10, 0, '3.4, 4.1, 4.2', 'Crew[3], Budget[14000]'],
        [1, 'Kitchen and bathrooms', 9, 0, '5.1', 'Crew[2], Budget[28000]'],
        [1, 'Painting', 6, 0, '5.1', 'Crew[2], Budget[6000]'],
        [1, 'Flooring', 4, 0, '5.3FF+2', 'Crew[2], Budget[9000]'],
        [1, 'Final inspection', 1, 0, '5.2, 5.4'],
        [1, 'Handover', 0, 1, '5.5', '', -2]
      ]
    },
    software: {
      name: 'Mobile app release', at: 0.55, cal: { mode: 'business', weekend: [6, 0] }, weightBy: 'cost', cur: '$',
      res: [['Product owner', 'man', 1, 900], ['Developers', 'man', 4, 820], ['Designers', 'man', 1, 760], ['Testers', 'man', 2, 640]],
      rows: [
        [0, 'Discovery'],
        [1, 'Requirements workshops', 5, 0, '', 'Product owner, Developers[1]'],
        [1, 'User research', 8, 0, '1.1SS+2', 'Designers', null, { o: -2 }],
        [1, 'Scope signed off', 0, 1, '1.1, 1.2', 'Product owner'],
        [0, 'Design'],
        [1, 'Wireframes and UI', 10, 0, '1.3', 'Designers'],
        [1, 'Architecture', 5, 0, '1.3', 'Developers[2]', null, { o: -1 }],
        [0, 'Build'],
        [1, 'Backend API', 15, 0, '2.2', 'Developers[2]', null, { o: 4, r: 'Developers[3]' }],
        [1, 'App screens', 14, 0, '2.1, 3.1SS+4', 'Developers[1]'],
        [1, 'Payments integration', 6, 0, '3.1', 'Developers[1]'],
        [0, 'Test and launch'],
        [1, 'System testing', 8, 0, '3.2, 3.3', 'Testers[2]'],
        [1, 'Bug fixing', 7, 0, '4.1SS+3', 'Developers[2]'],
        [1, 'Release candidate', 0, 1, '4.1, 4.2'],
        [1, 'Store review', 4, 0, '4.3'],
        [1, 'Launch', 0, 1, '4.4', 'Product owner', 3]
      ]
    },
    event: {
      name: 'Industry conference', at: 0.4, cal: { mode: 'calendar' }, weightBy: 'duration', cur: '$',
      res: [['Organisers', 'man', 2], ['Budget', 'money', 35000]],
      rows: [
        [0, 'Planning'],
        [1, 'Set budget and goals', 3, 0, '', 'Organisers[2]'],
        [1, 'Book the venue', 10, 0, '1.1', 'Organisers, Budget[15000]', null, { o: 2, r: 'Budget[16800]' }],
        [1, 'Venue confirmed', 0, 1, '1.2'],
        [0, 'Programme'],
        [1, 'Invite speakers', 15, 0, '1.1', 'Organisers', null, { o: 5 }],
        [1, 'Build the agenda', 5, 0, '2.1', 'Organisers'],
        [0, 'Promotion'],
        [1, 'Website and tickets', 6, 0, '1.3', 'Organisers, Budget[3000]', null, { h: 1 }],
        [1, 'Marketing campaign', 21, 0, '3.1SS+2', 'Organisers, Budget[6000]'],
        [1, 'Registration opens', 0, 1, '3.1'],
        [0, 'Delivery'],
        [1, 'Catering and AV', 5, 0, '1.3, 2.2', 'Budget[12000]'],
        [1, 'Rehearsal', 1, 0, '4.1, 2.2', 'Organisers[2]'],
        [1, 'Conference days', 2, 0, '4.2, 3.2', '', 0]
      ]
    },
    fitout: {
      name: 'Office fit-out, level 3', at: 0.5, cal: { mode: 'business', weekend: [6, 0], hol: 'nsw-2027' }, weightBy: 'cost', cur: 'A$',
      res: [['Budget', 'money', 520000]],
      rows: [
        [0, 'Pre-construction'],
        [1, 'Site survey', 3, 0, '', 'Budget[6000]'],
        [1, 'Design and documentation', 10, 0, '1.1', 'Budget[38000]'],
        [1, 'Building approval', 8, 0, '1.2', 'Budget[9000]'],
        [0, 'Construction'],
        [1, 'Strip-out', 5, 0, '1.3', 'Budget[24000]', null, { r: 'Budget[27500]' }],
        [1, 'Partitions and framing', 10, 0, '2.1', 'Budget[68000]', null, { d: 2 }],
        [1, 'Ceilings', 8, 0, '2.2SS+4', 'Budget[46000]'],
        [1, 'Electrical and lighting', 12, 0, '2.2SS+3', 'Budget[72000]', null, { o: 3 }],
        [1, 'Data cabling', 6, 0, '2.4SS+4', 'Budget[31000]'],
        [1, 'Air conditioning', 10, 0, '2.2', 'Budget[84000]'],
        [0, 'Finishes'],
        [1, 'Painting', 5, 0, '2.3, 2.4', 'Budget[18000]'],
        [1, 'Flooring', 6, 0, '3.1', 'Budget[41000]'],
        [1, 'Joinery', 8, 0, '2.3', 'Budget[52000]'],
        [1, 'Furniture install', 4, 0, '3.2, 3.3', 'Budget[18000]'],
        [1, 'Practical completion', 0, 1, '3.4, 2.5', '', 5]
      ]
    },
    textbook: {
      name: 'Critical path exercise', at: 0, cal: { mode: 'calendar' }, weightBy: 'duration',
      res: [],
      rows: [
        [0, 'A', 4, 0, ''],
        [0, 'B', 3, 0, ''],
        [0, 'C', 5, 0, '1'],
        [0, 'D', 6, 0, '1, 2'],
        [0, 'E', 3, 0, '3'],
        [0, 'F', 3, 0, '3, 4'],
        [0, 'G', 2, 0, '5, 6']
      ]
    }
  };

  function asgOf(text, resByName) {
    var out = [];
    if (text) PS.parseAssignText(text).items.forEach(function (it) {
      var res = resByName[it.name.toLowerCase()];
      if (res) out.push({ r: res.id, q: it.q });
    });
    return out;
  }

  /* The project, dated from today (a day number; the real today when left
     out). Its status date is left blank, which reads as today, so it stays
     under way on any day it is opened. */
  function build(key, today) {
    var spec = LIST[key];
    if (!spec) return null;
    var td = today != null ? today : PS.today();
    var cal = { mode: spec.cal.mode, weekend: (spec.cal.weekend || [6, 0]).slice(), hol: spec.cal.hol && HOL ? HOL.hol(spec.cal.hol) : [], lieu: false };
    var id = 1, project = { v: 3, name: spec.name, start: '', status: '', cal: cal, weightBy: spec.weightBy || 'cost', cur: spec.cur || '', rows: [], links: [], res: [], nextId: 1 };
    var resByName = {};
    spec.res.forEach(function (r) {
      var o = { id: id++, name: r[0], type: r[1], cap: r[2] == null ? null : r[2], price: r[3] == null ? null : r[3], from: '', to: '' };
      project.res.push(o); resByName[r[0].toLowerCase()] = o;
    });
    spec.rows.forEach(function (r) {
      var row = { id: id++, lvl: r[0], name: r[1], deadline: '', dur: r[2] == null ? null : r[2], ms: !!r[3], asg: asgOf(r[5], resByName), col: false };
      project.rows.push(row);
    });
    var ol = PS.outline(project.rows), byCode = {};
    project.rows.forEach(function (row, i) { byCode[ol.code[i]] = row.id; });
    spec.rows.forEach(function (r, i) {
      if (!r[4]) return;
      PS.parseLinkText(r[4]).links.forEach(function (L) {
        if (byCode[L.code]) project.links.push({ from: byCode[L.code], to: project.rows[i].id, type: L.type, lag: L.lag });
      });
    });
    project.nextId = id;

    // The start: far enough back that today is the share `at` of the way through.
    var C = PS.calendar(cal);
    project.start = PS.iso(td);
    var S = PS.schedule(project, { today: td });
    var start = C.day(C.idx(td) - Math.round(spec.at * S.spanW));
    // On a Monday: the one before, or for a project not yet started, the next one.
    if (spec.at > 0) start -= (PS.dow(start) + 6) % 7;
    else start = td + (8 - PS.dow(td)) % 7;
    project.start = PS.iso(start);
    S = PS.schedule(project, { today: td });
    spec.rows.forEach(function (r, i) {
      if (r[6] == null || !project.rows[i] || S.rows[i].isParent) return;
      project.rows[i].deadline = PS.iso(PS.finishShown(S.rows[i]) + r[6]);
    });
    if (spec.at <= 0) return project;

    // The actuals: the project played forward to today.
    var SD = td, ddW = C.idx(SD + 1);
    S = PS.schedule(project, { today: td });
    S.order.slice().forEach(function (k) {
      var spec8 = spec.rows[k][7] || {}, row = project.rows[k];
      S = PS.schedule(project, { today: td });
      var x = S.rows[k], s0 = x.should + (spec8.d || 0);
      if (spec8.h) return;
      if (x.D === 0) {
        var when = C.bnd(s0, x.shouldEnd) - (x.shouldEnd ? 1 : 0);
        if (when <= SD) { row.aStart = row.aFinish = PS.iso(when); row.pct = 100; }
        return;
      }
      var as = C.day(s0);
      if (as > SD) return;
      var len = Math.max(1, x.D + (spec8.o || 0)), fin = C.day(s0 + len - 1);
      row.aStart = PS.iso(as);
      if (spec8.r) row.aAsg = asgOf(spec8.r, resByName);
      if (fin <= SD && spec8.p == null) { row.aFinish = PS.iso(fin); row.pct = 100; return; }
      var gone = Math.max(0, ddW - s0);
      row.pct = spec8.p != null ? spec8.p : Math.max(5, Math.min(95, Math.round(gone / len * 100 / 5) * 5));
    });
    return project;
  }

  var api = { build: build, keys: Object.keys(LIST), list: LIST };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.PSPresets = api;
})(typeof window !== 'undefined' ? window : globalThis);
