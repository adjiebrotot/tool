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
      body: 'Build a schedule as a table, then see it as a <strong>Gantt chart</strong>, an ' +
            '<strong>arrow diagram</strong> and a <strong>node diagram</strong>, with the critical path worked out. About a minute.'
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
      body: '<ul><li><strong>Table | Gantt | Arrow | Node</strong>: the same project four ways</li>' +
            '<li>Daily, Weekly or Monthly changes only how time is shown</li>' +
            '<li><strong>Start</strong> moves the whole schedule to another day</li>' +
            '<li>⤢ fills the screen</li></ul>'
    },
    {
      target: '#ganttCard',
      onEnter: function () { psTourHouse('gantt'); },
      title: '④ The Gantt chart',
      body: '<ul><li>Gold bars are the critical path; ⚑ marks a deadline</li>' +
            '<li>Click a bar to edit its task right there</li>' +
            '<li>Drag a bar to move it, its right end to stretch it</li>' +
            '<li>Drag from the dot at a bar’s end onto another bar to link them</li></ul>'
    },
    {
      target: '#arrowCard',
      onEnter: function () { psTourHouse('arrow'); },
      title: '⑤ The arrow diagram',
      body: '<ul><li>Each task is an arrow between two events</li>' +
            '<li>An event shows its earliest | latest day: <span class="mono">D4</span> is day 4, <span class="mono">4d</span> a length</li>' +
            '<li>Dashed arrows are dummies: order only, no work</li>' +
            '<li>Drag an event to move it; drag from the dot beside it onto another event to link them</li>' +
            '<li><strong>Compact</strong> fits the whole diagram to a shape: pick 1:1 to 21:9 from its ▾</li></ul>'
    },
    {
      target: '#nodeCard',
      onEnter: function () { psTourHouse('node'); },
      title: '⑥ The node diagram',
      body: '<ul><li>Each task is a box: earliest start, duration, earliest finish on top</li>' +
            '<li>Latest start, total float, latest finish below</li>' +
            '<li>Click a box to edit it, drag it to move it</li>' +
            '<li>Drag from the dot on a box’s side onto another box to link them</li></ul>'
    },
    {
      target: '#metrics',
      title: '⑦ Read the summary',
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
