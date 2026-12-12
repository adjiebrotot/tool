// The Transmission Line Optimal Router guide's live demos: guide-live.js opens the tool in a frame
// of this page and plays each scene in it. Before S.begin() a scene sets itself up, unseen;
// S.mark('...') names the moments the guide's steps refer to, in order (the guide's list under the
// demo has one item per mark); S.focus(part) zooms in on what a step is about, S.focus() shows the
// whole tool. Every scene stays inside a Quick Start's baked map data, so none fetches OpenStreetMap.
// Check them all with  node _ref/guide-check.mjs transmission-line-router
export const TOOL = {
  path: '../',
  seen: ['tlr-tour-v1-seen'],
  storage: { 'abt:ctrl:/transmission-line-router/': '1' },   // the Inputs card left open
  ready: (win) => win.TLRApp && win.TLRApp.out && !win.TLRApp.running,
};

const openMenu = (S) => [].slice.call(S.doc.querySelectorAll('[role=menu]')).filter(m => m.getBoundingClientRect().height > 0)[0];
const solved = (S, what) => S.until((w) => w.TLRApp.out && !w.TLRApp.running && !w.TLRApp.stale, 30000, what || 'the route');
const preset = async (S, key) => {
  await S.click(`.quick-start-btn[data-preset="${key}"]`, { after: 0 });
  await S.wait(300);
  await solved(S);
  await S.wait(700);
};
// The point on the screen where a place on the map is drawn.
const at = (S, lat, lon) => {
  const m = S.win.TLRApp.map(), p = m.latLngToContainerPoint([lat, lon]), r = m.getContainer().getBoundingClientRect();
  return { x: r.left + p.x, y: r.top + p.y };
};
const park = (S, x = 1180, y = 140) => S.glide(x, y, 500);

export const SCENES = [
  {
    // The screen: the tool on a first look, with the Bunbury route solved.
    name: 'layout', still: true,
    async run() {
      return { boxes: {
        inputs: '.layout > .controls',
        map: '#mapCard',
        results: ['#verdict', '.metrics', '#tableCard'],
      } };
    },
  },
  {
    // A Quick Start: the progress panel while it runs, then the answer.
    name: 'quickstart',
    async run(S) {
      S.begin();
      await S.focus('.quick-start-row', { pad: 90, after: 300 });
      S.mark('Pick an example');
      await S.moveTo('.quick-start-btn[data-preset="hunter"]', { ms: 700 });
      await S.wait(1200);
      await S.click('.quick-start-btn[data-preset="hunter"]', { after: 100 });
      S.mark('Watch it work');
      await S.focus('#mapCard', { pad: 10, after: 200 });
      await solved(S);
      await S.wait(1600);
      S.mark('Read the answer');
      await S.focus(null, { ms: 800 });
      await S.scrollTo('#verdict', 12, 900);
      await park(S);
      await S.wait(2600);
    },
  },
  {
    // Move the ends: a typed coordinate for the start, a click on the map for the finish.
    name: 'ends',
    async run(S) {
      await S.scrollTo('#mapCard', 12, 0);
      S.begin();
      S.mark('Type a place or a coordinate');
      await S.focus('#endsGroup', { pad: 40 });
      await S.fill('#start', '-33.35500, 115.71000', { end: 'Enter', after: 1200 });
      S.mark('Or pick it on the map');
      await S.click('.end-pick[data-end="finish"]', { after: 500 });
      await S.focus('#mapWrap', { pad: 10, after: 300 });
      await S.click('#map', { at: at(S, -33.1650, 115.7750), after: 1400 });
      S.mark('Find the route');
      await S.focus(null, { ms: 700 });
      await S.click('#runBtn', { after: 300 });
      await solved(S);
      await S.wait(1200);
      await S.focus('#mapCard', { pad: 10 });
      await S.wait(2400);
    },
  },
  {
    // Land and costs: avoid forest and the route leaves part of the old power line.
    name: 'costs',
    async run(S) {
      S.begin();
      S.mark('Open the Land tab');
      await S.click('.ctrl-tab[data-tab="land"]', { after: 700 });
      await S.focus('#groundGroup', { pad: 30, after: 1400 });
      S.mark('Change a land type');
      await S.focus('#landGroup', { pad: 20, after: 500 });
      await S.click('#avd_forest', { after: 1200 });
      S.mark('Run it again');
      await S.focus(null, { ms: 700 });
      await S.click('#runBtn', { after: 300 });
      await solved(S);
      await S.wait(800);
      await S.focus('#mapCard', { pad: 10 });
      await S.wait(2600);
    },
  },
  {
    // The map's layers and what sits under it.
    name: 'read',
    async run(S) {
      await S.scrollTo('#mapCard', 12, 0);
      S.begin();
      S.mark('Searched');
      await S.focus('#mapCard', { pad: 10, after: 300 });
      await S.click('#showFront', { after: 600 });
      await S.click('#showLand', { after: 2200 });
      await S.click('#showLand', { after: 300 });
      await S.click('#showFront', { after: 800 });
      S.mark('Cost breakdown');
      await S.focus(null, { ms: 600 });
      await S.scrollTo('#tableCard', 12, 1000);
      await S.focus('#tableCard', { pad: 20 });
      await park(S);
      await S.wait(2400);
      S.mark('Take it with you');
      await S.scrollTo('#mapCard', 12, 900);
      await S.focus('#mapCard .share-toggle', { pad: 80 });
      await S.click('#mapCard .share-toggle', { after: 300 });
      await S.focus(['#mapCard .share-toggle', openMenu], { pad: 40 });
      for (const t of ['Download as PNG', 'Download as GeoJSON', 'Download as KML', 'Embed as HTML']) {
        await S.moveTo({ text: t, in: '[role=menu]' }, { ms: 500 });
        await S.wait(800);
      }
      await S.key('Escape');
      await S.focus();
      await S.wait(600);
    },
  },
];
