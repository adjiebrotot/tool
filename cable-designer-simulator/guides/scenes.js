// The Cable Designer & Simulator guide's live demos: guide-live.js opens the builder in a frame of
// this page and plays each scene in it. Before S.begin() a scene sets itself up, unseen;
// S.mark('...') names the moments the guide's steps refer to, in order (the list under a demo has
// one item per mark); S.focus(part) zooms in on what a step is about, S.focus() shows all of it.
// Check them all with  node _ref/guide-check.mjs cable-designer-simulator
export const TOOL = { path: '../builder/', seen: [], ready: (win) => win.CDS && win.CDS.ready };

/* A layout, as the reader would load it; { sim } solves it, { view } goes to a view. */
const load = async (S, id, o = {}) => {
  const c = S.win.CDS, close = S.doc.getElementById('cdsStart');
  if (!close.hidden) S.doc.getElementById('cdsStartClose').click();
  c.quick(id); await S.wait(300);
  if (o.sim) { c.simulate(); await done(S); }
  if (o.view) c.setView(o.view);
  if (o.tab) c.setTab(o.tab);
  await S.wait(300);
};
const done = (S) => S.until((w) => w.CDS.fresh() && !w.CDS.run, 40000, 'the solution');
/* Where a cable of the design, or a point of the section (metres), is on the screen. */
const at = (S, x, d) => { const s = S.win.CDS.stage, r = S.doc.getElementById('cdsStage').getBoundingClientRect(); return { x: r.left + r.width / 2 + (x - s.V.x) * s.V.s, y: r.top + r.height / 2 + (d - s.V.d) * s.V.s }; };
const cable = (S, i) => { const k = S.win.CDS.P[i]; return at(S, k.x, k.d); };
const round = (S, r = 110) => { const p = S.win.CDS.P.map((k) => at(S, k.x, k.d)), x = p.map((q) => q.x), y = p.map((q) => q.y); return { x: Math.min(...x) - r, y: Math.min(...y) - r, width: Math.max(...x) - Math.min(...x) + 2 * r, height: Math.max(...y) - Math.min(...y) + 2 * r }; };
const field = (k, box = '#cdsSide') => `${box} [data-k="${k}"]`;
const tab = (k) => `#cdsSide .ctrl-tab[data-tab="${k}"]`;
/* Simulate, where the reader finds it: in its tab, or on the card over a field that has to be solved. */
const run = async (S) => { await S.click(tab('sim'), { after: 500 }); await S.click('#cdsSim', { after: 100 }); };
const card = (S) => S.click('#cdsAsk .btn-primary', { after: 100 });
const view = (k) => `#cdsViews [data-view="${k}"]`;
const park = (S) => S.glide(660, 330, 500);

