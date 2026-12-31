// The Wind Farm Site Optimiser guide's live demos: guide-live.js opens the builder in a frame of
// this page and plays each scene in it. Before S.begin() a scene sets itself up, unseen;
// S.mark('...') names the moments the guide's steps refer to, in order (the list under a demo has
// one item per mark); S.focus(part) zooms in on what a step is about, S.focus() shows all of it.
// Check them all with  node _ref/guide-check.mjs wind-farm-optimiser
export const TOOL = { path: '../builder/', seen: ['wind-farm-tour-v1-seen'], ready: (win) => win.WindFarm && win.WindFarm.started };

const W = (S) => S.win.WindFarm;
/* The example farm, opened as a reader would from Quick start. Its figures come last, and the drawing is
   fitted round them once more, so a scene waits for them before it takes hold of anything. */
const load = async (S, id = 'collgar', o = {}) => {
  await W(S).openQuick(id, true); await S.until((w) => w.WindFarm.E.R && w.WindFarm.E.R.earth && !w.WindFarm.data.loading.length && w.document.querySelector('#wfLeft .fk-tile-figs'), 20000, 'the farm');
  if (o.view) W(S).show(o.view);
  if (o.tab) S.doc.querySelector(`#wfSide [data-tab="${o.tab}"]`).click();
  await S.wait(500);
};
/* Where a place of the site, metres east and north, is on the screen. */
const at = (S, p) => { const q = W(S).map.to(p), r = S.doc.getElementById('wfStage').getBoundingClientRect(); return { x: r.left + q[0], y: r.top + q[1] }; };
const turbine = (S, name) => { const a = W(S).turbNames().find((q) => q[1] === name); return W(S).item(a[0]); };
// The turbine furthest inside the land, whatever the search called it: there is room to move it
const inner = (S) => { const w = W(S), far = (t) => Math.min(...w.d.rings.map((r) => S.win.FarmLand.lineDist(t.x, t.y, r, true))); return w.d.items.filter((q) => q.k === 'wt').sort((a, b) => far(b) - far(a))[0]; };
const f = (k) => `#wfSide [data-f="${k}"]`;
const tab = (k) => `#wfSide [data-tab="${k}"]`;
const view = (k) => `#wfViews [data-view="${k}"]`;
const group = (title) => (S) => [...S.doc.querySelectorAll('#wfSide .field-group')].find((g) => g.offsetParent && g.querySelector('.group-title').textContent === title);
const part = (k) => `#wfPal [data-part="${k}"]`;
const settled = (S) => S.until((w) => w.WindFarm.E.R && !w.WindFarm.E.busy, 15000, 'the new figures');

