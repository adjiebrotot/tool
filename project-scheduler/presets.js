/* Project Scheduler: the Quick Start projects.

   Each is written as a table, the way a reader would type it: a level, the
   name, Start, Finish, Duration, Milestone, Predecessors (by WBS code, as in
   the Predecessors column), Resources and Deadline. build() turns one into a
   project.
   Loaded as window.PSPresets, or in Node through module.exports. */
(function (global) {
  'use strict';
  var PS = global.PSched || (typeof require === 'function' ? require('./engine.js') : null);

  //          lvl, name,                          start,        finish,       dur, ms, predecessors,     resources, deadline
  var LIST = {
    house: {
      name: 'Two-storey house build', start: '2027-03-01',
      res: [['Crew', 'man', 6], ['Electrician', 'man', 1], ['Crane', 'machine', 1, '2027-04-19', '2027-05-28'], ['Budget', 'money', 200000]],
      rows: [
        [0, 'Design and approvals'],
        [1, 'Architect drawings', '2027-03-01', '', 14, 0, '', 'Budget[12000]'],
        [1, 'Building permit', '', '', 21, 0, '1.1'],
        [1, 'Permit approved', '', '', 0, 1, '1.2'],
        [0, 'Groundworks'],
        [1, 'Site clearing', '', '', 3, 0, '1.3', 'Crew[3], Budget[4000]'],
        [1, 'Foundations', '', '', 8, 0, '2.1', 'Crew[4], Budget[22000]'],
        [1, 'Slab pour', '', '', 2, 0, '2.2', 'Crew[4], Budget[15000]'],
        [0, 'Structure'],
        [1, 'Wall framing', '', '', 12, 0, '2.3FS+7', 'Crew[4], Crane, Budget[30000]'],
        [1, 'Roof trusses and cover', '', '', 8, 0, '3.1', 'Crew[3], Crane, Budget[26000]'],
        [1, 'Windows and doors', '', '', 5, 0, '3.2', 'Crew[2], Budget[11000]', '2027-05-17'],
        [1, 'Lock-up', '', '', 0, 1, '3.3'],
        [0, 'Services'],
        [1, 'Plumbing rough-in', '', '', 6, 0, '3.2', 'Crew[1], Budget[9000]'],
        [1, 'Electrical rough-in', '', '', 6, 0, '4.1SS+2', 'Electrician, Budget[8000]'],
        [0, 'Finishes'],
        [1, 'Insulation and plasterboard', '', '', 10, 0, '3.4, 4.1, 4.2', 'Crew[3], Budget[14000]'],
        [1, 'Kitchen and bathrooms', '', '', 9, 0, '5.1', 'Crew[2], Budget[28000]'],
        [1, 'Painting', '', '', 6, 0, '5.1', 'Crew[2], Budget[6000]'],
        [1, 'Flooring', '', '', 4, 0, '5.3FF+2', 'Crew[2], Budget[9000]'],
        [1, 'Final inspection', '', '', 1, 0, '5.2, 5.4'],
        [1, 'Handover', '', '', 0, 1, '5.5', '', '2027-06-25']
      ]
    },
    software: {
      name: 'Mobile app release', start: '2027-02-01',
      res: [['Product owner', 'man', 1], ['Developers', 'man', 4], ['Designers', 'man', 1], ['Testers', 'man', 2]],
      rows: [
        [0, 'Discovery'],
        [1, 'Requirements workshops', '2027-02-01', '', 5, 0, '', 'Product owner, Developers[1]'],
        [1, 'User research', '', '', 8, 0, '1.1SS+2', 'Designers'],
        [1, 'Scope signed off', '', '', 0, 1, '1.1, 1.2', 'Product owner'],
        [0, 'Design'],
        [1, 'Wireframes and UI', '', '', 10, 0, '1.3', 'Designers'],
        [1, 'Architecture', '', '', 5, 0, '1.3', 'Developers[2]'],
        [0, 'Build'],
        [1, 'Backend API', '', '', 15, 0, '2.2', 'Developers[2]'],
        [1, 'App screens', '', '', 14, 0, '2.1, 3.1SS+4', 'Developers[1]'],
        [1, 'Payments integration', '', '', 6, 0, '3.1', 'Developers[1]'],
        [0, 'Test and launch'],
        [1, 'System testing', '', '', 8, 0, '3.2, 3.3', 'Testers[2]'],
        [1, 'Bug fixing', '', '', 7, 0, '4.1SS+3', 'Developers[2]'],
        [1, 'Release candidate', '', '', 0, 1, '4.1, 4.2'],
        [1, 'Store review', '', '', 4, 0, '4.3'],
        [1, 'Launch', '', '', 0, 1, '4.4', 'Product owner', '2027-04-30']
      ]
    },
    event: {
      name: 'Industry conference', start: '2027-05-03',
      res: [['Organisers', 'man', 2], ['Budget', 'money', 35000]],
      rows: [
        [0, 'Planning'],
        [1, 'Set budget and goals', '2027-05-03', '', 3, 0, '', 'Organisers[2]'],
        [1, 'Book the venue', '', '', 10, 0, '1.1', 'Organisers, Budget[15000]'],
        [1, 'Venue confirmed', '', '', 0, 1, '1.2'],
        [0, 'Programme'],
        [1, 'Invite speakers', '', '', 15, 0, '1.1', 'Organisers'],
        [1, 'Build the agenda', '', '', 5, 0, '2.1', 'Organisers'],
        [0, 'Promotion'],
        [1, 'Website and tickets', '', '', 6, 0, '1.3', 'Organisers, Budget[3000]'],
        [1, 'Marketing campaign', '', '', 21, 0, '3.1SS+2', 'Organisers, Budget[6000]'],
        [1, 'Registration opens', '', '', 0, 1, '3.1'],
        [0, 'Delivery'],
        [1, 'Catering and AV', '', '', 5, 0, '1.3, 2.2', 'Budget[12000]'],
        [1, 'Rehearsal', '', '', 1, 0, '4.1, 2.2', 'Organisers[2]'],
        [1, 'Conference days', '', '', 2, 0, '4.2, 3.2', '', '2027-06-17']
      ]
    },
    textbook: {
      name: 'Critical path exercise', start: '2027-01-04',
      res: [],
      rows: [
        [0, 'A', '2027-01-04', '', 4, 0, ''],
        [0, 'B', '2027-01-04', '', 3, 0, ''],
        [0, 'C', '', '', 5, 0, '1'],
        [0, 'D', '', '', 6, 0, '1, 2'],
        [0, 'E', '', '', 3, 0, '3'],
        [0, 'F', '', '', 3, 0, '3, 4'],
        [0, 'G', '', '', 2, 0, '5, 6']
      ]
    }
  };

  function build(key) {
    var spec = LIST[key];
    if (!spec) return null;
    var id = 1, project = { v: 2, name: spec.name, start: spec.start || '', rows: [], links: [], res: [], nextId: 1 };
    var resByName = {};
    spec.res.forEach(function (r) {
      var o = { id: id++, name: r[0], type: r[1], cap: r[2] == null ? null : r[2], from: r[3] || '', to: r[4] || '' };
      project.res.push(o); resByName[r[0].toLowerCase()] = o;
    });
    spec.rows.forEach(function (r) {
      var row = { id: id++, lvl: r[0], name: r[1], start: r[2] || '', finish: r[3] || '', deadline: r[8] || '', dur: r[4] == null ? null : r[4], ms: !!r[5], asg: [], col: false };
      if (r[7]) PS.parseAssignText(r[7]).items.forEach(function (it) {
        var res = resByName[it.name.toLowerCase()];
        if (res) row.asg.push({ r: res.id, q: it.q });
      });
      project.rows.push(row);
    });
    var ol = PS.outline(project.rows), byCode = {};
    project.rows.forEach(function (row, i) { byCode[ol.code[i]] = row.id; });
    spec.rows.forEach(function (r, i) {
      if (!r[6]) return;
      PS.parseLinkText(r[6]).links.forEach(function (L) {
        if (byCode[L.code]) project.links.push({ from: byCode[L.code], to: project.rows[i].id, type: L.type, lag: L.lag });
      });
    });
    project.nextId = id;
    return project;
  }

  var api = { build: build, keys: Object.keys(LIST) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.PSPresets = api;
})(typeof window !== 'undefined' ? window : globalThis);
