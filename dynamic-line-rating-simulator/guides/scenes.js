// The Dynamic Line Rating Simulator guide's live demos: guide-live.js opens the tool in a frame of
// this page and plays each scene in it. Before S.begin() a scene sets itself up, unseen;
// S.mark('...') names the moments the guide's steps refer to, in order (the guide's list under the
// demo has one item per mark); S.focus(part) zooms in on what a step is about, S.focus() shows the
// whole tool. Every run stays on a Quick Start's line and 2025, whose weather is baked in qs/, so
// no scene downloads from NASA POWER.
// Check them all with  node _ref/guide-check.mjs dynamic-line-rating-simulator
export const TOOL = {
  path: '../',
  seen: ['dlr-tour-v1-seen'],
  storage: { 'abt:ctrl:/dynamic-line-rating-simulator/': '1' },   // the Inputs card left open
  ready: (win) => win.DLRApp && win.DLRApp.result && !win.DLRApp.running,
};

const seg = (id, v) => `#${id} + .seg-group .seg-btn[data-val="${v}"]`;
const openMenu = (S) => [].slice.call(S.doc.querySelectorAll('[role=menu]')).filter(m => m.getBoundingClientRect().height > 0)[0];
const rated = (S) => S.until((w) => w.DLRApp.result && !w.DLRApp.running && !w.DLRApp.stale, 30000, 'the rating');
const preset = async (S, key) => {
  await S.click(`.quick-start-btn[data-preset="${key}"]`, { after: 0 });
  await S.wait(300);
  await rated(S);
  await S.wait(600);
};
const tab = (S, name) => S.click(`.ctrl-tab[data-tab="${name}"]`, { after: 600 });
const park = (S, x = 1180, y = 140) => S.glide(x, y, 500);

