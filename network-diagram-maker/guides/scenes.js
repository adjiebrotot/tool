// The Project Schedule Network Diagram Maker guide's live demos: guide-live.js opens the tool in a frame of this
// page and plays each scene in it. Before S.begin() a scene sets itself up, unseen;
// S.mark('...') names the moments the guide's steps refer to, in order (the guide's list under
// the demo has one item per mark); S.focus(part) zooms in on what a step is about, S.focus()
// shows the whole tool. Check them all with
//   node _ref/guide-check.mjs network-diagram-maker
export const TOOL = {
  path: '../',
  seen: ['network-tour-v2-seen'],
  storage: {},
  ready: (win) => win.PSApp && win.PSApp.schedule && win.PSApp.schedule(),
};

const park = (S, x = 1150, y = 700) => S.glide(x, y, 500);
const view = (S, v, after = 1000) => S.click(`#toolbar .seg-btn[data-val="${v}"]`, { after });
const cell = (k, f) => `#sheetBody tr[data-k="${k}"] [data-f="${f}"]`;
const openMenu = (S) => [].slice.call(S.doc.querySelectorAll('[role=menu]')).filter(m => m.getBoundingClientRect().height > 0)[0];
const label = (id) => (S) => S.doc.getElementById(id).closest('label');

export const SCENES = [
  {
    name: 'layout', still: true,
    async run() {
      return { boxes: {
        project: '#projectCard',
        toolbar: '#toolbar',
        chart: '#arrowCard',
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
      await S.moveTo('.quick-start-btn[data-preset="textbook"]', { ms: 500 });
      await S.wait(1200);
      await S.click('.quick-start-btn[data-preset="textbook"]', { after: 1000 });
      S.mark('Or your own file');
      await S.focus(['#templateBtn', '#uploadBtn', '#downloadBtn'], { pad: 80 });
      for (const b of ['#templateBtn', '#uploadBtn', '#downloadBtn']) { await S.moveTo(b, { ms: 500 }); await S.wait(900); }
      await S.focus();
      await park(S);
      await S.wait(1200);
    },
  },
  {
    // The activity list: durations and what each waits for.
    name: 'table',
    async run(S) {
      S.begin();
      S.mark('Open the table');
      await S.focus('#toolbar', { pad: 60 });
      await view(S, 'table', 1000);
      await S.focus('#tableCard', { pad: 20 });
      await S.wait(800);
      S.mark('Durations');
      await S.focus(cell(2, 'dur'), { pad: 160 });
      await S.fill(cell(2, 'dur'), '6', { delay: 180 });
      await S.wait(800);
      S.mark('Predecessors');
      await S.focus(`#sheetBody tr[data-k="4"] td.c-link`, { pad: 160 });
      await S.moveTo(`#sheetBody tr[data-k="4"] td.c-link`, { ms: 700 });
      await S.wait(1600);
      S.mark('Back to the diagram');
      await S.focus('#toolbar', { pad: 60 });
      await view(S, 'arrow', 1200);
      await S.focus();
      await park(S);
      await S.wait(1200);
    },
  },
  {
    // Activity on arrow: events, activities, dummies, the critical path.
    name: 'arrow',
    async run(S) {
      S.begin();
      S.mark('Events');
      await S.focus('#arrowStage', { pad: 20 });
      await S.moveTo('#arrowStage .a-nhit[data-k="n1"]', { ms: 700 });
      await S.wait(1200);
      await S.moveTo('#arrowStage .a-nhit[data-k="n2"]', { ms: 600 });
      await S.wait(1200);
      S.mark('Activities');
      await S.moveTo('#arrowStage .a-hit[data-k="3"]', { ms: 700 });
      await S.wait(1600);
      S.mark('Dummies');
      await S.moveTo('#arrowStage path[stroke-dasharray]', { ms: 700 });
      await S.wait(1600);
      S.mark('The critical path');
      await S.focus(['#arrowCard .chart-opts', '#arrowStage'], { pad: 40 });
      await S.moveTo('#arrowStage path[stroke-dasharray]', { ms: 700 });
      await S.wait(1600);
      await S.focus();
      await park(S);
      await S.wait(1000);
    },
  },
  {
    // Activity on node: a box per activity, edited in place, with progress.
    name: 'node',
    async run(S) {
      S.begin();
      S.mark('Switch to nodes');
      await S.focus('#toolbar', { pad: 60 });
      await view(S, 'node', 1200);
      await S.scrollTo('#nodeCard', 12, 600);
      await S.focus('#nodeStage', { pad: 20 });
      S.mark('A box per activity');
      await S.moveTo('#nodeStage .n-hit[data-k="3"]', { ms: 800 });
      await S.wait(1800);
      S.mark('Edit on the diagram');
      await S.click('#nodeStage .n-hit[data-k="3"]', { after: 1300 });
      await S.focus('#taskPop', { pad: 60 });
      await S.wait(1400);
      await S.key('Escape', { after: 500 });
      S.mark('Progress');
      await S.scrollTo('#nodeCard .chart-opts', 150, 500);
      await S.focus('#nodeCard .chart-opts', { pad: 90 });
      await S.click('#nodeCard [data-display]', { after: 700 });
      await S.focus('#displayModal .ps-dialog', { pad: 60 });
      await S.click(label('nActual'), { after: 900 });
      await S.click('#displayModal .ps-dialog-foot [data-act="close"]', { after: 900 });
      await S.focus('#nodeStage', { pad: 20 });
      await S.wait(1600);
      await S.focus();
      await park(S);
      await S.wait(1000);
    },
  },
  {
    // A large network fitted to a slide, then the other ways to see it.
    name: 'compact',
    async run(S) {
      await S.click('.quick-start-btn[data-preset="house"]', { after: 400 });
      await view(S, 'arrow', 400);
      S.begin();
      S.mark('Compact');
      await S.focus('#arrowCompactBtn', { pad: 120 });
      await S.click('#arrowCompactBtn', { after: 1200 });
      await S.focus('#arrowStage', { pad: 20 });
      await S.wait(1400);
      S.mark('Choose a shape');
      await S.focus('#arrowCompactChev', { pad: 140 });
      await S.click('#arrowCompactChev', { after: 400 });
      await S.focus(['#arrowCompactChev', openMenu], { pad: 40 });
      await S.moveTo('[data-fit="4:3"]', { ms: 600 });
      await S.wait(700);
      await S.click('[data-fit="4:3"]', { after: 1200 });
      await S.focus('#arrowStage', { pad: 20 });
      await S.wait(1400);
      S.mark('See as');
      await S.focus('#arrowCard .see-toggle', { pad: 80 });
      await S.click('#arrowCard .see-toggle', { after: 400 });
      await S.focus(['#arrowCard .see-toggle', openMenu], { pad: 40 });
      for (const v of ['gantt', 'scurve', 'node']) { await S.moveTo(`.see-opt[data-see="${v}"]`, { ms: 500 }); await S.wait(900); }
      await S.key('Escape', { after: 400 });
      S.mark('Share a diagram');
      await S.focus('#arrowCard .share-toggle', { pad: 60 });
      await S.click('#arrowCard .share-toggle', { after: 300 });
      await S.focus(['#arrowCard .share-toggle', openMenu], { pad: 30 });
      for (const t of ['Download as PNG', 'Share as link']) {
        await S.moveTo({ text: t, in: '[role=menu]' }, { ms: 500 });
        await S.wait(900);
      }
      await S.key('Escape');
      await S.focus();
      await park(S);
      await S.wait(800);
    },
  },
];
