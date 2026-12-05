/* Guided-tour config for the S-Curve Generator.
   The shared engine (../tour-shared.js) reads this object.

   The steps show the office fit-out, so every one lands on a drawn curve.
   Whatever was open before (the project and the curve's fields) is put back when the
   tour ends, however it ends: it is the mini cache's own snapshot. */
function scTour(key, v) {
  if (!window.PSApp) return;
  var on = document.querySelector('.quick-start-btn.active');
  if (!on || on.getAttribute('data-preset') !== key) window.PSApp.preset(key);
  window.PSApp.setView(v || 'scurve');
}
window.__TOUR = {
  seenKey: 'scurve-tour-v2-seen',
  launchLabel: '🧭 Tour',
  guide: 'guides/',
  saveState: function () {
    var p = window.PSApp && window.PSApp.persist();
    if (!p) return null;
    var on = document.querySelector('.quick-start-btn.active');
    return { s: p.snapshot(), q: on ? on.getAttribute('data-preset') : '' };
  },
  restoreState: function (s) {
    var p = window.PSApp && window.PSApp.persist();
    if (!s || !p) return;
    p.load(s.s);
    document.querySelectorAll('.quick-start-btn').forEach(function (b) { b.classList.toggle('active', !!s.q && b.getAttribute('data-preset') === s.q); });
  },
  steps: [
    {
      target: null,
      title: '👋 Welcome to the S-Curve Generator',
      body: 'See <strong>planned value, earned value and actual cost</strong> over time, and the forecast to completion, ' +
            'from the same project as your Gantt chart. About a minute.'
    },
    {
      target: '#projectCard',
      onEnter: function () { scTour('fitout', 'scurve'); },
      title: '① Start from an example or a file',
      body: '<ul><li>Five example projects, each under way today</li>' +
            '<li>Calendar or business days, and Weight by cost or duration</li>' +
            '<li>Upload opens the same Excel file as the Gantt Chart Maker</li></ul>'
    },
    {
      target: '#tableCard',
      onEnter: function () { scTour('fitout', 'table'); },
      title: '② The project, in the Table',
      body: '<ul><li><strong>Plan</strong>: the tasks, their Duration, links and resources. A task’s cost is its budget</li>' +
            '<li><strong>Actuals</strong>: % complete, the Actual start and finish, and the resources really used</li></ul>'
    },
    {
      target: '#toolbar .tb-status',
      onEnter: function () { scTour('fitout', 'scurve'); },
      title: '③ The status date',
      body: '<ul><li>Progress is counted to the end of this day. Blank is today</li>' +
            '<li>The toolbar’s Scale sets the periods: days, weeks or months</li></ul>'
    },
    {
      target: '#scurveCard .canvas-wrap',
      onEnter: function () { scTour('fitout', 'scurve'); },
      title: '④ The S-curve',
      body: '<ul><li>Blue is planned value, gold is earned value, red is actual cost</li>' +
            '<li>The dashed line is the forecast, from the status date to the estimate at completion</li>' +
            '<li>Scroll to zoom, drag to pan, ⟳ to reset</li></ul>'
    },
    {
      target: '#setupCard',
      onEnter: function () { scTour('fitout', 'scurve'); },
      title: '⑤ Cost or % complete',
      body: '<ul><li><strong>Cost</strong> draws the money, with actual cost and EAC</li>' +
            '<li><strong>% complete</strong> draws the project’s progress, each task weighed as Weight by says</li></ul>'
    },
    {
      target: '#metrics',
      onEnter: function () { scTour('fitout', 'scurve'); },
      title: '⑥ Read the answer',
      body: '<ul><li>PV, EV and AC to the status date</li>' +
            '<li>ETC and EAC: the work left at its planned cost, and the total</li>' +
            '<li>The forecast finish, from the updated schedule</li></ul>'
    },
    {
      target: '#scurveCard .see-as',
      onEnter: function () { scTour('fitout', 'scurve'); },
      title: '⑦ See it another way',
      body: '<ul><li><strong>See as</strong> opens the same project as a Gantt chart, or as Activity on Node or Activity on Arrow, in a new tab</li></ul>'
    },
    {
      target: null,
      title: '✅ You are all set',
      body: '<ul><li>Save and open a scenario with the buttons in the Quick Start row</li>' +
            '<li>Download keeps the project in Excel</li>' +
            '<li>Replay this tour with the 🧭 button</li></ul>'
    }
  ]
};