export const SCENES = [
  {
    name: 'layout', still: true,
    async run(S) {
      await load(S, 'flat132'); S.win.CDS.select({ kind: 'circuit', id: 'c1' }); await S.wait(400);
      return { boxes: { toolbar: '#cdsToolbar', palette: '#cdsPalette', drawing: '#cdsStage', side: '#cdsSide' } };
    },
  },
  {
    // A first visit opens on the ready layouts.
    name: 'start',
    async run(S) {
      await S.until((w) => !w.document.getElementById('cdsStart').hidden, 8000, 'the ready layouts');
      S.begin(); S.mark('Pick a layout');
      await S.moveTo('[data-qs="trefoil132"]', { ms: 700 }); await S.wait(900);
      await S.click('[data-qs="flat132"]', { after: 1200 });
      S.mark('Press Simulate');
      await S.click(tab('sim'), { after: 500 }); await S.focus('#cdsSide', { pad: 8 }); await S.wait(500);
      await S.click('#cdsSim', { after: 100 }); await S.focus(null, { ms: 500 }); await done(S); await S.wait(1200);
      S.mark('Read the ampacity');
      await S.focus('#tab-res', { pad: 16 });
      await S.moveTo('.cds-kpi', { ms: 800 }); await S.wait(2600);
      await S.focus(); await S.wait(900);
    },
  },
  {
    // The cable editor: a size, a thickness, another template.
    name: 'cable',
    async run(S) {
      await load(S, 'flat132'); S.win.CDS.select({ kind: 'circuit', id: 'c1' }); await S.wait(300);
      const D = '#cdsCableDlg';
      S.begin(); S.mark('Open the editor');
      await S.focus('#tab-props .cds-insp-head', { pad: 110 });
      await S.click('#tab-props .cds-insp-head button', { after: 700 });
      await S.focus();
      S.mark('Change the conductor');
      await S.focus(D, { pad: 6 });
      await S.fill(field('con.area', D), '1200', { after: 1600 });
      S.mark('Change the insulation');
      await S.click(`${D} [data-tab="ins"]`, { after: 700 });
      await S.fill(field('ins.t', D), '22', { after: 1600 });
      S.mark('Start from another template');
      await S.reveal(`${D} [data-tpl="sub220-3x1000cu"]`, .5, 700);
      await S.click(`${D} [data-tpl="sub220-3x1000cu"]`, { after: 2600 });
    },
  },
  {
    // A second circuit, moved, turned into a trefoil; then one cable on its own.
    name: 'lay',
    async run(S) {
      await load(S, 'flat132'); const c = S.win.CDS; c.stage.zoom(.55); await S.wait(400);
      S.begin(); S.mark('Lay a second circuit');
      await S.drag('#cdsPalList [data-pal-key="hv132-630cu"], #cdsPalList .cds-pal-item', at(S, 0.85, 1), { after: 1200 });
      const own = () => c.P.filter((k) => c.d.circuits[k.ci].id === c.d.circuits[1].id), mid = () => { const q = own()[1]; return at(S, q.x, q.d); };
      S.mark('Move it');
      const a = mid(); await S.drag(a, { x: a.x + 45, y: a.y + 40 }, { ms2: 1300, after: 1200 });
      S.mark('Change the formation');
      await S.focus('#tab-props', { pad: 10 });
      await S.choose(field('form') + ' select, #cdsSide select[data-k="form"]', 'Trefoil, touching', { after: 700 });
      await S.focus(null, { after: 1500 });
      S.mark('Move one cable');
      const p = cable(S, 0); await S.dblclick(null, { at: p, after: 1000 });
      const q = cable(S, 0); await S.drag(q, { x: q.x - 60, y: q.y }, { ms2: 1000, after: 1800 });
    },
  },
  {
    // An Optimised cable: its load, where it comes from, a limit, and the proof.
    name: 'optimised',
    async run(S) {
      const c = S.win.CDS, close = S.doc.getElementById('cdsStart'), D = '#cdsCableDlg'; if (!close.hidden) S.doc.getElementById('cdsStartClose').click();
      c.load({ mesh: c.d.mesh }, 'Blank'); await S.wait(300);
      const picked = (t) => S.until((w) => (w.CDS.pickOf(w.CDS.d.cables[0].id) || {}).state === t && !w.CDS.run, 40000, 'the pick');
      S.begin(); S.mark('Lay it and give it a load');
      await S.drag('#cdsPalList [data-pal-key="optimised"]', at(S, 0, 1), { after: 900 });
      await S.focus('#tab-props', { pad: 10 });
      await S.reveal(field('load.I'), .5, 500); await S.fill(field('load.I'), '900', { after: 500 }); await S.focus(); await picked('est');
      await S.moveTo('#cdsOpt', { ms: 700 }); await S.wait(1900);
      S.mark('Say where it comes from');
      await S.reveal('#tab-props [data-opt-act="open"]', .4, 500); await S.click('#tab-props [data-opt-act="open"]', { after: 1000 });
      await S.focus(D, { pad: 6 }); await S.moveTo(`${D} [data-opt-layer="ms"]`, { ms: 800 }); await S.wait(2200);
      S.mark('Set what it must meet');
      await S.click(`${D} [data-opt-tab="must"]`, { after: 900 });
      await S.click(() => S.doc.querySelector(`${D} [data-opt-limit="conductor"]`).closest('.toggle-switch'), { after: 900 });
      await S.click(() => S.doc.querySelector(`${D} [data-opt-limit="screen"]`).closest('.toggle-switch'), { after: 2200 });
      await S.click(`${D} .cds-dlg-close`, { after: 300 }); await S.focus(); await picked('est'); await S.wait(500);
      S.mark('Prove it');
      await run(S); await picked('proved'); await S.wait(500);
      await S.focus('#cdsSide', { pad: 8 }); await S.moveTo('#tab-res .cds-opt-card', { ms: 700 }); await S.wait(3200); await S.focus();
    },
  },
  {
    // Backfill round the circuit, a steam pipe under it, a probe between them.
    name: 'parts',
    async run(S) {
      await load(S, 'flat132'); const c = S.win.CDS; c.stage.zoom(.55); await S.wait(300);
      await S.click('[data-pal="parts"]', { after: 200 });
      S.begin(); S.mark('Add backfill');
      await S.drag('[data-pal-key="fill"]', at(S, 0, 1), { after: 1500 });
      S.mark('Add a heat source');
      await S.drag('[data-pal-key="pipe"]', at(S, 0, 1.75), { after: 900 });
      await S.focus('#tab-props', { pad: 10 }); await S.moveTo(field('T'), { ms: 700 }); await S.wait(1200); await S.focus();
      S.mark('Read a point');
      await S.reveal('[data-pal-key="probe"]', .6, 600);
      await S.drag('[data-pal-key="probe"]', at(S, 0, 1.38), { after: 700 });
      await run(S); await done(S);
      const id = c.d.parts.find((q) => q.type === 'probe').id; c.select({ kind: 'part', id }); await S.click(tab('props'), { after: 400 });
      await S.focus('#tab-props', { pad: 10 }); await S.wait(2600); await S.focus(); await S.wait(600);
    },
  },
  {
    name: 'scene',
    async run(S) {
      await load(S, 'flat132', { sim: true, view: 'T', tab: 'props' });
      S.begin(); S.mark('Soil temperature and resistivity');
      await S.click(tab('scene'), { after: 600 });
      await S.focus('#cdsSide', { pad: 8 });
      await S.fill(field('tSoil'), '25', { after: 500 });
      await S.fill(field('rho'), '1.2', { after: 900 });
      S.mark('Let the soil dry out');
      const dry = () => S.doc.querySelector('#tab-scene [data-k="dry"]').closest('.toggle-switch');
      await S.reveal(dry, .45, 600); await S.click(dry, { after: 900 });
      await S.moveTo(field('rhoDry'), { ms: 600 }); await S.wait(1200);
      S.mark('Simulate again');
      await S.focus(); await card(S); await done(S); await S.wait(400);
      await S.click(view('T'), { after: 500 }); await S.focus([round(S, 150)], { pad: 60 }); await S.wait(3000); await S.focus();
    },
  },
  {
    // An export cable brought up out of the seabed, and five formulas beside the answer.
    name: 'subsea',
    async run(S) {
      await load(S, 'export220'); const c = S.win.CDS, fit = async () => { c.stage.fit(); await S.wait(900); }; await S.wait(300);
      S.begin(); S.mark('Choose how it is laid');
      await S.click(null, { at: cable(S, 0), after: 700 });
      await S.focus('#tab-props', { pad: 10 });
      await S.click(`${field('laid')} [data-val="part"]`, { after: 700 }); await S.focus(); await fit();
      S.mark('Say how far it is sunk in');
      await S.focus('#tab-props', { pad: 10 }); await S.fill(field('sunk'), '30', { after: 900 }); await S.focus(); await fit();
      S.mark('Simulate and compare');
      await run(S); await done(S); await S.click(view('T'), { after: 1500 });
      const sec = () => [].find.call(S.doc.querySelectorAll('#tab-res .cds-sec h3'), (q) => q.textContent === 'Beside the subsea formulas').parentElement;
      await S.reveal(sec, .1, 800); await S.focus('#cdsSide', { pad: 8 }); await S.moveTo(sec, { ms: 700 }); await S.wait(3000); await S.focus();
    },
  },
  {
    name: 'read',
    async run(S) {
      await load(S, 'trefoil132', { sim: true, view: 'lay' }); const c = S.win.CDS; c.opt.ef = 'E';
      S.begin(); S.mark('Thermal');
      await S.click(view('T'), { after: 1400 });
      await S.click('#cdsViewbar label:has([data-opt="flow"])', { after: 1800 });
      S.mark('Magnetic');
      await S.click(view('B'), { after: 1200 });
      await S.slide('#cdsViewbar [data-opt="phase"]', 180, { ms: 2200, after: 900 });
      S.mark('Electric');
      await S.click(view('E'), { after: 500 }); c.stage.zoomTo(c.P[0]); await park(S); await S.wait(2400);
      S.mark('Losses');
      await S.click('#cdsViewbar [data-val="J"]', { after: 2800 });
      c.stage.fit(); await S.wait(700);
    },
  },
  {
    name: 'results',
    async run(S) {
      await load(S, 'trefoil132', { sim: true, view: 'T', tab: 'res' });
      const sec = (t) => { const e = [].find.call(S.doc.querySelectorAll('#tab-res .cds-sec h3'), (q) => q.textContent === t); return e && e.parentElement; };
      const show = async (t) => { await S.reveal(() => sec(t), .06, 900); await S.moveTo(() => sec(t).querySelector('h3'), { ms: 500 }); };
      S.begin(); S.mark('What limits it');
      await S.focus('#cdsSide', { pad: 8 }); await show('What limits it'); await S.wait(1900);
      S.mark('Losses by cable'); await show('By cable'); await S.wait(2400);
      S.mark('Beside IEC 60287'); await show('Beside IEC 60287'); await S.wait(3000);
      S.mark('What this assumes'); await show('What this assumes'); await S.wait(2600); await S.focus();
    },
  },
  {
    name: 'studies',
    async run(S) {
      await load(S, 'flat132');
      S.begin(); S.mark('Pick the study');
      await S.click(tab('sim'), { after: 600 }); await S.focus('#cdsSide', { pad: 8 });
      await S.choose('#tab-sim select[data-k="kind"], #tab-sim [data-k="kind"] select', 'Emergency overload', { after: 900 });
      await S.fill(field('over'), '1.4', { after: 700 });
      S.mark('Simulate');
      await S.click('#cdsSim', { after: 100 }); await S.focus(); await done(S); await S.wait(700);
      S.mark('Read how long');
      const sec = () => [].find.call(S.doc.querySelectorAll('#tab-res .cds-sec h3'), (q) => q.textContent === 'Emergency overload').parentElement;
      await S.reveal(sec, .1, 800); await S.focus('#cdsSide', { pad: 8 }); await S.moveTo(sec, { ms: 700 }); await S.wait(3000); await S.focus();
    },
  },
  {
    name: 'crossing',
    async run(S) {
      await load(S, 'crossing');
      S.begin(); S.mark('Open the crossing'); await S.click(view('X'), { after: 1400 });
      S.mark('Simulate'); await card(S); await done(S);
      if (S.win.CDS.view !== 'X') await S.click(view('X'), { after: 300 }); await S.wait(2200);
      S.mark('Roll and zoom the view');
      const cross = S.win.CDS.cross, box = await S.box('.cds-cross-box'), sky = { x: box.x + box.width - 90, y: box.y + 20 };
      await S.drag(sky, { x: sky.x, y: sky.y + 130 }, { ms2: 1500, after: 500 }); await S.drag(sky, { x: sky.x - 130, y: sky.y }, { ms2: 1300, after: 600 });
      for (let i = 0; i < 3; i++) await S.click('#cdsZoomOut', { after: 500 }); await S.wait(900); await S.click('#cdsFit', { after: 900 });
      S.mark('Change the angle');
      const h = await S.box('circle[data-turn]'), x = S.win.CDS.d.crossings[0], to = cross.at(x.z - 1.3 * Math.cos(.52), -1.3 * Math.sin(.52), x.d);
      await S.drag({ x: h.x + h.width / 2, y: h.y + h.height / 2 }, { x: to[0], y: to[1] }, { ms2: 1400, after: 700 });
      await card(S); await done(S); await S.wait(2400);
    },
  },
  {
    name: 'export',
    async run(S) {
      await load(S, 'bank150', { sim: true, view: 'T' });
      S.begin(); S.mark('Save the view');
      await S.focus('#cdsExport', { pad: 260 }); await S.click('#cdsExport', { after: 900 });
      await S.moveTo('[data-export="png"]', { ms: 500 }); await S.wait(1500);
      S.mark('Save the figures'); await S.moveTo('[data-export="csv"]', { ms: 500 }); await S.wait(1000); await S.moveTo('[data-export="field"]', { ms: 400 }); await S.wait(1300);
      S.mark('Get the study'); await S.moveTo('#cdsRepStudy', { ms: 500 }); await S.wait(1800);
      S.mark('Save the design'); await S.key('Escape', { after: 400 }); await S.moveTo('#cdsSave', { ms: 500 }); await S.wait(2200);
    },
  },
];
