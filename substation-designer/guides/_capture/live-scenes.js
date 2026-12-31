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
    // From an empty diagram: a voltage level, its bays and transformer, the lower level wired to it,
    // then Arrange, which asks for the site works and lays the plan out.
    name: 'sld',
    async run(S) {
      const { win, doc } = S, idle = () => S.until((w) => !w.SDB.busy(), 20000, 'the tool');
      doc.querySelector('.sdb-blank button').click(); await S.wait(500);
      doc.getElementById('sdbToasts').style.visibility = 'hidden';   // they would lie over the diagram being drawn
      const map = () => win.SDB.stage.map, svg = () => doc.querySelector('#sdbStage svg').getScreenCTM();
      const at = (x, y) => { const q = map().toPaper(x, y), m = svg(); return { x: q[0] * m.a + m.e, y: q[1] * m.d + m.f }; };
      const band = (i) => map().sld.bands[i];
      const part = (k) => `#sdbPalList [data-part="${k}"]`;
      // The drawing eased so that the box (x0, y0) to (x1, y1) fills the space between the panels
      const wheel = (o, x, y) => doc.getElementById('sdbStage').dispatchEvent(new win.WheelEvent('wheel', Object.assign({ clientX: x, clientY: y, bubbles: true, cancelable: true }, o)));
      const show = async (x0, y0, x1, y1, n = 10) => {
        const A = [290, 100, 580, 640];
        for (let i = n; i > 0; i--) {
          const p = at(x0, y0), q = at(x1, y1), f = Math.min(A[2] / Math.abs(q.x - p.x), A[3] / Math.abs(q.y - p.y));
          wheel({ deltaY: -Math.log(f) / i / 0.0015 }, (p.x + q.x) / 2, (p.y + q.y) / 2);
          const p2 = at(x0, y0), q2 = at(x1, y1), dx = (p2.x + q2.x) / 2 - A[0] - A[2] / 2, dy = (p2.y + q2.y) / 2 - A[1] - A[3] / 2;
          wheel({ deltaX: dx / i || 0.1, deltaY: dy / i }, 580, 420);
          await S.wait(40);
        }
        await idle();
      };
      const all = (dn = 34) => { const B = map().sld.bands; return show(Math.min(...B.map((b) => b.x0)) - 6, Math.min(...B.map((b) => b.top)) - 6, Math.max(...B.map((b) => b.x1)) + 8, Math.max(...B.map((b) => b.bottom)) + dn); };
      // (the list scrolls smoothly, longer on a busy machine: the part is picked up once it stands still)
      const settled = async (sel) => { const y = () => doc.querySelector(sel).getBoundingClientRect().top; for (let a = y(), n = 0; n < 3;) { await S.wait(60); const b = y(); n = Math.abs(a - b) < 0.5 ? n + 1 : 0; a = b; } };
      const put = async (key, to, o) => { await S.reveal(part(key), 0.5, 250); await settled(part(key)); await S.drag(part(key), await to(), Object.assign({ ms1: 450, ms2: 800, hold: 450, after: 350 }, o)); await idle(); };
      S.begin();
      S.mark('Drop a voltage level');
      await put('yard', () => ({ x: 560, y: 380 }));
      const b0 = band(0); await show(b0.x0 - 20, b0.rows[0].y - 60, b0.x1 + 30, b0.rows[0].y + 50);
      S.mark('Drop its bays');
      const hv = () => { const b = band(0); return at(b.x1 - 3, b.rows[0].y); };
      await put('bay:line', hv); await all();
      await put('bay:line', hv); await all();
      await put('tx', () => { const b = band(0), v = b.bays.filter((v) => v.dir === -1).sort((p, q) => p.x - q.x); return at(v[0].x + (v[1].x - v[0].x) * 0.15, b.rows[0].y); });
      await all(50);
      await put('yard', () => { const b = band(0); return at((b.x0 + b.x1) / 2, b.bottom + 20); }); await all(12);
      S.mark('Wire the open ends');
      const tx = win.SDB.d.items.find((i) => i.type === 'tx').id;
      const lv = map().sld.terms.find((e) => e.item === tx && e.w === 'lv');
      { const b = band(1); await show(Math.min(b.x0, lv.x) - 14, lv.y - 40, Math.max(b.x1, lv.x) + 20, b.rows[0].y + 12); }
      { const b = band(1); await S.drag(at(lv.x, lv.y), at(b.x1 - 8, b.rows[0].y), { ms1: 600, ms2: 1000, hold: 600, after: 900 }); await idle(); }
      const low = () => { const b = band(1); return at(b.x1 - 3, b.rows[0].y); };
      await all(30);
      await put('bay:cable', low); await put('bay:cable', low, { after: 700 });
      S.mark('Press Arrange');
      await view(S, 'plan', 700);
      await S.click('#sdbPlanbar [data-arrange]', { after: 700 });
      for (const k of ['Control building', 'Roads', 'Cable trenches', 'Marshalling kiosks']) await S.click(`#sdbWorks label[for="${[...doc.querySelectorAll('#sdbWorks .toggle-label')].find((l) => l.textContent.trim() === k).htmlFor}"]`, { after: 250 });
      await S.click('#sdbWorks .btn-primary', { after: 400 }); await idle(); await S.wait(600);
      await S.click('#sdbFit', { after: 700 });
      await park(S, 640, 770);
      await S.wait(2200);
    },
  },
  {
    // A line trap put into Line 1, after its line disconnector.
    name: 'add',
    async run(S) {
      await zone(S);
      // The two line bays, close enough to read
      const wheel = (o, p) => S.doc.getElementById('sdbStage').dispatchEvent(new S.win.WheelEvent('wheel', Object.assign({ clientX: p.x, clientY: p.y, bubbles: true, cancelable: true }, o)));
      const ds = Object.entries(S.win.SDB.S.els).find(([, r]) => r.bay && r.bay.name === 'Line 1' && r.el.desig === 'Q9')[0];
      const mid = () => { const r = S.doc.querySelector(`#sdbStage [data-o="${ds}"]`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
      wheel({ deltaY: -1150 }, mid()); await S.wait(300);
      const m = mid(); wheel({ deltaX: m.x - 500, deltaY: m.y - 420 }, { x: 580, y: 420 }); await S.wait(500);
      S.begin();
      S.mark('Pick where it goes');
      await S.click(`#sdbStage [data-o="${ds}"]`, { after: 1100 });
      S.mark('Add a piece');
      await S.reveal('[data-part="lt"]', 0.5, 600);
      await S.moveTo('[data-part="lt"]', { ms: 700 });
      await S.wait(1500);
      await S.click('[data-part="lt"]', { after: 1600 });
      S.mark('Change it');
      await S.focus('#sdbSide', { pad: 20 });
      await S.moveTo('#sdbInspector .sdb-insp-title', { ms: 700 });
      await S.wait(1500);
      await S.focus();
      await park(S);
      await S.wait(1600);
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
    // The four views of the same design. The 3D model is built once, unseen, so the clip does not
    // sit on its loading bar (three.js comes from jsDelivr; without it the view says so and the
    // scene goes on).
    name: 'views',
    async run(S) {
      const drawn = () => S.until((w) => (w.document.querySelector('#sdbThree canvas') && w.document.getElementById('sdbCanvasMsg').hidden) || /did not load/.test(w.document.getElementById('sdbCanvasMsg').textContent), 60000, 'the 3D model');
      await zone(S);
      const go = (v) => S.doc.querySelector(`#sdbViews [data-view="${v}"]`).click();
      go('3d'); await drawn(); await S.wait(1500); go('plan'); await S.wait(600);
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
      await drawn();
      await S.wait(1800);
      await S.click('#sdbCambar [data-cam="west"]', { after: 1800 });
      await S.click('#sdbCambar [data-cam="iso"]', { after: 600 });
      await park(S);
      await S.wait(1600);
    },
  },
  {
    // Checks, and a finding accepted with its reason.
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
      await S.focus();
      await park(S);
      await S.wait(1000);
    },
  },
  {
    // The Drawing style, its sample sheet redrawn in another country's conventions, then the export menu.
    name: 'export',
    async run(S) {
      await zone(S);
      S.begin();
      S.mark('Drawing style');
      await S.focus('#sdbSide', { pad: 20 });
      await S.click('#sdbSide [data-tab="sheets"]', { after: 600 });
      await S.reveal('.sdb-ds-open', 0.5, 700);
      await S.click('.sdb-ds-open', { after: 1200 });
      const dlg = S.doc.getElementById('sdbDsTitle').closest('.sdb-dlg');
      await S.focus(dlg, { pad: 16 });
      const tpl = (t) => [...dlg.querySelectorAll('button')].find((b) => b.textContent.includes(t) && b.textContent.length < 160);
      for (const t of ['ASME Y14', 'Bahasa Indonesia', 'AS 1100']) { await S.click(tpl(t), { after: 1700 }); }
      await S.click([...dlg.querySelectorAll('button')].find((b) => /Done/.test(b.textContent)), { after: 900 });
      S.mark('Export');
      await S.focus('#sdbToolbar', { pad: 40 });
      await S.click('#sdbExport', { after: 700 });
      await S.focus('#sdbExportMenu', { pad: 60 });
      for (const k of ['svg', 'pdf', 'dxf', 'glb']) { await S.moveTo(`#sdbExportMenu [data-export="${k}"]`, { ms: 450 }); await S.wait(600); }
      S.mark('Reports');
      for (const k of ['[data-export="csv"]', '#sdbRepSchedule', '#sdbRepLightning', '#sdbRepFacts']) { await S.moveTo('#sdbExportMenu ' + k, { ms: 450 }); await S.wait(700); }
      S.mark('Links');
      for (const k of ['share', 'ai']) { await S.moveTo(`#sdbExportMenu [data-link="${k}"]`, { ms: 450 }); await S.wait(1100); }
      await S.key('Escape', { after: 600 });
      await S.focus();
      await park(S);
      await S.wait(1000);
    },
  },
];
