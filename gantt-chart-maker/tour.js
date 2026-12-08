/* Guided-tour config for the Gantt Chart Maker.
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
  seenKey: 'gantt-tour-v1-seen',
  launchLabel: '🧭 Tour',
  guide: 'guides/',
  saveState: function () {
    if (!window.PSApp) return null;
    var sel = document.getElementById('viewSel');
    return { p: JSON.stringify(window.PSApp.project()), v: sel ? sel.value : 'gantt' };
  },
  restoreState: function (s) {
    if (!s || !window.PSApp) return;
    window.PSApp.load(JSON.parse(s.p));
    window.PSApp.setView(s.v);
  },
  steps: [
    {
      target: null,
      title: '👋 Welcome to the Gantt Chart Maker',
      body: 'List the tasks in a table and see <strong>when each one happens</strong>: what runs at the same time, ' +
            'what can slip and what cannot, on a calendar. About a minute.'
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
            '<li>Give each task a Duration; its links place it</li>' +
            '<li>Predecessors by WBS code: <span class="mono">2.1</span>, <span class="mono">2.1SS+3</span></li>' +
            '<li>Switch to <strong>Actuals</strong> for Actual start, Actual finish, % complete and Actual resources, beside the schedule</li></ul>'
    },
    {
      target: '#toolbar',
      onEnter: function () { psTourHouse('table'); },
      title: '③ Switch the view and the scale',
      body: '<ul><li><strong>Table | Gantt</strong>: type in one, see it in the other</li>' +
            '<li>Daily, Weekly or Monthly changes only how time is shown</li>' +
            '<li><strong>Status date</strong>: the day progress is counted to, today when blank</li>' +
            '<li>⤢ fills the screen</li></ul>'
    },
    {
      target: '#ganttCard',
      onEnter: function () { psTourHouse('gantt'); },
      title: '④ The Gantt chart',
      body: '<ul><li>Red bars are the critical path; ⚑ marks a deadline</li>' +
            '<li>Click a bar to edit its task right there</li>' +
            '<li>Drag a bar to move it, its right end to stretch it</li>' +
            '<li>Drag from the dot at a bar’s end onto another bar to link them</li>' +
            '<li>Tick <strong>Actuals</strong>: bars where the work really ran, days late striped</li></ul>'
    },
    {
      target: '#ganttCard .see-as',
      onEnter: function () { psTourHouse('gantt'); },
      title: '⑤ See it another way',
      body: '<ul><li><strong>See as</strong> opens the same project as an arrow or a node diagram, for what depends on what</li>' +
            '<li>Or as an S-curve, for how much is done over time</li>' +
            '<li>Your project goes with you, and comes back when you return</li></ul>'
    },
    {
      target: '#fullBtn',
      title: '⑥ Read the summary',
      body: '<ul><li>Fill the screen and the toolbar shows the finish, the forecast finish and the critical count</li>' +
            '<li>Missed deadlines and resource conflicts in yellow</li>' +
            '<li>The Checks list at the top of each view jumps to each cell</li></ul>'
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
