// The S-Curve Generator guide's live demos: guide-live.js opens the tool in a frame of this page
// and plays each scene in it. Before S.begin() a scene sets itself up, unseen; S.mark('...')
// names the moments the guide's steps refer to, in order (the guide's list under the demo has
// one item per mark); S.focus(part) zooms in on what a step is about, S.focus() shows the whole
// tool. Check them all with
//   node _ref/guide-check.mjs s-curve-generator
export const TOOL = {
  path: '../',
  seen: ['scurve-tour-v2-seen'],
  storage: {},
  ready: (win) => win.SCApp && win.SCApp.result && win.SCApp.result(),
};

const park = (S, x = 1150, y = 700) => S.glide(x, y, 500);
const view = (S, v, after = 1000) => S.click(`#toolbar .seg-btn[data-val="${v}"]`, { after });
const cell = (k, f) => `#sheetBody tr[data-k="${k}"] [data-f="${f}"]`;
const seg = (v) => `#setupCard .seg-btn[data-val="${v}"]`;
const preset = (S, k) => S.click(`.quick-start-btn[data-sc="${k}"]`, { after: 400 });
const openMenu = (S) => [].slice.call(S.doc.querySelectorAll('[role=menu]')).filter(m => m.getBoundingClientRect().height > 0)[0];

export const SCENES = [
  {
    name: 'layout', still: true,
    async run() {
      return { boxes: {
        project: '#projectCard',
        toolbar: '#toolbar',
        chart: '#scurveCard',
        answer: ['#verdict', '#metrics'],
      } };
    },
  },
  {
    name: 'quickstart',
    async run(S) {
      S.begin();
      S.mark('Pick an example');
      await S.focus('.quick-start-row', { pad: 90 });
      await S.moveTo('.quick-start-btn[data-sc="house"]', { ms: 700 });
      await S.wait(1600);
      await S.click('.quick-start-btn[data-sc="house"]', { after: 1200 });
      await S.focus();
      await S.wait(1400);
      S.mark('The same file as the Gantt chart');
      await S.focus(['#templateBtn', '#uploadBtn', '#downloadBtn'], { pad: 80 });
      for (const b of ['#uploadBtn', '#downloadBtn']) { await S.moveTo(b, { ms: 500 }); await S.wait(1000); }
      await S.focus();
      await park(S);
      await S.wait(1200);
    },
  },
  {
    // The schedule: a task's cost is its plan, its progress the work done.
    name: 'schedule',
    async run(S) {
      await preset(S, 'fitout');
      S.begin();
      S.mark('Open the table');
      await S.focus('#toolbar', { pad: 60 });
      await view(S, 'table', 1000);
      await S.focus('#tableCard', { pad: 20 });
      await S.wait(1000);
      S.mark('Cost is the plan');
      await S.focus('#resSheet', { pad: 60 });
      await S.moveTo('#resSheet', { ms: 700 });
      await S.wait(1600);
      S.mark('% complete');
      await S.reveal(cell(6, 'pct'), 0.5, 500);
      await S.focus([cell(6, 'pct'), cell(6, 'aFinish')], { pad: 100 });
      await S.fill(cell(6, 'pct'), '45', { delay: 180 });
      S.mark('Actual dates');
      await S.moveTo(cell(6, 'aStart'), { ms: 600 });
      await S.wait(1000);
      await S.moveTo(cell(6, 'aFinish'), { ms: 600 });
      await S.wait(1200);
      S.mark('Back to the curve');
      await S.focus('#toolbar', { pad: 60 });
      await view(S, 'scurve', 1200);
      await S.focus();
      await park(S);
      await S.wait(1200);
    },
  },
  {
    // How progress is measured, and to when.
    name: 'setup',
    async run(S) {
      S.begin();
      S.mark('From');
      await S.focus('#setupCard', { pad: 40 });
      await S.moveTo(seg('detailed'), { ms: 700 });
      await S.wait(1200);
      S.mark('Measure');
      await S.click(seg('weighted'), { after: 1600 });
      await S.click(seg('nominal'), { after: 1200 });
      S.mark('Planned spread');
      await S.focus('#spreadField', { pad: 120 });
      await S.choose('#spread', 'Even', { after: 1400 });
      S.mark('Status date');
      await S.focus('#statusField', { pad: 120 });
      await S.moveTo('#statusDate', { ms: 700 });
      await S.wait(1600);
      await S.focus();
      await park(S);
      await S.wait(1000);
    },
  },
  {
    // The answer: the curves, the gap, period by period.
    name: 'curve',
    async run(S) {
      S.begin();
      S.mark('Planned and actual');
      await S.focus('#chartCanvas', { pad: 30 });
      const b = await S.box('#chartCanvas');
      await S.glide(b.x + b.width * 0.35, b.y + b.height * 0.6, 700);
      await S.wait(800);
      await S.glide(b.x + b.width * 0.45, b.y + b.height * 0.55, 700);
      await S.wait(1200);
      S.mark('Each period');
      await S.click((S) => S.doc.getElementById('showBars').closest('label'), { after: 1200 });
      await S.click((S) => S.doc.getElementById('showBars').closest('label'), { after: 1000 });
      S.mark('Read the gap');
      await S.focus(['#verdict', '#metrics'], { pad: 30 });
      await S.moveTo('#mTime', { ms: 700 });
      await S.wait(1800);
      S.mark('Period by period');
      await S.focus();
      await S.scrollTo('#resultCard', 60, 900);
      await S.focus(['#resultCard'], { pad: 20 });
      await S.moveTo('#csvBtn', { ms: 700 });
      await S.wait(1600);
      await S.focus();
      await S.scrollTop(600);
      await park(S);
      await S.wait(800);
    },
  },
  {
    // No schedule: figures typed in period by period.
    name: 'periods',
    async run(S) {
      await preset(S, 'building');
      S.begin();
      S.mark('From Periods');
      await S.focus('#setupCard', { pad: 40 });
      await S.moveTo(seg('simple'), { ms: 700 });
      await S.wait(1400);
      S.mark('Type the figures');
      await S.reveal('#perBody [data-f="a"][data-r="7"]', 0.5, 500);
      await S.focus('#perBody [data-f="a"][data-r="7"]', { pad: 160 });
      await S.fill('#perBody [data-f="a"][data-r="7"]', '255000', { delay: 140 });
      await S.wait(800);
      S.mark('Per period or running totals');
      await S.focus('#entryField', { pad: 120 });
      await S.moveTo('#entryField', { ms: 700 });
      await S.wait(1600);
      S.mark('See as');
      await S.focus('#scurveCard .see-toggle', { pad: 80 });
      await S.click('#scurveCard .see-toggle', { after: 400 });
      await S.focus(['#scurveCard .see-toggle', openMenu], { pad: 40 });
      for (const v of ['gantt', 'arrow', 'node']) { await S.moveTo(`.see-opt[data-see="${v}"]`, { ms: 500 }); await S.wait(900); }
      await S.key('Escape', { after: 400 });
      await S.focus();
      await park(S);
      await S.wait(800);
    },
  },
];