export const SCENES = [
  {
    name: 'layout', still: true,
    async run(S) { await load(S); return { boxes: { toolbar: '.fk-toolbar', bar: '#wfViewbar', palette: '#wfPal', side: '#wfSide', figures: '#wfLeft .fk-tile' } }; },
  },
  {
    // The three ready sites, then the views of the one opened.
    name: 'start',
    async run(S) {
      S.begin(); S.mark('Pick a site');
      await S.click('#wfQuick', { after: 700 });
      await S.moveTo('[data-qs="warradarge"]', { ms: 700 }); await S.wait(600);
      await S.click('[data-qs="collgar"]', { after: 200 });
      await S.until((w) => w.WindFarm.E.R && w.WindFarm.E.R.earth, 20000, 'the farm'); await S.wait(1400);
      S.mark('Look at it five ways');
      await S.click(view('map'), { after: 1100 }); await S.click(view('earth'), { after: 1100 }); await S.click(view('section'), { after: 1400 }); await S.click(view('plan'), { after: 700 });
      S.mark('Pick a turbine');
      await S.click(null, { at: at(S, [inner(S).x, inner(S).y]), after: 900 });
      await S.focus('#wfSide', { pad: 8 }); await S.wait(2600); await S.focus(); await S.wait(500);
    },
  },
  {
    // Collgar's own land, drawn again: its map, heights and wind are there already.
    name: 'land',
    async run(S) {
      await load(S, 'collgar', { view: 'map' }); const w = W(S), ring = w.d.rings[0], hub = [w.d.hub.x, w.d.hub.y];
      const n = ring.length, few = [0, .13, .27, .42, .56, .7, .85].map((k) => ring[Math.round(k * n) % n]);
      w.d.rings = []; w.d.hub = null; w.d.items = w.d.items.filter((q) => q.k === 'home'); w.d.land.home = null; w.found = w.base = null; w.sel = null; w.changed(); await S.wait(500);
      S.begin(); S.mark('Draw the boundary');
      await S.click('#wfSide [data-act="tool"][data-arg="boundary"]', { after: 400 });
      for (const p of few) await S.click(null, { at: at(S, p), ms: 380, after: 60 });
      await S.key('Enter'); await S.wait(1500);
      S.mark('Place the grid connection');
      await S.click('#wfPal [data-tab="draw"]', { after: 400 });
      await S.click('#wfDrawList [data-part="grid"]', { after: 300 }); await S.click(null, { at: at(S, hub), after: 900 });
      await S.key('Escape'); await S.key('Escape'); await S.wait(400);
      S.mark('Set the distance to homes');
      await S.focus(group('Keep turbines away from'), { pad: 60 });
      await S.fill(f('land.home'), '1000', { after: 500 }); await S.focus(null, { after: 1500 });
      S.mark('Read what is left');
      await S.focus(group('Land'), { pad: 40 }); await S.wait(2600); await S.focus(); await S.wait(700);
    },
  },
  {
    name: 'wind',
    async run(S) {
      await load(S); const w = W(S); w.d.wind.v = null; w.changed(); await settled(S); await S.reveal(f('wind.v'), .4, 0);
      S.begin(); S.mark('Before a speed is typed');
      await S.focus('#wfLeft', { pad: 60 }); await S.wait(1800); await S.focus();
      S.mark('Type the average speed');
      await S.reveal(f('wind.v'), .4, 500); await S.focus(group('Wind'), { pad: 50 });
      await S.fill(f('wind.v'), '7.6', { after: 500 }); await S.fill(f('wind.h'), '80', { after: 700 });
      await S.focus('#wfLeft', { pad: 60 }); await settled(S); await S.wait(2200); await S.focus();
      S.mark('Look at the directions');
      await S.moveTo('#wfRose', { ms: 700 }); await S.focus('#wfRose', { pad: 60 }); await S.wait(2200); await S.focus(); await S.wait(500);
    },
  },
  {
    // The curve Optimise left behind, a lower hub, then a tip limit that no longer allows the best one.
    name: 'hub',
    async run(S) {
      await load(S); await S.reveal(f('hubs.at'), .35, 0);
      S.begin(); S.mark('Read the curve');
      await S.focus(group('Hub height'), { pad: 30 }); await S.wait(2800);
      S.mark('Try another height');
      await S.fill(f('hubs.at'), '110', { after: 500 }); await settled(S); await S.focus('#wfLeft', { pad: 70 }); await S.wait(2200);
      await S.focus(); await S.reveal(f('hubs.at'), .35, 300); await S.fill(f('hubs.at'), String(W(S).found.kept[0].H), { after: 900 });
      S.mark('Lower the tip limit');
      await S.focus(group('Hub height'), { pad: 30 }); await S.fill(f('tip'), '200', { after: 1200 });
      await S.focus(); await S.click(tab('checks'), { after: 700 }); await S.focus('#wfSide', { pad: 8 }); await S.wait(2400); await S.focus(); await S.wait(400);
    },
  },
  {
    // The search itself, on the reader's own processor.
    name: 'optimise',
    async run(S) {
      await load(S); S.begin(); S.mark('Press Optimise');
      await S.click('#wfGo', { after: 300 }); await S.until((w) => w.document.querySelector('.wf-run') || w.document.getElementById('resultDlg'), 8000, 'the search');
      S.mark('Watch the starts');
      await S.focus('.wf-run', { pad: 20 }).catch(() => {}); await S.until((w) => w.document.getElementById('resultDlg'), 90000, 'the results'); await S.focus(null, { ms: 400 }); await S.wait(900);
      S.mark('Read the answer');
      await S.focus('#resultDlg .wf-kpis', { pad: 40 }); await S.wait(3200); await S.focus();
      S.mark('Look at the runners-up');
      await S.click('#resultDlg [data-lay="1"]', { after: 1300 }); await S.click('#resultDlg [data-lay="0"]', { after: 600 }); await S.click('#resultDlg [data-w="keep"]', { after: 1300 });
    },
  },
  {
    name: 'hand',
    async run(S) {
      await load(S); const id = inner(S).id, q = () => W(S).item(id);
      S.begin(); S.mark('Move a turbine');
      const a = at(S, [q().x, q().y]); await S.drag(a, { x: a.x + 64, y: a.y - 14 }, { ms2: 1300, after: 900 }); await settled(S);
      S.mark('See what it cost');
      await S.reveal(group('Since the last search'), .5, 500); await S.focus(group('Since the last search'), { pad: 90 }); await S.wait(2600); await S.focus();
      S.mark('Undo it, or lock it');
      await S.click('#wfUndo', { after: 1200 });
      const b = at(S, [q().x, q().y]); await S.click(null, { at: b, after: 600 }); await S.reveal('#wfSide [data-act="lock"]', .4, 300); await S.click('#wfSide [data-act="lock"]', { after: 1300 });
      S.mark('Add one of your own');
      const p = at(S, [q().x, q().y]); await S.drag(part('wind-turbine'), { x: p.x + 70, y: p.y + 6 }, { ms2: 1300, after: 1800 });
    },
  },
  {
    // One pad: its cut and fill, its cut through the ground, then the ground levelled by hand.
    name: 'earth',
    async run(S) {
      await load(S, 'collgar', { view: 'earth' }); const w = W(S), t = turbine(S, 'T01'); w.zoomTo(t); w.map.V.s = 1.9; w.map.draw(); w.zoomTo(t); await S.wait(900);
      S.begin(); S.mark('Pick a pad');
      const c = w.E.padOf(t.id); await S.click(null, { at: at(S, [c.cx, c.cy]), after: 1000 });
      await S.focus('#wfSide', { pad: 8 }); await S.wait(2200); await S.focus();
      S.mark('Turn it');
      await S.click('#wfSide [data-act="turn"]', { after: 900 }); await S.click('#wfSide [data-act="turn"]', { after: 1300 });
      S.mark('Cut through it');
      await S.click(view('section'), { after: 2400 });
      S.mark('Level ground by hand');
      await S.click(view('earth'), { after: 700 }); await S.click('#wfPal [data-tab="draw"]', { after: 400 });
      const o = at(S, [c.cx, c.cy]), P = [[-190, -60], [-90, -60], [-90, 40], [-190, 40]].map((d) => ({ x: o.x + d[0], y: o.y + d[1] }));
      await S.click(part('level'), { after: 400 }); for (const p of P) await S.click(null, { at: p, ms: 350, after: 60 }); await S.key('Enter'); await S.wait(2400);
    },
  },
  {
    name: 'money',
    async run(S) {
      await load(S, 'collgar', { tab: 'money' });
      S.begin(); S.mark('Read the bar');
      await S.focus(group('Net present cost'), { pad: 60 }); await S.wait(2600);
      S.mark('Set the prices');
      await S.focus(); await S.click('#wfSide [data-act="line"][data-arg="energy"]', { after: 600 }); await S.focus(group('Revenue'), { pad: 30 });
      await S.fill(f('money.price'), '40', { after: 500 }); await S.fill(f('money.eve'), '150', { after: 900 }); await settled(S);
      S.mark('Add a battery');
      await S.focus(); await S.click(tab('design'), { after: 400 }); await S.reveal(f('battery.mode') + '[data-v="set"]', .5, 400);
      await S.click(f('battery.mode') + '[data-v="set"]', { after: 700 }); await S.focus(group('Technology'), { pad: 30 }); await S.fill(f('battery.mw'), '50', { after: 400 }); await S.fill(f('battery.h'), '4', { after: 700 }); await settled(S);
      await S.focus(); await S.click(tab('money'), { after: 700 }); await S.focus(group('Net present cost'), { pad: 60 }); await S.wait(2400); await S.focus(); await S.wait(400);
    },
  },
];
