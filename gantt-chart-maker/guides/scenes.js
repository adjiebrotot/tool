// The Gantt Chart Maker guide's live demos: guide-live.js opens the tool in a frame of this page
// and plays each scene in it. Before S.begin() a scene sets itself up, unseen; S.mark('...')
// names the moments the guide's steps refer to, in order (the guide's list under the demo has
// one item per mark); S.focus(part) zooms in on what a step is about, S.focus() shows the whole
// tool. Check them all with
//   node _ref/guide-check.mjs gantt-chart-maker
export const TOOL = {
  path: '../',
  seen: ['gantt-tour-v1-seen'],
  storage: {},
  ready: (win) => win.PSApp && win.PSApp.schedule && win.PSApp.schedule(),
};

const park = (S, x = 1150, y = 700) => S.glide(x, y, 500);
const view = (S, v, after = 1000) => S.click(`#toolbar .seg-btn[data-val="${v}"]`, { after });
const cell = (k, f) => `#sheetBody tr[data-k="${k}"] [data-f="${f}"]`;
const openMenu = (S) => [].slice.call(S.doc.querySelectorAll('[role=menu]')).filter(m => m.getBoundingClientRect().height > 0)[0];

export const SCENES = [
  {
    name: 'layout', still: true,
    async run() {
      return { boxes: {
        project: '#projectCard',
        toolbar: '#toolbar',
        chart: '#ganttCard',
      } };
    },
  },
  {
    name: 'quickstart',
    async run(S) {
      S.begin();
      S.mark('Pick an example');
      await S.focus('.quick-start-row', { pad: 90 });
      await S.moveTo('.quick-start-btn[data-preset="software"]', { ms: 700 });
      await S.wait(1800);
      await S.click('.quick-start-btn[data-preset="software"]', { after: 1200 });
      S.mark('Name, start and days');
      await S.focus(['#projName', '#projStart', '#calBtn'], { pad: 80 });
      await S.moveTo('#projName', { ms: 600 });
      await S.wait(900);
      await S.moveTo('#projStart', { ms: 600 });
      await S.wait(1000);
      await S.moveTo('#calBtn', { ms: 600 });
      await S.wait(1200);
      S.mark('Or your own file');
      await S.focus(['#templateBtn', '#uploadBtn', '#downloadBtn'], { pad: 80 });
      for (const b of ['#templateBtn', '#uploadBtn', '#downloadBtn']) { await S.moveTo(b, { ms: 500 }); await S.wait(900); }
      await S.focus();
      await park(S);
      await S.wait(1200);
    },
  },
  {
    // The table: a duration and a dependency in the Plan, then the Actuals beside the schedule.
    name: 'table',
    async run(S) {
      await view(S, 'table', 300);
      S.begin();
      S.mark('Durations');
      // The table scrolls in its own box, taller than the frame: bring the row up into view.
      await S.reveal(cell(10, 'dur'), 0.2, 500);
      await S.focus(cell(10, 'dur'), { pad: 160 });
      await S.fill(cell(10, 'dur'), '10', { delay: 180 });
      await S.wait(900);
      S.mark('Predecessors');
      await S.reveal(`#sheetBody tr[data-k="5"] td.c-link`, 0.2, 500);
      await S.focus(`#sheetBody tr[data-k="5"] td.c-link`, { pad: 160 });
      await S.moveTo(`#sheetBody tr[data-k="5"] td.c-link`, { ms: 700 });
      await S.wait(1600);
      S.mark('Actuals');
      await S.focus('.side-switch', { pad: 90 });
      await S.click('.side-switch .seg-btn[data-val="act"]', { after: 900 });
      await S.reveal(cell(9, 'pct'), 0.2, 500);
      await S.focus([`#sheetBody tr[data-k="9"] td.c-sched`, cell(9, 'pct')], { pad: 90 });
      await S.moveTo(`#sheetBody tr[data-k="9"] td.c-sched`, { ms: 600 });
      await S.wait(1200);
      await S.fill(cell(9, 'pct'), '40', { delay: 180 });
      await S.wait(1400);
      await S.focus();
      await park(S);
      await S.wait(1000);
    },
  },
  {
    // The chart: the bars, a click on one, Actuals and the scale.
    name: 'gantt',
    async run(S) {
      // The chart's card just under the toolbar (which stays on top), so the bars fill the frame.
      await S.scrollTo('#ganttCard', 72, 0);
      S.begin();
      S.mark('Read the bars');
      await S.focus('#ganttStage', { pad: 30 });
      await S.moveTo('#ganttStage .g-hit[data-k="2"]', { ms: 800 });
      await S.wait(1600);
      S.mark('Edit on the chart');
      await S.click('#ganttStage .g-hit[data-k="2"]', { after: 1400 });
      await S.focus(['#taskPop'], { pad: 60 });
      await S.wait(1400);
      await S.key('Escape', { after: 500 });
      S.mark('Actuals');
      await S.focus('#ganttCard .chart-opts', { pad: 90 });
      await S.click((S) => S.doc.getElementById('gActual').closest('label'), { after: 1400 });
      await S.focus('#ganttStage', { pad: 30 });
      await S.wait(1600);
      S.mark('Status date');
      await S.focus('#toolbar .tb-status', { pad: 120 });
      await S.moveTo('#toolbar .tb-status .sdate-face', { ms: 600 });
      await S.wait(1500);
      S.mark('Time scale');
      await S.focus('#toolbar', { pad: 60 });
      await S.click('#toolbar .seg-btn[data-val="week"]', { after: 1300 });
      await S.focus();
      await park(S);
      await S.wait(1200);
    },
  },
  {
    // Another way to see it, and what to keep.
    name: 'share',
    async run(S) {
      // The chart's card just under the toolbar, so its menus open in full inside the frame.
      await S.scrollTo('#ganttCard', 72, 0);
      S.begin();
      S.mark('See as');
      await S.focus('#ganttCard .see-toggle', { pad: 80 });
      await S.click('#ganttCard .see-toggle', { after: 400 });
      await S.focus(['#ganttCard .see-toggle', openMenu], { pad: 40 });
      for (const v of ['scurve', 'node', 'arrow']) { await S.moveTo(`.see-opt[data-see="${v}"]`, { ms: 500 }); await S.wait(900); }
      await S.key('Escape', { after: 400 });
      S.mark('Share a chart');
      await S.focus('#ganttCard .share-toggle', { pad: 60 });
      await S.click('#ganttCard .share-toggle', { after: 300 });
      await S.focus(['#ganttCard .share-toggle', openMenu], { pad: 30 });
      for (const t of ['Download as PNG', 'Share as link', 'Embed as HTML']) {
        await S.moveTo({ text: t, in: '[role=menu]' }, { ms: 500 });
        await S.wait(900);
      }
      await S.key('Escape');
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
