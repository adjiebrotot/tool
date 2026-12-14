/* Guided-tour config for the Organisation Chart Maker.
   The shared engine (../tour-shared.js) reads this object.

   The steps show the Software company Quick Start, so each one lands on people, teams and
   reporting lines the reader can see. Whatever organisation and view were open before are
   put back when the tour ends, however it ends. */
function ocTourAt(view, side) {
  var app = window.OCApp;
  if (!app) return;
  var m = app.model();
  if (!m || m.name !== 'Software company' || m.people.length !== 18) app.preset('software');
  if (side) app.side(side);
  else if (view) app.view(view);
}
window.__TOUR = {
  seenKey: 'organisation-chart-maker-tour-v1-seen',
  launchLabel: '🧭 Tour',
  guide: 'guides/',
  saveState: function () {
    var app = window.OCApp;
    return app ? { m: JSON.stringify(app.model()), view: app.view(), side: app.side() } : null;
  },
  restoreState: function (s) {
    var app = window.OCApp;
    if (!s || !app) return;
    app.load(JSON.parse(s.m));
    if (s.side) app.side(s.side);
    app.view(s.view);
  },
  steps: [
    {
      target: null,
      title: '👋 Welcome to the Organisation Chart Maker',
      body: 'List your people, their roles and their teams, and see who reports to whom and who does what. About a minute.'
    },
    {
      target: '.quick-start-row',
      onEnter: function () { ocTourAt('tree'); },
      title: '① Start from an example',
      body: '<ul><li>Quick Start loads a whole organisation</li>' +
            '<li>Clear starts a blank one</li></ul>'
    },
    {
      target: '#toolbar',
      onEnter: function () { ocTourAt('tree'); },
      title: '② Three views, one workbook',
      body: '<ul><li>Table to fill in, Hierarchy for reporting lines, Matrix for teams against roles</li>' +
            '<li>Template is an empty Excel workbook to fill in, Upload opens it, Download saves this one</li>' +
            '<li>The file is read here: nothing is sent anywhere</li></ul>'
    },
    {
      target: '#tableCard',
      onEnter: function () { ocTourAt('table', 'people'); },
      title: '③ People',
      body: '<ul><li>One row per person, with a role and a team picked from the lists</li>' +
            '<li>Line manager places them in the hierarchy; tick Team leader for whoever leads the team</li>' +
            '<li>In two teams or two roles? Duplicate the row and change its team or role</li></ul>'
    },
    {
      target: '.side-switch',
      onEnter: function () { ocTourAt('table', 'teams'); },
      title: '④ Roles and Team',
      body: '<ul><li>Roles: each role and the role group it belongs to</li>' +
            '<li>Team: each team, its leaders and members filled in from People</li>' +
            '<li>Checks list anything missing or that does not match, each a jump to its cell</li></ul>'
    },
    {
      target: '#treeCard',
      onEnter: function () { ocTourAt('tree'); },
      title: '⑤ The hierarchy',
      body: '<ul><li>Each card sits under its line manager; dashed lines join people who coordinate</li>' +
            '<li>Click a card to edit that person there, or its circle to choose their picture</li>' +
            '<li>The + on a card\'s edges adds their line manager (above), a report (below) or someone they coordinate with (right)</li>' +
            '<li>Drag a card up or down to change its level, or sideways to change its place</li>' +
            '<li>Display colours the cards by team, role, role group or location, chooses what they show, and turns on Team boxes</li>' +
            '<li>Collapse all and Compact fit a large organisation on one page</li></ul>'
    },
    {
      target: '#matrixCard',
      onEnter: function () { ocTourAt('matrix'); },
      title: '⑥ The matrix',
      body: '<ul><li>Teams across, roles down, each person in their cell, the team leader first</li>' +
            '<li>+ Add person on a chip adds someone to that cell</li>' +
            '<li>Roles turns it round</li></ul>'
    },
    {
      target: '#matrixCard .chart-head',
      onEnter: function () { ocTourAt('matrix'); },
      title: '⑦ Take it with you',
      body: '<ul><li>Share: an SVG, which scales without blurring, or a PNG</li>' +
            '<li>Or copy the picture, a link that opens this organisation, or an embed</li>' +
            '<li>⟳ fits the chart to the screen; Ctrl and the wheel zoom</li></ul>'
    },
    {
      target: null,
      title: '✅ You are all set',
      body: '<ul><li>Your organisation stays in this browser for next time</li>' +
            '<li>Replay this tour with the 🧭 button</li></ul>'
    }
  ]
};
