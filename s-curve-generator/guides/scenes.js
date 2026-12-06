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
const td = (k, c) => `#sheetBody tr[data-k="${k}"] td.${c}`;
const seg = (v) => `#setupCard .seg-btn[data-val="${v}"]`;
const openMenu = (S) => [].slice.call(S.doc.querySelectorAll('[role=menu]')).filter(m => m.getBoundingClientRect().height > 0)[0];

export const SCENES = [
  {
    name: 'layout', still: true,
    async run() {
      return { boxes: {
        project: '#projectCard',
        toolbar: '#toolbar',
        chart: '#scurveCard',
        answer: ['#metrics'],
      } };
    },
  },
  {
    name: 'quickstart',
    async run(S) {
      S.begin();
      S.mark('Pick an example');
      await S.focus('.quick-start-row', { pad: 90 });
      await S.moveTo('.quick-start-btn[data-preset="house"]', { ms: 700 });
      await S.wait(1600);
      await S.click('.quick-start-btn[data-preset="house"]', { after: 1200 });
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
    // The schedule: a task's cost is its plan; in the Actuals, its progress is the work done and its spend the actual cost.
    // The office fit-out, the page's own example: row 6 is the partitions, under way.
    name: 'schedule',
    async run(S) {
      S.begin();
      S.mark('Open the table');
      await S.focus('#toolbar', { pad: 60 });
      await view(S, 'table', 1000);
      // The table's card just under the toolbar (which stays on top), its rows in the frame.
      await S.scrollTo('#tableCard', 72, 600);
      await S.focus('#tableCard', { pad: 20 });
      await S.wait(1000);
      S.mark('Cost is the plan');
      await S.reveal(td(6, 'c-res'), 0.4, 500);
      await S.focus([cell(6, 'name'), td(6, 'c-res')], { pad: 100 });
      await S.moveTo(td(6, 'c-res'), { ms: 700 });
      await S.wait(1600);
      S.mark('% complete');
      await S.focus('.side-switch', { pad: 90 });
      await S.click('.side-switch .seg-btn[data-val="act"]', { after: 900 });
      await S.reveal(cell(6, 'pct'), 0.4, 500);
      await S.focus([td(6, 'c-sched'), cell(6, 'pct')], { pad: 100 });
      await S.fill(cell(6, 'pct'), '45', { delay: 180 });
      await S.wait(900);
      S.mark('Actual cost');
      await S.reveal(td(6, 'c-res.c-act'), 0.4, 500);
      await S.focus([cell(6, 'pct'), td(6, 'c-res.c-act')], { pad: 100 });
      await S.moveTo(td(6, 'c-res.c-act'), { ms: 600 });
      await S.wait(1400);
      S.mark('Back to the curve');
      await S.focus('#toolbar', { pad: 60 });
      await view(S, 'scurve', 1200);
      await S.focus();
      await S.scrollTop(600);
      await park(S);
      await S.wait(1200);
    },
  },
  {
    // How progress is measured, and to when.
    name: 'setup',
    async run(S) {
      S.begin();
      S.mark('Measure');
      // Measure sits under the cards, below the first screen.
      await S.scrollTo('#setupCard', 300, 800);
      await S.focus('#setupCard', { pad: 40 });
      await S.click(seg('weighted'), { after: 1600 });
      await S.click(seg('nominal'), { after: 1200 });
      S.mark('Weight by');
      await S.focus();
      await S.scrollTop(700);
      await S.focus('#projectCard .pf-weight', { pad: 120 });
      await S.moveTo('#projectCard .pf-weight .seg-btn[data-val="duration"]', { ms: 700 });
      await S.wait(1500);
      S.mark('Status date');
      await S.focus('#toolbar .tb-status', { pad: 120 });
      await S.moveTo('#toolbar .tb-status .sdate-face', { ms: 700 });
      await S.wait(1600);
      await S.focus();
      await park(S);
      await S.wait(1000);
    },
  },
  {
    // The answer: the curves to the status date and the forecast after it, the cards, period by period.
    name: 'curve',
    async run(S) {
      S.begin();
      S.mark('Planned, earned and actual');
      // The chart sits under the cards: bring it up under the toolbar first.
      await S.scrollTo('#chartCanvas', 150, 800);
      await S.focus('#chartCanvas', { pad: 30 });
      const b = await S.box('#chartCanvas');
      await S.glide(b.x + b.width * 0.35, b.y + b.height * 0.6, 700);
      await S.wait(800);
      await S.glide(b.x + b.width * 0.5, b.y + b.height * 0.5, 700);
      await S.wait(1000);
      S.mark('The forecast');
      await S.glide(b.x + b.width * 0.8, b.y + b.height * 0.35, 800);
      await S.wait(1400);
      S.mark('Read the cards');
      await S.focus();
      await S.scrollTo('#metrics', 80, 800);
      await S.focus(['#metrics'], { pad: 30 });
      await S.moveTo('#mEac', { ms: 700 });
      await S.wait(1800);
      S.mark('Period by period');
      await S.focus();
      await S.scrollTo('#resultCard', 72, 900);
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
    // Another way to see it, and what to keep.
    name: 'share',
    async run(S) {
      S.begin();
      S.mark('See as');
      await S.focus('#scurveCard .see-toggle', { pad: 80 });
      await S.click('#scurveCard .see-toggle', { after: 400 });
      await S.focus(['#scurveCard .see-toggle', openMenu], { pad: 40 });
      for (const v of ['gantt', 'node', 'arrow']) { await S.moveTo(`.see-opt[data-see="${v}"]`, { ms: 500 }); await S.wait(900); }
      await S.key('Escape', { after: 400 });
      S.mark('Keep it in Excel');
      await S.focus(['#uploadBtn', '#downloadBtn'], { pad: 100 });
      await S.moveTo('#downloadBtn', { ms: 800 });
      await S.wait(1100);
      await S.moveTo('#uploadBtn', { ms: 500 });
      await S.wait(1000);
      await S.focus();
      await park(S);
      await S.wait(800);
    },
  },
];
