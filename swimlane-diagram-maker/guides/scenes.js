// The Swimlane Diagram Maker guide's live demos: guide-live.js opens the tool in a frame of this
// page and plays each scene in it. Before S.begin() a scene sets itself up, unseen;
// S.mark('...') names the moments the guide's steps refer to, in order (the guide's list under
// the demo has one item per mark); S.focus(part) zooms in on what a step is about, S.focus()
// shows the whole tool. Check them all with
//   node _ref/guide-check.mjs swimlane-diagram-maker
export const TOOL = {
  path: '../',
  seen: ['swimlane-tour-v1-seen'],
  storage: { 'abt:ctrl:/swimlane-diagram-maker/': '1' },   // the settings card left open
  ready: (win) => win.SLApp && win.document.querySelector('#slStage svg'),
};

const park = (S, x = 1150, y = 700) => S.glide(x, y, 500);
const tab = (S, name, after = 700) => S.click(`.ctrl-tab[data-tab="${name}"]`, { after });
const preset = (S, key, after = 400) => S.click(`.quick-start-btn[data-preset="${key}"]`, { after });
const openMenu = (S) => [].slice.call(S.doc.querySelectorAll('[role=menu]')).filter(m => m.getBoundingClientRect().height > 0)[0];
// A point in a lane's body, `at` of the way along it (the lanes of Blank are L1, L2 and L3).
const inLane = async (S, id, at) => {
  const b = await S.box(`#slStage g[data-k="lane:${id}"]`);
  return { x: b.x + b.width * at, y: b.y + b.height / 2 };
};
// The shapes on the sheet, in the order they were drawn: the newest is the last.
const lastShape = (S) => { const g = S.doc.querySelectorAll('#slStage g[data-k^="shape:"]'); return g[g.length - 1] || null; };

export const SCENES = [
  {
    name: 'layout', still: true,
    async run() {
      return { boxes: {
        settings: 'aside.controls',
        toolbar: '#slToolbar',
        palette: '#slPalette',
        sheet: '#slWrap',
      } };
    },
  },
  {
    name: 'quickstart',
    async run(S) {
      S.begin();
      S.mark('Pick an example');
      await S.focus('.quick-start-row', { pad: 60 });
      await S.moveTo('.quick-start-btn[data-preset="purchase-approval"]', { ms: 700 });
      await S.wait(1600);
      await S.moveTo('.quick-start-btn[data-preset="onboarding"]', { ms: 500 });
      await S.wait(1200);
      await preset(S, 'onboarding', 600);
      await S.focus();
      await S.wait(1800);
      S.mark('Keep it as a file');
      await S.focus('.scenario-io', { pad: 120 });
      for (const b of ['.scenario-io .scenario-save', '.scenario-io .scenario-load']) { await S.moveTo(b, { ms: 500 }); await S.wait(1100); }
      await S.focus();
      await park(S);
      await S.wait(1000);
    },
  },
  {
    // The Lanes tab: the direction, how many, their names.
    name: 'lanes',
    async run(S) {
      S.begin();
      S.mark('Horizontal or vertical');
      await S.focus(['#orientSeg', '#slWrap'], { pad: 20 });
      await S.click('#orientSeg .seg-btn[data-val="v"]', { after: 1800 });
      await S.click('#orientSeg .seg-btn[data-val="h"]', { after: 1400 });
      S.mark('How many lanes');
      await S.focus(['#laneCount', '#slWrap'], { pad: 20 });
      await S.click('#lanePlus', { after: 1400 });
      S.mark('Name each lane');
      await S.reveal('#laneList .lane-row:last-child', 0.6, 500);
      await S.focus('#laneList .lane-row:last-child', { pad: 120 });
      await S.fill('#laneList .lane-row:last-child [data-f="name"]', 'Carrier', { delay: 160 });
      await S.focus();
      await S.wait(1400);
      await park(S);
      await S.wait(800);
    },
  },
  {
    // A blank sheet: a shape dragged in, the next step dragged out of it, words, a fill.
    name: 'steps',
    async run(S) {
      await preset(S, 'blank', 500);
      S.begin();
      S.mark('Drag in a shape');
      await S.focus(['#slPalette .pal-grid[data-cat="flow"]', '#slWrap'], { pad: 10 });
      await S.drag('.pal-btn[data-type="terminator"]', await inLane(S, 'L1', 0.14), { ms2: 1000, after: 900 });
      S.mark('Connect the next step');
      await S.focus('#slWrap', { pad: 10 });
      await S.drag('.ov-port[data-port="r"]', await inLane(S, 'L2', 0.42), { ms1: 700, ms2: 1100, after: 1200 });
      S.mark('Write in it');
      await S.dblclick(lastShape, { after: 600 });
      await S.fill('#slEdit', 'Check the request', { click: false, end: 'Enter', delay: 110, after: 900 });
      await S.dblclick('#slStage g[data-k^="shape:"]', { after: 600 });
      await S.fill('#slEdit', 'Request in', { click: false, end: 'Enter', delay: 110, after: 900 });
      S.mark('Change its look');
      await S.focus('#slToolbar', { pad: 60 });
      await S.click('#tbFormat .swatch-btn.with-label', { after: 600 });
      await S.focus(['#tbFormat .swatch-btn.with-label', '.swatch-pop'], { pad: 40 });
      await S.click('.swatch-pop [data-c="#DCE8FB"]', { after: 900 });
      await S.focus();
      await S.wait(1400);
      await park(S);
      await S.wait(800);
    },
  },
  {
    // The Groups tab on Order to cash: its lane groups, then a phase added.
    name: 'groups',
    async run(S) {
      S.begin();
      S.mark('Lane groups');
      await S.focus('.ctrl-tabs', { pad: 60 });
      await tab(S, 'groups', 800);
      await S.focus(['#groupList', '#slWrap'], { pad: 20 });
      await S.moveTo('#groupList .item-row:last-child [data-f="from"]', { ms: 700 });
      await S.wait(1200);
      await S.moveTo('#groupList .item-row:last-child [data-f="to"]', { ms: 500 });
      await S.wait(1400);
      S.mark('Phases');
      await S.reveal('#addPhase', 0.75, 500);
      await S.focus(['#phaseList', '#addPhase'], { pad: 60 });
      await S.click('#addPhase', { after: 900 });
      await S.fill('#phaseList .item-row:last-child [data-f="name"]', 'Review', { delay: 160 });
      await S.focus();
      await S.wait(1600);
      await park(S);
      await S.wait(800);
    },
  },
  {
    // Seeing the diagram: zoom, fit, full screen, then the ways out.
    name: 'share',
    async run(S) {
      S.begin();
      S.mark('Zoom and fit');
      await S.focus('#slWrap', { pad: 10 });
      await S.click('#zoomIn', { after: 700 });
      await S.click('#zoomIn', { after: 1200 });
      await S.click('#fitBtn', { after: 1200 });
      S.mark('Full screen');
      await S.click('#slFull', { after: 2000 });
      await S.click('#slFull', { after: 1000 });
      S.mark('Share');
      await S.focus('#slCard .share-toggle', { pad: 80 });
      await S.click('#slCard .share-toggle', { after: 300 });
      await S.focus(['#slCard .share-toggle', openMenu], { pad: 40 });
      for (const t of ['Download as SVG', 'Download as PNG', 'Share as link']) {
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
