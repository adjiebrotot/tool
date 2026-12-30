/* Guided tour of the wind farm builder. The shared engine (../../tour-shared.js) reads window.__TOUR.

   The steps are read on the Collgar example, opened from the third step on. A reader's own design is
   taken aside as the tour starts and given back when it ends, however it ends. While the example is up,
   the mini cache keeps saving the design taken aside (app.holding), so closing the page halfway loses nothing. */
(function () {
  'use strict';
  var NOT_YET = '.wf-tour-not-yet';   // names nothing: the engine keeps looking until the example is there
  var app = function () { return window.WindFarm && window.WindFarm.started ? window.WindFarm : null; };
  var own = null, ready = false, asked = null;

  function phone() { return window.innerWidth < 768; }
  // Collgar, once a tour. `then` runs with it on the screen.
  function example(then) {
    var a = app(); if (!a) return;
    if (!asked) asked = a.openQuick('collgar', true).then(function (ok) { ready = ok !== false; });
    asked.then(function () { if (asked && ready) then(a); });
  }
  function side(tab) { return function (a) { a.docks.tab.pick(tab); if (phone()) a.docks.pal.fold(true); a.docks.side.fold(false); }; }
  // A group of the side panel by its title, marked so that the engine can find it
  function group(title) {
    if (!ready) return NOT_YET;
    var g = [].filter.call(document.querySelectorAll('#wfSide .field-group'), function (q) { var t = q.querySelector('.group-title'); return q.offsetParent && t && t.textContent.trim().indexOf(title) === 0; })[0];
    if (!g) return NOT_YET;
    if (!g.hasAttribute('data-tour')) { [].forEach.call(document.querySelectorAll('[data-tour]'), function (q) { q.removeAttribute('data-tour'); }); g.setAttribute('data-tour', ''); }
    return '[data-tour]';
  }
  function step(target, title, body, enter) {
    var s = { title: title, onEnter: enter };
    Object.defineProperty(s, 'target', { get: typeof target === 'function' ? target : function () { return target; } });
    Object.defineProperty(s, 'body', { get: typeof body === 'function' ? body : function () { return body; } });
    return s;
  }
  function here(sel) { return function () { return ready ? sel : NOT_YET; }; }

  window.__TOUR = {
    seenKey: 'wind-farm-tour-v1-seen',
    launchLabel: '🧭 Tour',
    guide: '../guides/',
    // Opened from a link to a design: that comes first, and the tour waits for the next visit
    holdFirstVisit: function () { return /#(open|load|s)=?/.test(location.hash) || /[?&]demo/.test(location.search); },
    saveState: function () {
      var a = app(); ready = false; asked = null; own = a && a.snapshot().d && !a.isEmpty() ? a.snapshot() : null;
      if (a) a.holding = own || null;
      return own;
    },
    restoreState: function (was) {
      var a = app(), end = function () { asked = null; ready = false; if (!a) return; a.docks.tab.pick('design', true); a.panel(); if (phone()) { a.docks.pal.fold(true); a.docks.side.fold(true); } };
      if (!a) return;
      Promise.resolve(asked).then(function () { a.closeDialog(); if (!was) { a.holding = null; end(); return; } a.open(was).then(function () { a.holding = null; end(); }); });
    },
    steps: [
      step(null, '👋 Welcome to the Wind Farm Site Optimiser', 'Give it land, wind and an energy price. It finds where turbines, roads and cable cost least against what they earn. About a minute.'),
      step('#quickDlg .wf-quick', 'Three ready sites', function () { return 'Collgar and Warradarge are real farms, with their land and wind stored here. The tour opens Collgar next' + (own ? ', and your own design comes back at the end.' : '.'); }, function () {
        var a = app(); if (!a) return; if (!document.getElementById('quickDlg')) a.windows.quick();
        fetch('../quick/collgar.json'); fetch('../quick/collgar-ground.bin');
      }),
      step(function () { return group('Land'); }, 'What is open', 'Green ground on the map can take a turbine. The bars say what closes the rest: homes, roads, power lines, reserves, the edge.', function () { example(function (a) { a.closeDialog(); a.show('map'); side('design')(a); }); }),
      step(function () { return group('Wind'); }, 'Your wind', 'Directions come from an open record. The average speed is yours to type. Without it, energy is a rough range, a third either way.', function () { example(function (a) { a.show('plan'); side('design')(a); }); }),
      step(function () { var g = group('Hub height'); return phone() && g !== NOT_YET ? g + ' .fk-fig' : g; }, 'Hub height', 'Taller towers catch more wind and cost more. The curve is the net present cost at each height, and the green band is a tie.', function () { example(function (a) { a.show('plan'); side('design')(a); }); }),
      step('#wfGo', 'Optimise', 'It searches the places, the hub height and, if you ask, the turbine type and the battery. A ring shows when something has changed since.', function () { example(function (a) { if (phone()) { a.docks.side.fold(true); a.docks.pal.fold(true); } }); }),
      step(function () { return group('Net present cost'); }, 'What decides', 'Building and running, less what the energy earns, in today’s money. Below zero, the farm earns more than it costs.', function () { example(function (a) { a.show('plan'); side('money')(a); }); }),
      step(here('#wfPal'), 'Change it by hand', 'Fourteen parts go on the plan, and Draw holds the tools for land and ground. Energy and cost follow each change.', function () { example(function (a) { a.show('plan'); side('design')(a); if (phone()) a.docks.side.fold(true); a.docks.palTab.pick('parts', true); a.docks.pal.fold(false); }); }),
      step(here('#wfViews'), 'Five views of one design', 'Map, Plan, Earthworks, Section and 3D, on keys 1 to 5. This is Earthworks: red is dug, blue is filled.', function () { example(function (a) { a.show('earth'); if (phone()) { a.docks.side.fold(true); a.docks.pal.fold(true); } }); }),
      step(here('#wfSide'), 'Checks', 'What breaks a limit, what to look at, and what passed. Every limit is a field you can change.', function () { example(function (a) { a.show('plan'); side('checks')(a); }); }),
      step(here('#wfSide'), 'Take it away', '3D pictures, a plan drawing, a cut and fill drawing and an energy yield report, all from the design on the screen.', function () { example(function (a) { side('sheets')(a); }); })
    ]
  };
})();
