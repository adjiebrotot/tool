/* Guided-tour config for the Project Scheduler.
   The shared engine (../tour-shared.js) reads this object.

   The steps show the house build example, so every one lands on a filled
   table and a drawn chart. Whatever project was open before is put back
   when the tour ends, however it ends. */
function psTourHouse(v) {
  if (!window.PSApp) return;
  var p = window.PSApp.project();
  if (!p || p.name !== 'Two-storey house build') window.PSApp.preset('house');
  window.PSApp.setView(v || 'table');
}
window.__TOUR = {
  seenKey: 'psched-tour-v1-seen',
  launchLabel: '🧭 Tour',
  saveState: function () {
    if (!window.PSApp) return null;
    var sel = document.getElementById('viewSel');
    return { p: JSON.stringify(window.PSApp.project()), v: sel ? sel.value : 'table' };
  },
  restoreState: function (s) {
    if (!s || !window.PSApp) return;
    window.PSApp.load(JSON.parse(s.p));
    window.PSApp.setView(s.v);
  },
  steps: [
    {
      target: null,
      title: '👋 Welcome to the Project Scheduler',
      body: 'Build a schedule as a table, then see it as a <strong>Gantt chart</strong> and an ' +
            '<strong>arrow diagram</strong>, with the critical path worked out. About a minute.'
    },
    {
      target: '#projectCard',
      onEnter: function () { psTourHouse('table'); },
      title: '① Start from an example or a file',
      body: '<ul><li>Quick Start loads a ready project</li>' +
            '<li>Nothing goes to a server: Download keeps a copy, Upload opens it again</li></ul>'
    },
    {
      target: '#tableCard',
      onEnter: function () { psTourHouse('table'); },
      title: '② Type it in like a spreadsheet',
      body: '<ul><li>Indent a row to put it under a phase</li>' +
            '<li>Give a Duration or a Finish, the other is worked out</li>' +
            '<li>Predecessors by WBS code: <span class="mono">2.1</span>, <span class="mono">2.1SS+3</span></li></ul>'
    },
    {
      target: '#toolbar',
      onEnter: function () { psTourHouse('table'); },
      title: '③ Switch the view and the scale',
      body: '<ul><li><strong>Table | Gantt | Arrow</strong>: the same project three ways</li>' +
            '<li>Daily, Weekly or Monthly changes only how time is shown</li>' +
            '<li><strong>Start</strong> moves the whole schedule to another day</li>' +
            '<li>⤢ fills the screen</li></ul>'
    },
    {
      target: '#ganttCard',
      onEnter: function () { psTourHouse('gantt'); },
      title: '④ The Gantt chart',
      body: '<ul><li>Gold bars are the critical path</li>' +
            '<li>⚑ marks a deadline; red is time past it</li>' +
            '<li>Drag from one bar onto another to link them</li>' +
            '<li>Drag the background to pan, scroll to zoom</li></ul>'
    },
    {
      target: '#arrowCard',
      onEnter: function () { psTourHouse('arrow'); },
      title: '⑤ The arrow diagram',
      body: '<ul><li>Each task is an arrow between two events</li>' +
            '<li>Each event shows its earliest and latest time</li>' +
            '<li>Dashed arrows are dummies: order only, no work</li>' +
            '<li>Drag one arrow onto another to link them</li></ul>'
    },
    {
      target: '#metrics',
      title: '⑥ Read the summary',
      body: '<ul><li>Finish date, length and the critical count</li>' +
            '<li>Missed deadlines and resource conflicts in red</li>' +
            '<li>The Checks list under the table jumps to each cell</li></ul>'
    },
    {
      target: null,
      title: '✅ You are all set',
      body: '<ul><li>Clear starts a blank project</li>' +
            '<li>Template gives a file to fill in Excel</li>' +
            '<li>Replay this tour with the 🧭 button</li></ul>'
    }
  ]
};
