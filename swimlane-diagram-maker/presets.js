/* Quick Start diagrams. Each is written on a grid, a shape by its lane and its
   step along the lanes, and built into a model the editor opens as it would a
   saved file. The keys of PRESETS are kept for good: the learn pages link to
   them (#preset=<key>). */
(function (global) {
  'use strict';
  var S = global.SLShapes;
  var C = { blue: '#3A71C8', teal: '#1F7F63', gold: '#B45309', purple: '#7B5EA7', rose: '#C46A7E', slate: '#64748B', green: '#5E8C31', cyan: '#0E7490' };
  var F = { blue: '#DCE8FB', teal: '#D5F0E6', gold: '#FDEBD0', purple: '#E8E0F5', rose: '#F8DDE4', green: '#E3F1D4', yellow: '#FFF1A8', grey: '#E9EDF3' };

  function blankModel() {
    return {
      v: 1, title: '', showTitle: true, orient: 'h', len: 1100, hdr: 140, rot: false, sheet: 'light', font: 'dm', laneFs: 14,
      grid: true, snap: true, lanes: [], groups: [], phases: [], shapes: [], links: [],
      defaults: { route: 'ortho', dash: 'solid', end: 'arrow', sw: 1.6 }, nid: 1
    };
  }

  /* spec: { title, orient, laneSize, pitch, start, lanes: [[name, colour]], groups: [[name, from, to, colour]],
             phases: [[name, steps]], shapes: [[key, type, lane, step, text, extra]], links: [[from, to, extra]] } */
  function build(spec) {
    var m = blankModel(), V = spec.orient === 'v', pitch = spec.pitch || 170, size = spec.laneSize || 140, start = spec.start || 20;
    m.title = spec.title || ''; m.orient = V ? 'v' : 'h';
    if (spec.len) m.len = spec.len;
    if (spec.hdr) m.hdr = spec.hdr;
    var id = function (p) { return p + (m.nid++); };
    spec.lanes.forEach(function (l) { m.lanes.push({ id: id('L'), name: l[0], color: l[1], size: l[2] || size }); });
    var a0 = [], at = 0;
    m.lanes.forEach(function (l) { a0.push(at); at += l.size; });
    (spec.groups || []).forEach(function (g) { m.groups.push({ id: id('G'), name: g[0], from: m.lanes[g[1]].id, to: m.lanes[g[2]].id, color: g[3] }); });
    (spec.phases || []).forEach(function (p, i) { m.phases.push({ id: id('P'), name: p[0], size: p[1] * pitch + (i === 0 ? start : 0) }); });
    var keys = {};
    spec.shapes.forEach(function (r) {
      var def = S.get(r[1]), ex = r[5] || {}, w = ex.w || def.w, h = ex.h || def.h;
      var along = start + (r[3] + 0.5) * pitch + (ex.shift || 0), lane = m.lanes[r[2]];
      var acrossC = a0[r[2]] + lane.size / 2 + (ex.off || 0);
      var s = { id: id('s'), type: r[1], x: 0, y: 0, w: w, h: h, text: r[4] || '' };
      if (V) { s.x = Math.round(acrossC - w / 2); s.y = Math.round(along - h / 2); }
      else { s.x = Math.round(along - w / 2); s.y = Math.round(acrossC - h / 2); }
      ['fill', 'stroke', 'tc', 'fs', 'bold', 'dash', 'sw', 'align'].forEach(function (k) { if (ex[k] != null) s[k] = ex[k]; });
      keys[r[0]] = s.id;
      m.shapes.push(s);
    });
    (spec.links || []).forEach(function (r) {
      var ex = r[2] || {}, k = { id: id('k'), from: keys[r[0]], to: keys[r[1]], route: ex.route || 'ortho', dash: ex.dash || 'solid', sw: ex.sw || 1.6, start: ex.start || 'none', end: ex.end || 'arrow', label: ex.label || '' };
      if (ex.fs) k.fs = ex.fs;
      if (ex.ts) k.ts = ex.ts;
      if (ex.color) k.color = ex.color;
      if (ex.lp != null) k.lp = ex.lp;
      m.links.push(k);
    });
    var far = 0;
    m.shapes.forEach(function (s) { far = Math.max(far, V ? s.y + s.h : s.x + s.w); });
    // On the Lane length slider's 20 px steps, so the slider and its readout agree.
    m.len = Math.max(spec.len || 0, Math.ceil((far + 40) / 20) * 20);
    return m;
  }

  var PRESETS = {
    'order-to-cash': function () {
      return build({
        title: 'Order to cash', laneSize: 130, pitch: 175,
        lanes: [['Customer', C.blue], ['Sales', C.teal], ['Warehouse', C.gold], ['Finance', C.purple]],
        groups: [['External', 0, 0, C.slate], ['Our company', 1, 3, C.blue]],
        phases: [['Order', 3], ['Deliver', 3], ['Bill and get paid', 3]],
        shapes: [
          ['a', 'terminator', 0, 0, 'Place order', { fill: F.blue }],
          ['b', 'process', 1, 1, 'Enter sales order'],
          ['c', 'decision', 1, 2, 'Credit OK?', { fill: F.gold }],
          ['d', 'terminator', 0, 2, 'Order declined', { fill: F.rose }],
          ['e', 'process', 2, 3, 'Pick and pack'],
          ['f', 'process', 2, 4, 'Ship order'],
          ['g', 'process', 0, 5, 'Receive goods'],
          ['h', 'document', 3, 5, 'Send invoice', { fill: F.purple }],
          ['i', 'process', 0, 6, 'Pay invoice'],
          ['j', 'process', 3, 7, 'Match payment to invoice'],
          ['k', 'terminator', 3, 8, 'Order closed', { fill: F.teal }]
        ],
        links: [['a', 'b'], ['b', 'c'], ['c', 'e', { label: 'Yes', lp: 0.3 }], ['c', 'd', { label: 'No' }], ['e', 'f'], ['f', 'g'], ['f', 'h'],
          ['h', 'i', { dash: 'dashed' }], ['i', 'j'], ['j', 'k']]
      });
    },
    'onboarding': function () {
      return build({
        title: 'Employee onboarding', laneSize: 130, pitch: 190,
        lanes: [['New hire', C.blue], ['Hiring manager', C.teal], ['HR', C.rose], ['IT', C.cyan]],
        phases: [['Before day one', 4], ['First day', 2], ['First weeks', 3]],
        shapes: [
          ['a', 'terminator', 2, 0, 'Offer accepted', { fill: F.rose }],
          ['b', 'process', 2, 1, 'Send contract and forms'],
          ['c', 'document', 0, 2, 'Sign and return forms', { fill: F.blue }],
          ['d', 'process', 3, 2, 'Create accounts, order laptop'],
          ['e', 'process', 2, 3, 'Set up payroll and records'],
          ['f', 'process', 1, 3, 'Plan the first week'],
          ['g', 'process', 0, 4, 'Welcome and site tour'],
          ['h', 'process', 3, 4, 'Hand over laptop and logins'],
          ['i', 'process', 1, 5, 'Introduce the team and a buddy'],
          ['j', 'decision', 1, 6, 'Settled in?', { fill: F.gold }],
          ['k', 'process', 0, 6, 'Extra coaching'],
          ['l', 'process', 0, 7, 'First project'],
          ['m', 'terminator', 2, 8, 'Onboarding complete', { fill: F.teal }]
        ],
        links: [['a', 'b'], ['b', 'c'], ['b', 'd'], ['c', 'e'], ['c', 'f'], ['e', 'g'], ['d', 'h'], ['f', 'i'], ['g', 'i'], ['h', 'i'], ['i', 'j'],
          ['j', 'k', { label: 'No' }], ['k', 'i', { dash: 'dashed', fs: 'l', ts: 't' }], ['j', 'l', { label: 'Yes' }], ['l', 'm']]
      });
    },
    'purchase-approval': function () {
      return build({
        title: 'Purchase approval', orient: 'v', laneSize: 180, pitch: 112, start: 16,
        lanes: [['Requester', C.blue], ['Line manager', C.teal], ['Procurement', C.gold], ['Accounts payable', C.purple], ['Supplier', C.slate]],
        groups: [['Our company', 0, 3, C.blue], ['External', 4, 4, C.slate]],
        shapes: [
          ['a', 'terminator', 0, 0, 'Need identified', { fill: F.blue }],
          ['b', 'process', 0, 1, 'Raise purchase request'],
          ['c', 'decision', 1, 2, 'Within budget?', { fill: F.gold }],
          ['d', 'process', 0, 2, 'Revise the request', { w: 130 }],
          ['e', 'process', 2, 3, 'Get quotes, choose supplier'],
          ['f', 'document', 2, 4, 'Purchase order', { fill: F.gold }],
          ['g', 'process', 4, 5, 'Deliver goods, send invoice'],
          ['h', 'process', 0, 6, 'Confirm receipt'],
          ['i', 'process', 3, 6, 'Three-way match'],
          ['j', 'process', 3, 7, 'Pay supplier'],
          ['k', 'terminator', 3, 8, 'Closed', { fill: F.teal }]
        ],
        links: [['a', 'b'], ['b', 'c'], ['c', 'e', { label: 'Yes' }], ['c', 'd', { label: 'No', fs: 'l', ts: 'r' }], ['d', 'b', { fs: 'l', ts: 'l' }],
          ['e', 'f'], ['f', 'g', { dash: 'dashed' }], ['g', 'h'], ['g', 'i', { dash: 'dashed', label: 'Invoice', fs: 'l', ts: 'r' }], ['h', 'i'], ['i', 'j'], ['j', 'k']]
      });
    },
    'it-incident': function () {
      return build({
        title: 'IT incident management (BPMN)', laneSize: 140, pitch: 175,
        lanes: [['User', C.blue], ['Service desk', C.teal], ['Support team', C.gold]],
        groups: [['IT department', 1, 2, C.teal]],
        shapes: [
          ['a', 'start-event', 0, 0, 'Problem noticed'],
          ['b', 'task', 0, 1, 'Report the incident'],
          ['c', 'task', 1, 2, 'Log and classify'],
          ['d', 'gateway-x', 1, 3, 'Known fix?'],
          ['e', 'task', 1, 4, 'Apply the known fix'],
          ['f', 'task', 2, 4, 'Investigate and fix'],
          ['kb', 'data-store', 2, 3, 'Knowledge base'],
          ['g', 'task', 0, 5, 'Check it works'],
          ['h', 'gateway-x', 0, 6, 'Fixed?'],
          ['i', 'task', 1, 7, 'Close the ticket'],
          ['j', 'end-event', 1, 8, 'Closed']
        ],
        links: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e', { label: 'Yes' }], ['d', 'f', { label: 'No', fs: 'b', ts: 't' }],
          ['f', 'kb', { dash: 'dotted', end: 'open', fs: 'l', ts: 'r' }], ['e', 'g'], ['f', 'g'], ['g', 'h'], ['h', 'i', { label: 'Yes' }],
          ['h', 'f', { label: 'No', fs: 'b', ts: 'b' }], ['i', 'j']]
      });
    },
    'blank': function () {
      var m = blankModel();
      m.title = 'My process';
      [['Lane 1', C.blue], ['Lane 2', C.teal], ['Lane 3', C.gold]].forEach(function (l) { m.lanes.push({ id: 'L' + (m.nid++), name: l[0], color: l[1], size: 150 }); });
      return m;
    }
  };

  global.SLPresets = { PRESETS: PRESETS, blankModel: blankModel, build: build, C: C, F: F };
})(typeof window !== 'undefined' ? window : globalThis);