export const SCENES = [
  {
    // The screen: the tool on a first look, with Bunbury rated.
    name: 'layout', still: true,
    async run() {
      return { boxes: {
        inputs: '.layout > .controls',
        map: '#mapCard',
        results: ['#verdict', '#metrics', '#durCard'],
      } };
    },
  },
  {
    // A Quick Start: the Hunter Valley line, its load and its conductor temperature.
    name: 'quickstart',
    async run(S) {
      S.begin();
      await S.focus('.quick-start-row', { pad: 90, after: 300 });
      S.mark('Pick a line');
      await S.moveTo('.quick-start-btn[data-preset="hunter"]', { ms: 700 });
      await S.wait(1400);
      await S.click('.quick-start-btn[data-preset="hunter"]', { after: 200 });
      await rated(S);
      await S.focus('#mapCard', { pad: 10, after: 1600 });
      S.mark('Read the answer');
      await S.focus(null, { ms: 700 });
      await S.scrollTo('#verdict', 12, 900);
      await S.focus(['#verdict', '#metrics'], { pad: 20 });
      await park(S);
      await S.wait(2600);
    },
  },
  {
    // The line and its weather: the two ends, then the source and the dates. Nothing is rated
    // again, so nothing downloads.
    name: 'line',
    async run(S) {
      await S.scrollTop(0);
      S.begin();
      S.mark('Set the two ends');
      await S.focus(['#endsGroup', '#mapCard'], { pad: 20, after: 300 });
      await S.moveTo('#start', { ms: 700 });
      await S.wait(900);
      await S.moveTo('.end-pick[data-end="finish"]', { ms: 600 });
      await S.wait(1200);
      S.mark('Choose the weather');
      await S.reveal('#sourceGroup', 0.3, 600);
      await S.focus('#sourceGroup', { pad: 40 });
      await S.moveTo('#dateFrom', { ms: 600 });
      await S.wait(900);
      await S.click(seg('source', 'csv'), { after: 1000 });
      await S.reveal('#csvTemplate', 0.4, 600);
      await S.moveTo('#csvTemplate', { ms: 600 });
      await S.wait(1200);
      await S.click(seg('source', 'nasa'), { after: 1000 });
      S.mark('The time zone');
      await S.reveal('#tz', 0.5, 500);
      await S.moveTo('#tz', { ms: 600 });
      await S.wait(1600);
      await S.focus();
      await S.wait(500);
    },
  },
  {
    // The Conductor tab: Bunbury's LA-280 with 600 A on it, its temperature through the year.
    name: 'conductor',
    async run(S) {
      await preset(S, 'bunbury');
      await S.scrollTop(0);
      S.begin();
      S.mark('Open the Conductor tab');
      await tab(S, 'line');
      await S.focus('#condGroup', { pad: 30, after: 1600 });
      S.mark('Put a load on it');
      await S.reveal('#loadGroup', 0.3, 600);
      await S.focus('#loadGroup', { pad: 40 });
      await S.click(seg('loadMode', 'constant'), { after: 700 });
      await S.reveal('#load', 0.5, 400);
      await S.fill('#load', '600', { after: 900 });
      S.mark('Rate the line');
      await S.focus(null, { ms: 600 });
      await S.click('#runBtn', { after: 300 });
      await rated(S);
      await S.scrollTo('#metrics', 12, 900);
      await S.focus('#metrics', { pad: 20 });
      await park(S);
      await S.wait(2200);
      await S.focus(null, { ms: 500 });
      await S.scrollTo('#tempCard', 12, 900);
      await S.focus('#tempCard', { pad: 10 });
      await S.wait(2400);
    },
  },
  {
    // The Assumptions tab: one standard, a sheltered line, the static rating's weather.
    name: 'assume',
    async run(S) {
      await preset(S, 'bunbury');
      await S.scrollTop(0);
      S.begin();
      S.mark('Open the Assumptions tab');
      await tab(S, 'assume');
      await S.focus('#methodGroup', { pad: 30, after: 400 });
      await S.click(seg('method', 'cigre'), { after: 1200 });
      await S.click(seg('method', 'both'), { after: 800 });
      S.mark('Shelter the wind');
      await S.reveal('#windGroup', 0.3, 600);
      await S.focus('#windGroup', { pad: 30 });
      await S.slide('#windFactor', 0.7, { after: 900 });
      S.mark('The static rating');
      await S.reveal('#staticGroup', 0.4, 600);
      await S.focus('#staticGroup', { pad: 30, after: 1600 });
      S.mark('Rate it again');
      await S.focus(null, { ms: 600 });
      await S.click('#runBtn', { after: 300 });
      await rated(S);
      await S.scrollTo('#verdict', 12, 900);
      await S.focus(['#verdict', '#metrics'], { pad: 20 });
      await park(S);
      await S.wait(2600);
    },
  },
  {
    // The charts: the duration curve, a typical summer day, the heat balance, and Share.
    name: 'charts',
    async run(S) {
      await S.scrollTo('#durCard', 12, 0);
      S.begin();
      S.mark('The duration curve');
      await S.focus('#durCard', { pad: 10, after: 300 });
      const c = await S.box('#durCanvas');
      await S.glide(c.x + c.width * 0.95, c.y + c.height * 0.55, 900);
      await S.wait(1800);
      S.mark('Through the period');
      await S.focus(null, { ms: 500 });
      await S.scrollTo('#timeSection', 12, 900);
      await S.focus('#timeSection .time-head', { pad: 60 });
      await S.choose('#viewSelect', 'summer', { after: 1200 });
      await S.focus('#ratingCard', { pad: 10, after: 2000 });
      S.mark('Why it moved');
      await S.focus(null, { ms: 500 });
      await S.scrollTo('#wxCard', 12, 900);
      await S.focus('#wxCard', { pad: 10 });
      await S.choose('#wxMetric', 'Heat balance', { after: 2400 });
      S.mark('Take it with you');
      await S.focus('#wxCard .share-toggle', { pad: 80 });
      await S.click('#wxCard .share-toggle', { after: 300 });
      await S.focus(['#wxCard .share-toggle', openMenu], { pad: 40 });
      for (const t of ['Download as PNG', 'Embed as HTML']) {
        await S.moveTo({ text: t, in: '[role=menu]' }, { ms: 500 });
        await S.wait(800);
      }
      await S.key('Escape');
      await S.focus(null, { ms: 500 });
      await S.scrollTo('#tableCard', 12, 900);
      if (S.doc.querySelector('#tableCard.is-folded')) await S.click('#tableCard .fold-btn', { after: 700 });
      await S.focus('#tableCard', { pad: 10 });
      await S.moveTo('#hourCsv', { ms: 600 });
      await S.wait(2000);
    },
  },
];
