/* Guided-tour config for the Swimlane Diagram Maker.
   The shared engine (../tour-shared.js) reads this object.

   The steps show the Order to cash Quick Start, so every one lands on lanes,
   lane groups, phases and shapes the reader can see. Whatever diagram was
   open before is put back when the tour ends, however it ends. */
function slTourOrder(tab) {
  if (!window.SLApp) return;
  var m = window.SLApp.model();
  if (!m || m.title !== 'Order to cash') window.SLApp.preset('order-to-cash');
  if (tab) {
    var b = document.querySelector('.ctrl-tab[data-tab="' + tab + '"]');
    if (b && !b.classList.contains('active')) b.click();
  }
}
window.__TOUR = {
  seenKey: 'swimlane-tour-v1-seen',
  launchLabel: '🧭 Tour',
  guide: 'guides/',
  saveState: function () {
    return window.SLApp ? { m: JSON.stringify(window.SLApp.model()) } : null;
  },
  restoreState: function (s) {
    if (!s || !window.SLApp) return;
    window.SLApp.load(JSON.parse(s.m));
  },
  steps: [
    {
      target: null,
      title: '👋 Welcome to the Swimlane Diagram Maker',
      body: 'Draw <strong>who does each step</strong> of a process, one lane per person, team or system. ' +
            'Also called a cross-functional flowchart, a Rummler-Brache diagram or a deployment flowchart. About a minute.'
    },
    {
      target: '.quick-start-row',
      onEnter: function () { slTourOrder('lanes'); },
      title: '① Start from an example',
      body: '<ul><li><strong>Quick Start</strong> loads a finished diagram; Blank gives three empty lanes</li>' +
            '<li>The floppy disk saves it to a file, the folder opens one</li></ul>'
    },
    {
      target: '#tab-lanes',
      onEnter: function () { slTourOrder('lanes'); },
      title: '② The lanes',
      body: '<ul><li><strong>Horizontal</strong> rows or <strong>Vertical</strong> columns: every step keeps its lane</li>' +
            '<li>One lane per role: name it, colour it, drag its handle to reorder</li>' +
            '<li>A shape belongs to the lane its centre is in</li></ul>'
    },
    {
      target: '#tab-groups',
      onEnter: function () { slTourOrder('groups'); },
      title: '③ Lane groups and phases',
      body: '<ul><li><strong>Lane groups</strong>: a band over several lanes, such as External and Our company</li>' +
            '<li><strong>Phases</strong>: stages across every lane, such as Order, Deliver, Bill</li></ul>'
    },
    {
      target: '#tab-style',
      onEnter: function () { slTourOrder('style'); },
      title: '④ The look',
      body: '<ul><li><strong>Templates</strong> that set the colours and font at once</li>' +
            '<li>Title, sheet colour, lane colours, font and lane names</li>' +
            '<li>Grid and snap for tidy rows</li>' +
            '<li>How <strong>new connectors</strong> are drawn: route, line, arrowhead</li></ul>'
    },
    {
      target: '#slPalette',
      onEnter: function () { slTourOrder('lanes'); },
      title: '⑤ Add a step',
      body: '<ul><li><strong>Drag a shape</strong> into the lane of whoever does that step</li>' +
            '<li>Or click one: it goes after the selected step</li>' +
            '<li>Flowchart, basic, BPMN, and text and people sets</li></ul>'
    },
    {
      target: '#slWrap',
      onEnter: function () { slTourOrder(); },
      title: '⑥ Draw on the sheet',
      body: '<ul><li>Drag a <strong>dot</strong> on a shape’s edge to another shape to connect them, or to an empty spot for a new step</li>' +
            '<li><strong>Double-click</strong> a shape, a line, a lane name or a phase to write in it</li>' +
            '<li>Drag the empty sheet to move around; click the diagram, then the wheel zooms (or hold Ctrl); ⤢ fills the screen</li></ul>'
    },
    {
      target: '#slToolbar',
      onEnter: function () { slTourOrder(); },
      title: '⑦ Change the selection',
      body: '<ul><li>Select anything and its fill, line, text and arrowheads show here</li>' +
            '<li>Line up several shapes; ↶ ↷ undo and redo</li></ul>'
    },
    {
      target: '#slCard .chart-head',
      onEnter: function () { slTourOrder(); },
      title: '⑧ Take it with you',
      body: '<ul><li><strong>Share</strong>: an SVG, which scales without blurring, or a PNG</li>' +
            '<li>Or copy the picture, a link that opens this diagram, or an embed</li>' +
            '<li>⟳ fits the diagram to the screen</li></ul>'
    },
    {
      target: null,
      title: '✅ You are all set',
      body: '<ul><li>Your diagram stays in this browser for next time</li>' +
            '<li><strong>Clear</strong> removes every shape and keeps the lanes</li>' +
            '<li>Replay this tour with the 🧭 button</li></ul>'
    }
  ]
};
