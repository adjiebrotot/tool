// The Substation Designer guide's demos, as scripts against the real tool: guide-live.js plays
// them in a frame of the guide, and _ref/guide-capture/live.mjs records each as the clip the
// guide shows (media/<scene>-<theme>.mp4, media/manifest.json). Before S.begin() a scene sets
// itself up, unseen; S.mark('...') names the moments the guide's steps refer to, in order (the
// guide's list under the demo has one item per mark); S.focus(part) zooms in on what a step is
// about, S.focus() shows the whole tool. Record them again after a change the demos show:
//   node _ref/guide-capture/live.mjs substation-designer
export const TOOL = {
  path: '../builder/',
  seen: [],
  storage: {},
  ready: (win) => win.SDB && win.SDB.S && win.document.querySelector('.sdb-tpl'),
};

// A first visit opens the start dialog; a scene that is not about it opens the 132/33 kV zone
// substation template, the first one, and starts on its plan.
const zone = async (S) => {
  S.doc.querySelector('.sdb-tpl').click();
  await S.until((w) => w.document.getElementById('sdbStart').hidden && w.SDB.S.bays.length, 8000, 'the template');
  await S.wait(300);
};
const view = (S, v, after = 900) => S.click(`#sdbViews [data-view="${v}"]`, { after });
// A field in the Properties panel, by its label
const field = (S, label) => {
  const l = [...S.doc.querySelectorAll('#sdbInspector label.field-label')].find((x) => x.textContent.trim() === label);
  return l ? '#' + l.htmlFor : '#none';
};
// The first piece of a kind in a bay, by the bay's name
const piece = (S, bay, type) => {
  const R = Object.entries(S.win.SDB.S.els).find(([, r]) => r.el.type === type && r.bay && r.bay.name === bay);
  return R ? R[0] : null;
};
// A place on the plan, in metres, as a point of the frame
const ground = (S, x, y) => {
  const q = S.win.SDB.stage.map.toPaper(x, y), m = S.doc.querySelector('#sdbStage svg').getScreenCTM();
  return { x: q[0] * m.a + m.e, y: q[1] * m.d + m.f };
};
const park = (S, x = 640, y = 760) => S.glide(x, y, 500);

