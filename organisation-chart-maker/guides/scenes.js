// The Organisation Chart Maker guide's live demos: guide-live.js opens the tool in a frame of this
// page and plays each scene in it. Before S.begin() a scene sets itself up, unseen; S.mark('...')
// names the moments the guide's steps refer to, in order (the guide's list under the demo has one
// item per mark); S.focus(part) zooms in on what a step is about, S.focus() shows the whole tool.
// Check them all with
//   node _ref/guide-check.mjs organisation-chart-maker
export const TOOL = {
  path: '../',
  seen: ['organisation-chart-maker-tour-v1-seen'],
  storage: {},
  ready: (win) => win.OCApp && win.OCApp.model,
};

const park = (S, x = 1150, y = 700) => S.glide(x, y, 500);
const view = (S, v, after = 1000) => S.click(`#toolbar .seg-btn[data-val="${v}"]`, { after });
const cell = (i, f) => `#sheetBody tr[data-i="${i}"] [data-f="${f}"]`;
// A person's card (or chip) on a chart, found by name.
const card = (stage, name) => (S) => {
  const p = S.win.OCApp.model().people.find(x => x.name === name);
  return p && S.doc.querySelector(`#${stage} [data-k="p:${p.id}"]`);
};
const openMenu = (S) => [].slice.call(S.doc.querySelectorAll('[role=menu]')).filter(m => m.getBoundingClientRect().height > 0)[0];

