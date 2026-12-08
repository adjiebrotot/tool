/* Guided-tour config for the Project Schedule Network Diagram Maker.
   The shared engine (../tour-shared.js) reads this object.

   The steps show the textbook A to G network, whose arrow diagram needs two
   dummies. Whatever project was open before is put back when the tour ends,
   however it ends. */
function ndTourAG(v) {
  if (!window.PSApp) return;
  var p = window.PSApp.project();
  if (!p || p.name !== 'Critical path exercise') window.PSApp.preset('textbook');
  window.PSApp.setView(v || 'table');
}
window.__TOUR = {
  seenKey: 'network-tour-v1-seen',
  launchLabel: '🧭 Tour',
  guide: 'guides/',
  saveState: function () {
    if (!window.PSApp) return null;
    var sel = document.getElementById('viewSel');
    return { p: JSON.stringify(window.PSApp.project()), v: sel ? sel.value : 'arrow' };
  },
  restoreState: function (s) {
    if (!s || !window.PSApp) return;
    window.PSApp.load(JSON.parse(s.p));
    window.PSApp.setView(s.v);
  },
  steps: [
    {
      target: null,
      title: '👋 Welcome to the Project Schedule Network Diagram Maker',
      body: 'List the activities and what each one waits for, and see <strong>what depends on what</strong>: ' +
            'as an <strong>activity on arrow</strong> diagram and an <strong>activity on node</strong> diagram, with the critical path. About a minute.'
    },
    {
      target: '#projectCard',
      onEnter: function () { ndTourAG('table'); },
      title: '① Start from an example or a file',
      body: '<ul><li>Textbook A to G is the classic exercise</li>' +
            '<li>Nothing goes to a server: Download keeps a copy, Upload opens it again</li></ul>'
    },
    {
      target: '#tableCard',
      onEnter: function () { ndTourAG('table'); },
      title: '② The activities and their predecessors',
      body: '<ul><li>One row per activity, with its Duration</li>' +
            '<li>Predecessors by WBS code: <span class="mono">2</span> waits for 2 to finish</li>' +
            '<li><span class="mono">2SS+3</span>, <span class="mono">2FF</span>: the other link types, with a lag</li>' +
            '<li>Switch to <strong>Actuals</strong> for what really happened, to the status date</li></ul>'
    },
    {
      target: '#toolbar',
      onEnter: function () { ndTourAG('table'); },
      title: '③ Table, Arrow or Node',
      body: '<ul><li><strong>Arrow (AOA)</strong> and <strong>Node (AON)</strong> are the same network two ways</li>' +
            '<li>Daily, Weekly or Monthly changes how times are written</li>' +
            '<li>⤢ fills the screen</li></ul>'
    },
    {
      target: '#arrowCard',
      onEnter: function () { ndTourAG('arrow'); },
      title: '④ Activity on arrow',
      body: '<ul><li>Each activity is an arrow between two events</li>' +
            '<li>An event shows its earliest | latest time: <span class="mono">D4</span> is day 4, <span class="mono">4d</span> a length</li>' +
            '<li>Dashed arrows are dummies: order only, no work</li>' +
            '<li>Drag an event to move it; drag from the dot beside it onto another event to link them</li>' +
            '<li><strong>Compact</strong> fits the diagram to a shape: pick 1:1 to 21:9 from its ▾</li></ul>'
    },
    {
      target: '#nodeCard',
      onEnter: function () { ndTourAG('node'); },
      title: '⑤ Activity on node',
      body: '<ul><li>Each activity is a box: earliest start, duration, earliest finish on top</li>' +
            '<li>Latest start, total float, latest finish below</li>' +
            '<li>Click a box to edit it, drag it to move it</li>' +
            '<li>Drag from the dot on a box’s side onto another box to link them</li>' +
            '<li>Tick <strong>Actuals</strong>: planned times struck through, the updated ones beside</li></ul>'
    },
    {
      target: '#nodeCard .see-as',
      onEnter: function () { ndTourAG('node'); },
      title: '⑥ See it another way',
      body: '<ul><li><strong>See as</strong> opens the same project as a Gantt chart, for when each task happens</li>' +
            '<li>Or as an S-curve, for how much is done over time</li></ul>'
    },
    {
      target: '#fullBtn',
      title: '⑦ Read the summary',
      body: '<ul><li>Fill the screen and the toolbar shows the finish, the critical path’s length and how many activities are on it</li>' +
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