export const SCENES = [
  {
    // The screen: the template on its plan, the four parts outlined.
    name: 'layout', still: true,
    async run(S) {
      await zone(S);
      return { boxes: {
        components: '#sdbPalette',
        toolbar: '#sdbToolbar',
        drawing: '#sdbStage',
        side: '#sdbSide',
      } };
    },
  },
  {
    // A first visit: the start dialog, the Quick Builder beside its sketches, then the templates.
    name: 'start',
    async run(S) {
      S.begin();
      S.mark('The Quick Builder');
      await S.focus('#sdbStart .sdb-dlg', { pad: 16 });
      await S.click('#sdbStartMode [data-val="qb"]', { after: 900 });
      await S.moveTo('.sdb-pv-plan', { ms: 700 });
      await S.wait(1200);
      await S.moveTo('.sdb-pv-sld', { ms: 600 });
      await S.wait(1000);
      S.mark('Lines and cables');
      // A third line, from the west: a click on that side of the land adds it, and the plan
      // and the single line diagram redraw with it
      await S.reveal('.sdb-cir-fig', 0.35, 600);
      await S.click('.sdb-cir-hit[data-side="w"]', { after: 900 });
      await S.moveTo('.sdb-pv-plan', { ms: 700 });
      await S.wait(1400);
      await S.moveTo('.sdb-pv-sld', { ms: 600 });
      await S.wait(1400);
      S.mark('Or a template');
      await S.click('#sdbStartMode [data-val="tpl"]', { after: 900 });
      await S.moveTo('.sdb-tpl:nth-child(7)', { ms: 700 });
      await S.wait(1200);
      await S.click('.sdb-tpl:nth-child(1)', { after: 1200 });
      await S.focus();
      await park(S);
      await S.wait(1800);
    },
  },
  {
    // A piece added to a bay from the Components panel.
    name: 'add',
    async run(S) {
      await zone(S);
      S.win.SDB.select('b1');   // Line 1
      await S.wait(300);
      S.begin();
      S.mark('Pick a bay');
      await S.focus('#sdbSide', { pad: 20 });
      await S.moveTo('#sdbInspector .sdb-insp-title', { ms: 700 });
      await S.wait(1400);
      S.mark('Add a piece');
      await S.focus('#sdbPalette', { pad: 20 });
      await S.reveal('[data-part="lt"]', 0.5, 600);
      await S.click('[data-part="lt"]', { after: 1200 });
      await S.focus('#sdbSide', { pad: 20 });
      await S.wait(1600);
      S.mark('Where it may go');
      await S.focus('#sdbPalette', { pad: 20 });
      await S.moveTo('[data-part="lt"]', { ms: 600 });
      await S.wait(2200);
      await S.focus();
      await park(S);
      await S.wait(1200);
    },
  },
  {
    // A section through a line bay, a breaker selected and one figure changed.
    name: 'edit',
    async run(S) {
      await zone(S);
      S.begin();
      S.mark('Open a section');
      await S.focus('#sdbToolbar', { pad: 40 });
      await view(S, 'sec', 900);
      await S.choose('#sdbSection', 'Line 1', { after: 900 });
      await S.focus();
      S.mark('Select a piece');
      const cb = piece(S, 'Line 1', 'cb');
      await S.click(`#sdbStage [data-o="${cb}"]`, { after: 1000 });
      await S.focus('#sdbSide', { pad: 20 });
      await S.wait(1200);
      S.mark('Change a figure');
      const f = field(S, 'Support height');
      await S.reveal(f, 0.4, 600);
      await S.fill(f, '3.2', { delay: 160 });
      await S.key('Enter', { after: 900 });
      await S.focus();
      await park(S);
      await S.wait(2200);
    },
  },
  {
    // Two lines tied by a conductor run by hand: joined, bent and given a second conductor a phase.
    name: 'wires',
    async run(S) {
      await zone(S);
      const c = ground(S, 75.7, 103);
      S.doc.getElementById('sdbStage').dispatchEvent(new S.win.WheelEvent('wheel', { deltaY: -1000, clientX: c.x, clientY: c.y, bubbles: true, cancelable: true }));
      await S.wait(400);
      S.begin();
      S.mark('Click two connection points');
      await S.focus('#sdbPalette', { pad: 20 });
      await S.reveal('[data-part="wire:cond"]', 0.5, 600);
      await S.click('[data-part="wire:cond"]', { after: 500 });
      await S.focus();
      await S.click(null, { at: ground(S, 62.81, 105.46), after: 500 });
      await S.moveTo(null, { at: ground(S, 88.61, 105.46), ms: 1100 });
      await S.wait(900);
      await S.click(null, { at: ground(S, 88.61, 105.46), after: 900 });
      await S.key('Escape', { after: 300 });
      S.mark('Change the route');
      await S.click(null, { at: ground(S, 70, 105.46), after: 700 });
      await S.drag(ground(S, 75.71, 105.46), ground(S, 75.71, 108.5), { ms2: 1100, after: 1200 });
      S.mark('Say what it is');
      await S.focus('#sdbSide', { pad: 20 });
      const f = field(S, 'Conductors per phase');
      await S.reveal(f, 0.45, 700);
      await S.fill(f, '2', { delay: 160 });
      await S.key('Enter', { after: 900 });
      await S.focus();
      await park(S);
      await S.wait(1800);
    },
  },
  {
    // The four views of the same design.
    name: 'views',
    async run(S) {
      await zone(S);
      S.begin();
      S.mark('Single line diagram');
      await S.focus('#sdbViews', { pad: 60 });
      await view(S, 'sld', 600);
      await S.focus();
      await S.wait(1800);
      S.mark('Plan');
      await view(S, 'plan', 600);
      await S.wait(1600);
      S.mark('Section');
      await view(S, 'sec', 600);
      await S.wait(1800);
      S.mark('3D model');
      await view(S, '3d', 600);
      // The model needs three.js from jsDelivr; without it the view says so and the scene goes on.
      await S.until((w) => w.document.querySelector('#sdbThree canvas') || /did not load/.test(w.document.getElementById('sdbCanvasMsg').textContent), 30000, 'the 3D model');
      await S.wait(2600);
      await park(S);
      await S.wait(800);
    },
  },
  {
    // Checks, a finding accepted with its reason, and the schedule.
    name: 'checks',
    async run(S) {
      await zone(S);
      S.begin();
      S.mark('Checks');
      await S.focus('#sdbSide', { pad: 20 });
      await S.click('#sdbSide [data-tab="checks"]', { after: 1800 });
      S.mark('Accept a finding');
      await S.click('#sdbChecks .sdb-lv-warn .sdb-chk-acts .sdb-link', { after: 700 });
      await S.fill('.sdb-acc textarea', 'Masts are in the lightning study, issued separately', { click: false, delay: 45, end: null, after: 500 });
      await S.click('.sdb-acc-go .btn-primary', { after: 900 });
      await S.reveal('#sdbChecks .sdb-lv-acc', 0.3, 600);
      await S.wait(1600);
      S.mark('Schedule');
      await S.click('#sdbSide [data-tab="sched"]', { after: 2000 });
      await S.focus();
      await park(S);
      await S.wait(1000);
    },
  },
  {
    // The export menu.
    name: 'export',
    async run(S) {
      await zone(S);
      S.begin();
      S.mark('Export');
      await S.focus('#sdbToolbar', { pad: 40 });
      await S.click('#sdbExport', { after: 700 });
      await S.focus('#sdbExportMenu', { pad: 60 });
      for (const k of ['svg', 'pdf', 'dxf', 'glb', 'csv']) { await S.moveTo(`#sdbExportMenu [data-export="${k}"]`, { ms: 450 }); await S.wait(700); }
      await S.key('Escape', { after: 600 });
      await S.focus();
      await park(S);
      await S.wait(1000);
    },
  },
];