export const SCENES = [
  {
    name: 'layout', still: true,
    async run() {
      return { boxes: {
        org: '#orgCard',
        toolbar: '#toolbar',
        chart: '#treeCard',
      } };
    },
  },
  {
    name: 'quickstart',
    async run(S) {
      S.begin();
      S.mark('Pick an example');
      await S.focus('.quick-start-row', { pad: 90 });
      await S.moveTo('.quick-start-btn[data-preset="projects"]', { ms: 700 });
      await S.wait(1800);
      await S.click('.quick-start-btn[data-preset="projects"]', { after: 1200 });
      S.mark('Name it');
      await S.focus('#orgName', { pad: 120 });
      await S.fill('#orgName', 'Harbour projects', { delay: 120 });
      await S.wait(800);
      S.mark('Or your own file');
      await S.focus(['#templateBtn', '#uploadBtn', '#downloadBtn'], { pad: 80 });
      for (const b of ['#templateBtn', '#uploadBtn', '#downloadBtn']) { await S.moveTo(b, { ms: 500 }); await S.wait(900); }
      await S.focus();
      await park(S);
      await S.wait(1200);
    },
  },
  {
    // The table: a title, a team leader, a second team for one person, a check, then the Team sheet.
    name: 'table',
    async run(S) {
      await view(S, 'table', 300);
      S.begin();
      S.mark('People');
      await S.focus(cell(15, 'title'), { pad: 200 });
      await S.fill(cell(15, 'title'), 'Senior Product Designer', { delay: 90 });
      await S.wait(600);
      S.mark('Team leader');
      await S.focus(cell(0, 'lead'), { pad: 200 });
      await S.click(cell(0, 'lead'), { after: 1300 });
      S.mark('A second team or role');
      await S.focus(['#rowTools', cell(11, 'name')], { pad: 60 });
      await S.click(cell(11, 'name'), { after: 500 });
      await S.click('#dupBtn', { after: 900 });
      await S.fill(`#sheetBody tr[data-i="12"] [data-pk="team"]`, 'Platform', { end: 'Enter', after: 1200 });
      S.mark('Checks');
      await S.focus(cell(7, 'coord'), { pad: 200 });
      await S.fill(cell(7, 'coord'), 'Sam Lee', { delay: 140, end: 'Enter' });
      await S.focus('#checks', { pad: 60 });
      await S.wait(1800);
      S.mark('Roles and Team');
      await S.focus('.side-switch', { pad: 90 });
      await S.click('.side-switch .seg-btn[data-val="teams"]', { after: 900 });
      await S.focus('#sheetWrap', { pad: 40 });
      await S.wait(2000);
      await S.focus();
      await park(S);
      await S.wait(1000);
    },
  },
  {
    // The hierarchy: a card read, a card edited, coordination, colour.
    name: 'tree',
    async run(S) {
      S.begin();
      S.mark('Read the cards');
      await S.focus(card('treeStage', 'Daniel Okafor'), { pad: 120 });
      await S.moveTo(card('treeStage', 'Daniel Okafor'), { ms: 800 });
      await S.wait(1800);
      S.mark('Edit on the chart');
      await S.click(card('treeStage', 'Daniel Okafor'), { after: 900 });
      await S.focus('#personPop', { pad: 60 });
      await S.fill('#personPop [data-f="title"]', 'Chief Technology Officer, Co-founder', { delay: 70 });
      await S.wait(800);
      await S.key('Escape', { after: 500 });
      S.mark('Display');
      await S.focus('#treeCard .chart-opts', { pad: 90 });
      await S.click('#treeCard [data-display]', { after: 700 });
      await S.focus('#displayModal .oc-dialog', { pad: 60 });
      await S.click((S) => S.doc.getElementById('tCoord').closest('label'), { after: 600 });
      await S.click((S) => S.doc.getElementById('cLoc').closest('label'), { after: 700 });
      await S.click('#displayModal .oc-dialog-foot [data-act="close"]', { after: 500 });
      await S.focus('#treeStage', { pad: 30 });
      await S.wait(1400);
      await S.click('#treeCard [data-display]', { after: 500 });
      await S.click('#displayModal [data-act="reset"]', { after: 300 });
      await S.click((S) => S.doc.getElementById('tCoord').closest('label'), { after: 400 });
      await S.click('#displayModal .oc-dialog-foot [data-act="close"]', { after: 500 });
      await S.focus('#treeStage', { pad: 30 });
      await S.wait(1000);
      S.mark('Colour by');
      await S.focus('#treeCard .chart-opts', { pad: 90 });
      await S.click('#treeCard [data-display]', { after: 600 });
      await S.focus('#displayModal .oc-dialog', { pad: 60 });
      await S.choose('#tColour', 'Location', { after: 700 });
      await S.click('#displayModal .oc-dialog-foot [data-act="close"]', { after: 500 });
      await S.focus('#treeStage', { pad: 30 });
      await S.wait(1600);
      await S.focus();
      await park(S);
      await S.wait(1000);
    },
  },
  {
    // The matrix: the project matrix, turned round, coloured by role group.
    name: 'matrix',
    async run(S) {
      S.win.OCApp.preset('projects');
      await view(S, 'matrix', 300);
      S.begin();
      S.mark('Teams against roles');
      await S.focus('#matrixStage', { pad: 30 });
      await S.moveTo(card('matrixStage', 'Marco Bianchi'), { ms: 800 });
      await S.wait(1800);
      S.mark('Turn it round');
      await S.focus('#matrixCard .chart-opts', { pad: 90 });
      await S.click('#matrixCard .seg-btn[data-val="roles"]', { after: 900 });
      await S.focus('#matrixStage', { pad: 30 });
      await S.wait(1600);
      S.mark('Colour by');
      await S.focus('#matrixCard .chart-opts', { pad: 90 });
      await S.click('#matrixCard [data-display]', { after: 600 });
      await S.focus('#displayModal .oc-dialog', { pad: 60 });
      await S.choose('#mColour', 'Role group', { after: 700 });
      await S.click('#displayModal .oc-dialog-foot [data-act="close"]', { after: 500 });
      await S.focus('#matrixStage', { pad: 30 });
      await S.wait(1600);
      await S.focus();
      await park(S);
      await S.wait(1000);
    },
  },
  {
    // What to share, and what to keep.
    name: 'share',
    async run(S) {
      S.begin();
      S.mark('Share a chart');
      await S.focus('#treeCard .share-toggle', { pad: 60 });
      await S.click('#treeCard .share-toggle', { after: 300 });
      await S.focus(['#treeCard .share-toggle', openMenu], { pad: 30 });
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
