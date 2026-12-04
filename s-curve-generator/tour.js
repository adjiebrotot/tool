/* Guided-tour config for the S-Curve Generator.
   The shared engine (../tour-shared.js) reads this object.

   The steps show the office fit-out, from its schedule, and one Periods
   example, so every one lands on a drawn curve. Whatever was open before
   (the project, the curve's fields and its own tables) is put back when the
   tour ends, however it ends: it is the mini cache's own snapshot. */
function scTour(key, v) {
  if (!window.SCApp || !window.PSApp) return;
  var on = document.querySelector('.quick-start-btn.active');
  if (!on || on.getAttribute('data-sc') !== key) window.SCApp.preset(key);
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
    return { s: p.snapshot(), q: on ? on.getAttribute('data-sc') : '' };
  },
  restoreState: function (s) {
    var p = window.PSApp && window.PSApp.persist();
    if (!s || !p) return;
    p.load(s.s);
    document.querySelectorAll('.quick-start-btn').forEach(function (b) { b.classList.toggle('active', !!s.q && b.getAttribute('data-sc') === s.q); });
  },
  steps: [
    {
      target: null,
      title: '👋 Welcome to the S-Curve Generator',
      body: 'See <strong>how much is done, cumulatively, over time</strong>: planned against actual, as cost or as percent complete, ' +
            'from the same project as your Gantt chart. About a minute.'
    },
    {
      target: '#projectCard',
      onEnter: function () { scTour('fitout', 'scurve'); },
      title: '① Start from an example or a file',
      body: '<ul><li>Office fit-out and House build draw from a schedule</li>' +
            '<li>The other three are typed in period by period</li>' +
            '<li>Upload opens the same Excel file as the Gantt Chart Maker</li></ul>'
    },
    {
      target: '#tableCard',
      onEnter: function () { scTour('fitout', 'table'); },
      title: '② The project, in the Table',
      body: '<ul><li>The same template as the Gantt chart and the network diagrams</li>' +
            '<li>A task’s cost (Resources) is its planned value</li>' +
            '<li><strong>% complete</strong>, <strong>Actual start</strong> and <strong>Actual finish</strong> make the actual line</li></ul>'
    },
    {
      target: '#setupCard',
      onEnter: function () { scTour('fitout', 'scurve'); },
      title: '③ How progress is measured',
      body: '<ul><li><strong>From</strong> the schedule, or from periods typed in</li>' +
            '<li><strong>Measure</strong> a value such as cost, task % × weight, or overall %</li>' +
            '<li>The <strong>status date</strong> is where actual stops</li>' +
            '<li>The toolbar’s Scale sets the periods: days, weeks or months</li></ul>'
    },
    {
      target: '#scurveCard .canvas-wrap',
      onEnter: function () { scTour('fitout', 'scurve'); },
      title: '④ The S-curve',
      body: '<ul><li>Blue is planned, gold is actual, both running totals</li>' +
            '<li>The bars are what each period adds</li>' +
            '<li>Scroll to zoom, drag to pan, ⟳ to reset</li></ul>'
    },
    {
      target: '#dataCard',
      onEnter: function () { scTour('building', 'scurve'); },
      title: '⑤ No schedule? Type the periods in',
      body: '<ul><li>From <strong>Periods</strong>: one row a month, week or day</li>' +
            '<li>Values per period or as running totals</li>' +
            '<li>Leave Actual blank for periods not reported yet</li></ul>'
    },
    {
      target: '#metrics',
      onEnter: function () { scTour('fitout', 'scurve'); },
      title: '⑥ Read the answer',
      body: '<ul><li>Planned and actual to date, and the gap between them</li>' +
            '<li>The gap in time: how far behind or ahead the work is</li>' +
            '<li>Period by period, in the table under the chart</li></ul>'
    },
    {
      target: '#scurveCard .see-as',
      onEnter: function () { scTour('fitout', 'scurve'); },
      title: '⑦ See it another way',
      body: '<ul><li><strong>See as</strong> opens the same project as a Gantt chart, for when each task happens</li>' +
            '<li>Or as an arrow or node diagram, for what depends on what</li></ul>'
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
