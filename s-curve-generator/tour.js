/* Guided-tour config for the S-Curve Generator.
   The shared engine (../tour-shared.js) reads this object.

   Most steps show the building example, the WBS step the office fit-out, so
   every one lands on a drawn curve. Whatever was open before is put back when
   the tour ends, however it ends. */
function scTour(key, tab) {
  if (!window.SCApp) return;
  var on = document.querySelector('.quick-start-btn.active');
  if (!on || on.getAttribute('data-preset') !== key) window.SCApp.preset(key);
  if (tab) window.SCApp.tab(tab);
}
window.__TOUR = {
  seenKey: 'scurve-tour-v1-seen',
  launchLabel: '🧭 Tour',
  saveState: function () {
    if (!window.SCApp) return null;
    var f = {};
    ['projName', 'mode', 'vtype', 'unit', 'unitOther', 'period', 'firstPeriod', 'entry', 'statusDate', 'spread'].forEach(function (id) {
      var el = document.getElementById(id); if (el) f[id] = el.value;
    });
    var on = document.querySelector('.quick-start-btn.active');
    return { f: f, d: JSON.stringify(window.SCApp.data()), q: on ? on.getAttribute('data-preset') : '' };
  },
  restoreState: function (s) {
    if (!s || !window.SCApp) return;
    Object.keys(s.f).forEach(function (id) { var el = document.getElementById(id); if (el) el.value = s.f[id]; });
    window.SCApp.load(JSON.parse(s.d));
    document.querySelectorAll('.quick-start-btn').forEach(function (b) { b.classList.toggle('active', !!s.q && b.getAttribute('data-preset') === s.q); });
  },
  steps: [
    {
      target: null,
      title: '👋 Welcome to the S-Curve Generator',
      body: 'Plot <strong>planned vs actual</strong> cumulative progress as an S-curve, with the variance worked out. About a minute.'
    },
    {
      target: '#setupCard',
      onEnter: function () { scTour('building', 'setup'); },
      title: '① Pick how progress is measured',
      body: '<ul><li><strong>Simple</strong>: one row a period</li>' +
            '<li><strong>Detailed</strong>: a WBS with dates</li>' +
            '<li>Value type: an amount, task % × weight, or overall %</li></ul>'
    },
    {
      target: '#dataCard',
      onEnter: function () { scTour('building', 'data'); },
      title: '② Type the plan and the actuals',
      body: '<ul><li>Leave Actual blank for periods not reported yet</li>' +
            '<li>Per period or cumulative, as your report gives them</li>' +
            '<li>⤢ opens the table full screen</li></ul>'
    },
    {
      target: '#dataCard',
      onEnter: function () { scTour('fitout', 'data'); },
      title: '③ Or start from a schedule',
      body: '<ul><li>Each task\'s value is spread over its dates</li>' +
            '<li>Import the Excel file the Project Scheduler downloads</li>' +
            '<li>The status date is where actual progress stops</li></ul>'
    },
    {
      target: '#metrics',
      onEnter: function () { scTour('building'); },
      title: '④ Read the answer',
      body: '<ul><li>Planned and actual to date, and the gap</li>' +
            '<li>Schedule variance in time: how far behind, in weeks or months</li></ul>'
    },
    {
      target: '#chartCard',
      onEnter: function () { scTour('building'); },
      title: '⑤ The S-curve',
      body: '<ul><li>Blue is planned, gold is actual, both cumulative</li>' +
            '<li>Each bar\'s outline is a period\'s plan, its fill the actual</li>' +
            '<li>Download it, copy it or share it</li></ul>'
    },
    {
      target: null,
      title: '✅ You are all set',
      body: '<ul><li>The table under the chart lists every period</li>' +
            '<li>Save keeps a scenario; Clear starts a blank table</li>' +
            '<li>Replay this tour with the 🧭 button</li></ul>'
    }
  ]
};
