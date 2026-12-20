/* The start dialog: a template (or a blank site), or the Quick Builder, a short form that lays
   out a whole substation, one at a time by the switch in its head. Opened on a first visit and
   from Quick start. The Quick Builder's form goes in the order the facts usually arrive (the land,
   the voltages and bays, the switchgear, the transformers and their lower voltage, the site
   works), and beside it a sketch of the plan and the single line diagram redraws as it changes
   (preview.js), with a picture of the plant each choice stands for. The templates' cards are the
   same sketches, small. The builder itself runs in a worker (qbworker.js) on every change: its
   design replaces the plan sketch, drawn in the plot with an arrow to north, says at once whether
   it builds, and is what Build loads, without making it again. */

import { QB_DEFAULTS, TEMPLATES, generate, lastFit, lastTrial, turnOf } from '../generator.js';
import { SCHEMES } from '../model.js';
import { CLASSES } from '../classes.js';
import { h, num, text, select, toggle, group, two } from './fields.js';
import { llToXY } from '../plot.js';
import { outlineWords } from '../outline.js';
import { planSketch, sldSketch, fittedSketch } from './preview.js';
import { footprint } from './footprint.js';

const LV = [11, 20, 22, 33, 66, 110, 132, 150, 220];

export function createStart(app, overlay, body) {
  const dlg = overlay.querySelector('.sdb-dlg');
  const modeSeg = overlay.querySelector('#sdbStartMode');
  let qb = Object.assign({}, QB_DEFAULTS, app.qb || {});
  let lastFocus = null;
  // Template or Quick Builder: the reader's last pick while the page is open; the first time, the
  // Quick Builder for one who has used it (the mini cache keeps its form), else the templates
  let mode = null;
  // The field last touched, picked out in the sketches and given a picture
  let focusKey = null;
  // One small compressed request for the worked designs, only when Quick
  // start is opened. Never wait on the network: custom designs, offline opens
  // and early clicks can all use the local generator.
  let presets = null, pending = false;
  function loadTemplates() {
    if (presets || pending) return;
    pending = true;
    fetch(new URL('../../templates.json', import.meta.url))
      .then(res => res.ok ? res.json() : null)
      .then(data => { presets = data; })
      .catch(() => {})
      .finally(() => { pending = false; });
  }
  // A plot drawn on the map: { ll: [[lat, lon], ...] anticlockwise, access: road side or -1, name }
  const plotOf = o => o.plot && Array.isArray(o.plot.ll) && o.plot.ll.length >= 3 ? o.plot : null;
  // The options as the builder reads them: a plot and a turn of the yard only for land of the
  // reader's own, the turn only when they set one (the worked designs have none)
  function optionsFor(input) {
    const options = { ...QB_DEFAULTS, ...input };
    if (options.siteMode !== 'fixed' || !plotOf(options)) delete options.plot;
    if (options.siteMode !== 'fixed' || turnOf(options) == null) delete options.turn;
    return options;
  }
  function presetFor(options) {
    if (presets) for (const t of TEMPLATES) {
      const row = presets[t.id];
      if (row?.design && row.options && Object.keys(options).every(k => k === 'title' || options[k] === row.options[k])) {
        // app.load normalises into a fresh design. Leave the preset reusable.
        return { ...row.design, meta: { ...row.design.meta, title: options.title } };
      }
    }
    return null;
  }
  function designFor(input) {
    const options = optionsFor(input);
    return presetFor(options) || generate(options);
  }

  /* The fits, made in the worker so the form never waits on one. The latest options go to it as
     soon as it is free (what was asked for meanwhile is passed over), and each answer is kept by
     its options, the name aside: the sketch draws it, Build loads it. Where a worker cannot start
     (an old browser), the same is made on this thread, after the page has painted. */
  const keyOf = o => JSON.stringify(Object.keys(o).filter(k => k !== 'title').sort().map(k => [k, o[k]]));
  const fits = new Map(), wanted = new Map(), waiters = [];
  let worker, busy = null, next = null, shown = null;
  function workerOf() {
    if (worker !== undefined) return worker;
    try {
      worker = new Worker(new URL('./qbworker.js', import.meta.url), { type: 'module' });
      worker.onmessage = e => settle(e.data.key, e.data);
      // Not started (no module workers here): what it had goes to this thread
      worker.onerror = e => {
        if (e && e.preventDefault) e.preventDefault();
        if (worker) worker.terminate();
        worker = null;
        const job = busy;
        busy = null;
        if (job) wanted.set(job.key, job.o);
        pump();
      };
    } catch (e) { worker = null; }
    return worker;
  }
  function ask(o, need) {
    const key = keyOf(o);
    if (fits.has(key) || (busy && busy.key === key)) return;
    if (need) wanted.set(key, o);
    else next = { key, o };
    pump();
  }
  function pump() {
    if (busy) return;
    // What Build waits on first, then the form as it is now
    const w0 = wanted.keys().next();
    if (!w0.done) { busy = { key: w0.value, o: wanted.get(w0.value) }; wanted.delete(w0.value); }
    else if (next) { busy = next; next = null; }
    else return;
    if (fits.has(busy.key)) { const k = busy.key; busy = null; settle(k, fits.get(k)); return; }
    const w = workerOf();
    if (w) { w.postMessage({ key: busy.key, o: busy.o }); return; }
    const job = busy;
    setTimeout(() => settle(job.key, fitHere(job.o)), 30);
  }
  function fitHere(o) {
    try {
      const d = generate(o), fit = lastFit ? JSON.parse(JSON.stringify(lastFit)) : null;
      let foot = null;
      try { const s = d || lastTrial; if (s) foot = footprint(s); } catch (e) { console.error(e); }
      return { ok: !!d, d, fit, foot };
    } catch (e) { console.error(e); return { ok: false, d: null, fit: null, foot: null, err: String((e && e.message) || e) }; }
  }
  function settle(key, res) {
    if (busy && busy.key === key) busy = null;
    fits.set(key, res);
    if (fits.size > 16) fits.delete(fits.keys().next().value);
    for (let i = waiters.length - 1; i >= 0; i--) if (waiters[i][0] === key) { const [, done] = waiters.splice(i, 1)[0]; done(res); }
    if (!overlay.hidden && mode === 'qb') drawPreview();
    pump();
  }
  const fitFor = o => {
    const key = keyOf(o);
    if (fits.has(key)) return Promise.resolve(fits.get(key));
    return new Promise(done => { waiters.push([key, done]); ask(o, true); });
  };
  // The quarter turn the yard has in its plot, the reader's or the builder's
  const quarterOf = (o, res) => {
    const t = turnOf(o);
    if (t != null) return t;
    const f = res && res.fit;
    return f ? (f.turns != null ? f.turns : Math.round((+f.angle || 0) / 90)) % 4 : 0;
  };
  function turnBy(dq) {
    const o = optionsFor(qb), res = fits.get(keyOf(o)) || (shown && shown.res);
    qb.turn = (((quarterOf(o, res) + dq) % 4) + 4) % 4 * 90;
    focusKey = 'turn'; app.qb = Object.assign({}, qb);
    drawPreview();
  }
  function open() {
    lastFocus = document.activeElement;
    // What the reader last set (a plot drawn on the map too), restored from the mini cache after this was made
    qb = Object.assign({}, QB_DEFAULTS, app.qb || {});
    loadTemplates();
    if (!mode) mode = app.qb ? 'qb' : 'tpl';
    focusKey = null;
    overlay.hidden = false;
    render();
    document.body.classList.add('sdb-modal-open');
    dlg.focus();
  }
  function close() {
    overlay.hidden = true;
    document.body.classList.remove('sdb-modal-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  overlay.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...dlg.querySelectorAll('button, input, select, [tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent);
    if (!f.length) return;
    const a = f[0], b = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); }
    else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
  });
  document.getElementById('sdbStartClose').addEventListener('click', close);
  for (const b of modeSeg.querySelectorAll('.seg-btn')) b.addEventListener('click', () => setMode(b.dataset.val));

  function setMode(m) {
    const changed = mode !== m;
    mode = m;
    for (const b of modeSeg.querySelectorAll('.seg-btn')) {
      const on = b.dataset.val === mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const shell = body.querySelector('.sdb-start');
    if (!shell) return;
    shell.dataset.mode = mode;
    shell.querySelector('.sdb-qbpane').hidden = mode !== 'qb';
    shell.querySelector('.sdb-tplpane').hidden = mode !== 'tpl';
    if (mode === 'tpl') drawThumbs();
    else drawPreview();
    if (changed) body.scrollTop = 0;
  }

  // The form is rebuilt once the event that changed it is over: a Tab out of a number box has
  // moved the focus by then, and the new form gives it back to the same field
  let queued = 0;
  function set(k, v) {
    qb[k] = v; focusKey = k; app.qb = Object.assign({}, qb);
    if (!queued) queued = setTimeout(() => { queued = 0; if (!overlay.hidden) render(true); }, 0);
  }
  // A field row, tagged with the option it sets: the sketches follow the field in focus
  const at = (k, row) => { row.dataset.k = k; return row; };
  // A field that has one answer here, shown greyed
  const off = row => { for (const e of row.querySelectorAll('select, input')) e.disabled = true; return row; };

  function render(keep) {
    const sc = keep ? body.scrollTop : 0;
    // The field in focus, found again in the new form by the option it sets
    const ae = document.activeElement, row = keep && ae && body.contains(ae) ? ae.closest('[data-k]') : null;
    const again = row ? [row.dataset.k, [...row.querySelectorAll('input, select, button')].indexOf(ae)] : null;
    const left = h('div', { class: 'sdb-start-left sdb-qb' });
    left.appendChild(h('p', { class: 'sdb-start-lede', text: 'Tell it the land, the voltages and the bays, then the plant. It lays out the switchyard, the transformers, the lower voltage side and the site, with clearances from IEC 61936-1. Change anything afterwards.' }));
    const kvOpts = CLASSES.filter(c => qb.hvMode !== 'indoor' || (c.kv >= 33 && c.kv <= 150) || c.kv === +qb.kv).map(c => [c.kv, c.kv + ' kV']);
    const lvOpts = LV.filter(v => v < qb.kv).map(v => [v, v + ' kV']);
    if (!lvOpts.some(o => +o[0] === +qb.lv)) qb.lv = lvOpts.length ? lvOpts[lvOpts.length > 3 ? 3 : lvOpts.length - 1][0] : 11;
    if (qb.lv < 33 && qb.lvMode === 'outdoor') qb.lvMode = 'indoor';
    // An indoor substation: gas-insulated switchgear in a hall, its switchroom in the same building
    const inHV = qb.hvMode === 'indoor';
    if (inHV && qb.lvMode === 'outdoor') qb.lvMode = 'indoor';

    // 1. The site: what is known first, the name and the land it goes on
    const site = group('Site',
      two(at('title', text({ label: 'Name', value: qb.title, onChange: v => set('title', v || 'New substation') })),
        at('siteMode', select({ label: 'Land', value: qb.siteMode, opts: [['auto', 'Sized to fit the design'], ['fixed', 'A plot I have']], onChange: v => set('siteMode', v) }))));
    const plot = plotOf(qb);
    if (qb.siteMode === 'fixed' && plot) {
      const f = outlineWords(llToXY(plot.ll, { lat: plot.ll[0][0], lon: plot.ll[0][1], a: 0 }));
      site.appendChild(at('plot', h('div', { class: 'sdb-qb-plotrow' },
        h('p', { class: 'field-sub sdb-qb-plot-sum', text: (plot.name ? plot.name + ': ' : 'Drawn on the map: ') + f + '. ' + (plot.access >= 0 ? 'The entrance comes in from the road side you marked.' : 'The builder picks the side the entrance comes in from.') + ' The switchyard is laid square to the plot\'s longest straight sides where it fits that way, and at another angle where it does not.' }),
        h('div', { class: 'sdb-qb-plot' },
          h('button', { type: 'button', class: 'btn-secondary', text: 'Redraw on the map', onclick: drawPlot }),
          h('button', { type: 'button', class: 'btn-secondary', text: 'Use width and depth instead', onclick: () => { delete qb.plot; focusKey = 'plot'; app.qb = Object.assign({}, qb); render(true); } })))));
    } else if (qb.siteMode === 'fixed') {
      site.appendChild(two(at('W', num({ label: 'Width, east to west', unit: 'm', value: qb.W, min: 30, max: 1500, step: 5, onChange: v => set('W', v || 140) })),
        at('D', num({ label: 'Depth, north to south', unit: 'm', value: qb.D, min: 30, max: 1500, step: 5, onChange: v => set('D', v || 110) }))));
      site.appendChild(at('plot', h('div', { class: 'sdb-qb-plot' },
        h('button', { type: 'button', class: 'btn-secondary', text: 'Draw it on a map instead', title: 'Trace the plot\'s real outline on OpenStreetMap', onclick: drawPlot }))));
    }
    left.appendChild(site);

    // 2. The voltages and the circuits the busbar serves, from the network plan
    const cnt = (k, label, max) => at(k, num({ label, value: qb[k], min: 0, max, step: 1, onChange: v => set(k, Math.max(0, Math.min(max, Math.round(v || 0)))) }));
    const lvSel = at('lv', select({ label: 'Lower voltage', value: qb.lv, opts: lvOpts, sub: qb.txs > 0 ? null : 'With a transformer', onChange: v => set('lv', +v) }));
    if (!qb.txs) lvSel.querySelector('select').disabled = true;
    left.appendChild(group('Voltages and bays',
      two(at('kv', select({ label: 'Voltage', value: qb.kv, opts: kvOpts, onChange: v => set('kv', +v) })), lvSel),
      h('div', { class: 'sdb-four-col' }, cnt('lines', 'Lines', 16), cnt('cables', 'Cables', 16), cnt('txs', 'Transformers', 8), cnt('spares', 'Future', 8))));
    // Where the lines come from and go: a constraint of the site, which the bays are ordered and the
    // design turned to meet (generator.js lineDirs)
    if (!inHV && qb.lines + qb.cables > 0) left.appendChild(group('Line directions',
      two(at('lineFrom', select({ label: 'Lines come in from', value: qb.lineFrom || 'auto', opts: [['auto', 'Wherever the plan suits'], ['n', 'North'], ['e', 'East'], ['s', 'South'], ['w', 'West']],
          tip: 'The compass point the incoming lines and cables arrive from. The design is turned so their bays face it; on a plot drawn on the map, this sets the turn.', onChange: v => set('lineFrom', v) })),
        at('lineOut', select({ label: 'Outgoing lines go', value: qb.lineOut || 'same', opts: [['same', 'The same way (all one side)'], ['opposite', 'The opposite way (straight through)'], ['left', 'To the left (L-shaped)'], ['right', 'To the right (L-shaped)'], ['both', 'Both ways (T-shaped)']], tip: '', tipOpts: {
          same: 'every line and cable on one side of the busbars, as before.',
          opposite: 'half the circuits come in and half leave across the busbars, on the transformers\u2019 side, at the start of the busbars clear of the lower voltage yard.',
          left: 'half come in, half leave to the left, looking out at the incoming lines: those bays stand at that end of the busbars and their lines turn at the first tower.',
          right: 'half come in, half leave to the right, looking out at the incoming lines.',
          both: 'a third or so come in, the rest leave to both sides, each end of the busbars taking the lines that turn its way.' }, onChange: v => set('lineOut', v) })))));

    // 3. How the bays are switched: the scheme for the bays and the security asked of them, then
    //    the plant. Keep a selected scheme visible after a voltage change: the generator explains
    //    a choice that does not go with it before replacing the drawing.
    left.appendChild(group('Busbars and switchgear',
      two(at('hvMode', select({ label: 'Substation', value: qb.hvMode, opts: [['outdoor', 'Outdoor, air-insulated'], ['indoor', 'Indoor, gas-insulated']], tip: '', tipOpts: {
          outdoor: 'air-insulated busbars, disconnectors and breakers in the open, set out to the clearances of IEC 61936-1.',
          indoor: 'gas-insulated switchgear (IEC 62271-203) in a hall, with the lower voltage switchroom and the control rooms in the same building and the transformers outside behind it. Lines and cables come in underground. Made here from 33 to 150 kV with a single busbar.' }, onChange: v => set('hvMode', v) })),
        at('scheme', select({ label: 'Busbar scheme', value: qb.scheme, opts: Object.keys(SCHEMES).filter(k => (inHV ? k === 'sbb' || k === 'sbbs' : qb.kv > 33 || k !== 'mtb') || k === qb.scheme).map(k => [k, SCHEMES[k]]), onChange: v => set('scheme', v) }))),
      inHV ? h('div', { class: 'field-sub', text: 'Each bay of the hall is a module with its three-position disconnector, breaker, current transformers, earthing switch and cable end.' }) :
      h('div', { class: 'sdb-three-col' },
        at('busType', select({ label: 'Busbars', value: qb.busType, opts: [['strung', 'Strung conductor'], ['tubular', 'Tubular, on posts']], onChange: v => set('busType', v) })),
        at('dsType', select({ label: 'Disconnectors', value: qb.dsType, opts: [['cb', 'Centre break'], ['db', 'Double break'], ['vb', 'Vertical break'], ['pg', 'Pantograph on the busbars']].filter(([k]) => qb.kv > 33 || k !== 'pg' || k === qb.dsType), onChange: v => set('dsType', v) })),
        at('cbType', select({ label: 'Circuit breakers', value: qb.cbType, opts: [['cb', 'Live tank'], ['cbdt', 'Dead tank']], onChange: v => set('cbType', v) }))),
      qb.scheme === 'bh' && !inHV ? h('div', { class: 'field-sub', text: 'Breaker and a half: two circuits a diameter, three breakers between the two busbars.' }) : null));

    // 4 and 5. The transformers, then the lower voltage side they feed
    if (qb.txs > 0) {
      left.appendChild(group('Transformers',
        two(at('mva', num({ label: 'Rating each', unit: 'MVA', value: qb.mva, min: 5, max: 1500, step: 5, onChange: v => set('mva', v || 60) })),
          inHV ? off(at('hvConn', select({ label: 'HV connection', value: 'cable', opts: [['cable', 'Cable']], sub: 'From the hall, in a trench', onChange: () => {} }))) :
          at('hvConn', select({ label: 'HV connection', value: qb.hvConn, opts: [['bush', 'Open bushings'], ['cable', 'Cable']], tip: '', tipOpts: {
            bush: 'a strung connection from the bay\'s arresters to bushings on the tank cover.',
            cable: 'sealing ends at the end of the bay and a cable to an oil-filled cable box on the tank (EN 50299), for a tight site or a GIS.' }, onChange: v => set('hvConn', v) })))));
      const lvSide = group('Lower voltage side',
        two(at('lvMode', select({ label: 'Switchgear', value: qb.lvMode, opts: [['outdoor', 'Outdoor switchyard'], ['indoor', inHV ? 'Switchroom in the same building' : 'Indoor switchgear building'], ['none', 'Not drawn']].filter(([k]) => (qb.lv >= 33 && !inHV) || k !== 'outdoor'), onChange: v => set('lvMode', v) })),
          at('lvConn', select({ label: 'LV connection', value: qb.lvConn, opts: [['auto', 'Cable to 36 kV, else bushings'], ['cable', 'Cable'], ['bush', 'Open bushings']], tip: '', tipOpts: {
            auto: 'the usual choice: a cable box up to 36 kV, where the LV side goes to switchgear, and open bushings above.',
            cable: 'a cable box on the tank at any LV voltage, oil-filled above 52 kV.',
            bush: 'open bushings at any LV voltage; an outdoor LV yard then lands the span on a gantry across the road.' }, onChange: v => set('lvConn', v) }))));
      if (qb.lvMode === 'outdoor') lvSide.appendChild(two(at('lvFeeders', num({ label: 'Feeders', value: qb.lvFeeders, min: 0, max: 24, step: 1, onChange: v => set('lvFeeders', Math.max(0, Math.round(v || 0))) })),
        qb.lvFeeders > 0 ? at('feederConn', select({ label: 'Feeder connection', value: qb.feederConn,
          opts: [['open', 'Open-air conductor'], ['cable', 'Cable sealing end']], tip: 'Sets the outdoor feeders. Each bay can be changed separately in Properties.', onChange: v => set('feederConn', v) })) : h('div')));
      if (qb.lvMode === 'indoor') lvSide.appendChild(two(at('lvFeeders', num({ label: 'Feeder panels', value: qb.lvFeeders, min: 0, max: 24, step: 1, tip: 'Outgoing cable feeders on the switchboard, shared between its busbar sections. Incomers, bus sections, busbar VTs and station service panels come on top.', onChange: v => set('lvFeeders', Math.max(0, Math.round(v || 0))) })),
        at('lvGear', select({ label: 'Switchgear type', value: qb.lvGear || 'auto', opts: [['auto', 'Metal-clad to 24 kV, gas-insulated above'], ['mc', 'Metal-clad, air-insulated'], ['gis', 'Gas-insulated']].filter(([k]) => k !== 'mc' || qb.lv <= 33 || qb.lvGear === 'mc'), tip: '', tipOpts: {
          auto: 'the usual choice at each voltage: withdrawable breakers in air-insulated panels up to 24 kV, gas-insulated panels at 33 kV and above.',
          mc: 'withdrawable vacuum breakers in air-insulated, metal-clad panels (IEC 62271-200), made up to 40.5 kV. Deeper panels and a wider aisle.',
          gis: 'fixed breakers in gas-insulated panels, narrow and shallow, for a smaller building.' }, onChange: v => set('lvGear', v) }))));
      left.appendChild(lvSide);
    }

    // 6. The site works round the plant
    left.appendChild(group('Site works', h('div', { class: 'sdb-qb-works' },
      at('building', toggle({ label: inHV ? 'Control and relay rooms' : 'Control building', value: qb.building, onChange: v => set('building', v) })),
      inHV ? null : at('masts', toggle({ label: 'Lightning masts', value: qb.masts, onChange: v => set('masts', v) })),
      at('roads', toggle({ label: 'Roads', value: qb.roads, onChange: v => set('roads', v) })),
      at('trenches', toggle({ label: 'Cable trenches', value: qb.trenches, onChange: v => set('trenches', v) })))));
    left.addEventListener('focusin', e => {
      const r = e.target.closest('[data-k]');
      if (r && r.dataset.k !== focusKey) { focusKey = r.dataset.k; drawPreview(); }
    });

    // Only the form changes. The sketches and the template cards stay mounted.
    const form = body.querySelector('.sdb-start-left');
    if (form) form.replaceWith(left);
    else body.appendChild(h('div', { class: 'sdb-start' }, h('div', { class: 'sdb-qbpane' }, left, previewPane()), templates()));
    setMode(mode);
    body.scrollTop = sc;
    if (again) {
      const el = [...body.querySelectorAll('[data-k="' + again[0] + '"] input, [data-k="' + again[0] + '"] select, [data-k="' + again[0] + '"] button')][Math.max(0, again[1])];
      if (el && !el.disabled) el.focus({ preventScroll: true });
    }
  }

  // The Quick Builder's right side: the two sketches, what it will build, and Build
  function previewPane() {
    return h('div', { class: 'sdb-start-right sdb-pv-pane' },
      h('figure', { class: 'sdb-pv-fig sdb-pv-fig-plan' }, h('figcaption', {}, h('span', { text: 'Plan' }), h('span', { class: 'sdb-pv-note' }),
        h('span', { class: 'sdb-pv-turn', hidden: true },
          h('button', { type: 'button', class: 'sdb-pv-tb', text: '↺', title: 'Turn the plot a quarter anticlockwise', 'aria-label': 'Turn the plot a quarter anticlockwise', onclick: () => turnBy(-1) }),
          h('button', { type: 'button', class: 'sdb-pv-tb', text: '↻', title: 'Turn the plot a quarter clockwise', 'aria-label': 'Turn the plot a quarter clockwise', onclick: () => turnBy(1) }),
          h('button', { type: 'button', class: 'sdb-pv-tb sdb-pv-auto', text: 'Auto', title: 'Let the builder choose which way round the yard goes in', onclick: () => { delete qb.turn; focusKey = 'turn'; app.qb = Object.assign({}, qb); drawPreview(); } }))),
        h('div', { class: 'sdb-pv-box sdb-pv-plan' })),
      h('figure', { class: 'sdb-pv-fig' }, h('figcaption', {}, h('span', { text: 'Single line diagram' })), h('div', { class: 'sdb-pv-box sdb-pv-sld' })),
      h('p', { class: 'sdb-qb-sum', 'aria-live': 'polite' }),
      h('div', { class: 'sdb-qb-go' },
        h('button', { type: 'button', class: 'btn-primary', text: 'Build the substation', onclick: build }),
        h('button', { type: 'button', class: 'btn-secondary', text: '↺ Restore defaults', title: 'The form back to its defaults', onclick: () => { qb = Object.assign({}, QB_DEFAULTS); app.qb = null; focusKey = null; render(true); } })));
  }
  /* The sketches fill the pane's width. Beside the form, where the pane stays in view, they share
     the height the dialog shows, each in proportion to the height it would take; under the form
     (a narrow screen) each takes its own. */
  function drawPreview() {
    const pane = body.querySelector('.sdb-pv-pane');
    if (!pane || pane.closest('[hidden]')) return;
    const planBox = pane.querySelector('.sdb-pv-plan'), sldBox = pane.querySelector('.sdb-pv-sld');
    // The builder's answer for the form as it is, or the last one drawn, dimmed, while it comes
    const o = optionsFor(qb), res = fits.get(keyOf(o));
    if (!res) ask(o);
    if (res && res.foot) shown = { res };
    const view = res ? (res.foot ? res : null) : shown && shown.res;
    // The words first: the room left for the sketches is measured with them in place
    pane.querySelector('.sdb-pv-note').textContent = noteFor(o, res);
    const fixed = qb.siteMode === 'fixed', turn = pane.querySelector('.sdb-pv-turn');
    turn.hidden = !fixed;
    turn.querySelector('.sdb-pv-auto').hidden = turnOf(o) == null;
    const sum = pane.querySelector('.sdb-qb-sum');
    sum.removeAttribute('role');
    const failed = !!(res && !res.ok);
    sum.classList.toggle('sdb-qb-failed', failed);
    sum.textContent = failed ? 'No feasible layout found. ' + refusalOf(res) : summary(qb, qb.lines + qb.cables + qb.txs + qb.spares);
    const W = planBox.clientWidth || 520;
    const P = view ? fittedSketch(view.foot, { short: !view.ok && !!(view.fit && (view.fit.short > 0 || view.fit.off)) }) : planSketch(qb), D = sldSketch(qb);
    let hp = Math.min(P.heightFor(W), Math.round(W * 1.1)), hs = Math.min(D.heightFor(W), Math.round(W * 0.8));
    if (getComputedStyle(pane).position === 'sticky') {
      const room = body.clientHeight - (pane.offsetHeight - planBox.clientHeight - sldBox.clientHeight) - 2;
      if (hp + hs > room) { const sc = room / (hp + hs); hp = Math.max(180, Math.round(hp * sc)); hs = Math.max(110, room - hp); }
    }
    planBox.innerHTML = P.svg(W, hp, focusKey, !res && !!view);
    sldBox.innerHTML = D.svg(W, hs, focusKey);
  }
  // What the plan's caption says of the fit
  const m = v => (Math.round(v * 10) / 10).toLocaleString('en-GB');
  function noteFor(o, res) {
    const fixed = o.siteMode === 'fixed';
    if (!res) return fixed ? 'Fitting it into the plot…' : 'Laying it out…';
    const f = res.fit;
    if (!res.ok) {
      if (!res.foot) return 'Not built';
      return f && f.short > 0 ? 'Short of room by ' + m(f.short) + ' m' : f && (f.off || f.looseGate) ? 'Does not fit the plot' : 'Does not build';
    }
    if (!fixed) return 'Site sized to fit, ' + m(res.foot.W) + ' × ' + m(res.foot.D) + ' m';
    return f && f.room > 0.05 ? 'Fits, ' + m(f.room) + ' m to spare' : 'Fits';
  }
  const refusalOf = res => (res.fit && res.fit.message) || (res.err ? 'The builder stopped on an error: ' + res.err + '.' : 'The builder could not lay it out.');
  let resizing = 0;
  window.addEventListener('resize', () => {
    if (overlay.hidden || mode !== 'qb' || resizing) return;
    resizing = requestAnimationFrame(() => { resizing = 0; drawPreview(); });
  });

  // Opens the map over the form; the plot it gives back replaces the width and depth
  let drawing = false;
  function drawPlot() {
    if (drawing) return;
    drawing = true;
    const was = plotOf(qb);
    import('./plotmap.js').then(m => m.openPlotMap({ ll: was ? was.ll : null, access: was ? was.access : -1, name: was ? was.name : '', askAccess: true, title: 'Draw your plot on the map', okText: 'Use this plot' }))
      .then(r => {
        if (!r) return;
        qb.plot = { ll: r.ll, access: r.access, name: (r.name || '').slice(0, 80) };
        qb.siteMode = 'fixed';
        app.qb = Object.assign({}, qb);
        render(true);
      })
      .catch(e => { console.error(e); app.toast('The map could not open: ' + (e && e.message ? e.message : 'no connection') + '. Width and depth still work offline.', 'warn'); })
      .finally(() => { drawing = false; dlg.focus(); });
  }
  // The design the worker made for the form loads at once; one still being made is waited on,
  // the button saying so (a tight plot can take some seconds: other road layouts, other orders)
  let fitting = false;
  async function build(e) {
    if (fitting) return;
    const btn = e && e.currentTarget, o = optionsFor(qb);
    const busy = t => { if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = t; } };
    fitting = true;
    try { await buildNow(o, busy); } finally {
      fitting = false;
      if (btn && btn.isConnected) { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = 'Build the substation'; }
    }
  }
  // How the design went into a drawn plot, told after it loads. Loading it into the editor holds
  // the page a moment: the button says so first, and the page paints it.
  async function buildNow(o, busy) {
    let design = presetFor(o), fit = null;
    if (!design) {
      if (!fits.has(keyOf(o))) busy(o.siteMode === 'fixed' ? 'Fitting it into the plot…' : 'Checking the layout…');
      const res = await fitFor(o);
      if (overlay.hidden) return;
      if (!res.ok) {
        const summary = body.querySelector('.sdb-qb-sum');
        summary.classList.add('sdb-qb-failed');
        summary.setAttribute('role', 'alert');
        summary.textContent = 'No feasible layout found. ' + refusalOf(res);
        summary.scrollIntoView({ block: 'nearest' });
        return;
      }
      // (a copy: the kept answer stays as it was, should the form come back to it)
      design = structuredClone(res.d);
      design.meta = { ...design.meta, title: o.title || 'New substation' };
      fit = o.siteMode === 'fixed' ? res.fit : null;
    }
    busy('Building…');
    await new Promise(done => requestAnimationFrame(() => setTimeout(done, 0)));
    if (overlay.hidden) return;
    app.load(design, 'Quick Builder: ' + qb.title, { qb });
    close();
    if (!fit) return;
    const say = [];
    if (fit.angle === 90 && !plotOf(o) && turnOf(o) == null) say.push('The switchyard was turned 90° to fit the plot.');
    if (fit.oneRoad) say.push('One access road runs from the gate along the transformers.');
    const orders = { rev: 'the bays in the other order along the busbar', z: 'the lines at one end of the busbar and the transformers at the other', zr: 'the lines at one end of the busbar and the transformers at the other', mid: 'the transformers in the middle of the busbar', ends: 'the transformers at both ends of the busbar', arms: 'outgoing bays at opposite ends of the busbar' };
    if (fit.order && orders[fit.order]) say.push('To fit the plot\'s shape, the yard has ' + orders[fit.order] + '.');
    if (fit.missAccess) say.push('The entrance could not reach the road side you marked, so it comes in from another side.');
    if (say.length) app.toast(say.join(' '), 'ok');
  }

  // The templates: their sketches are drawn the first time the Template side is shown
  function templates() {
    const pane = h('div', { class: 'sdb-tplpane' });
    pane.appendChild(h('p', { class: 'sdb-start-lede', text: 'Worked layouts in the common schemes, each one checked clean. Open one and change it.' }));
    const grid = h('div', { class: 'sdb-tpls' });
    for (const t of TEMPLATES) {
      const th = h('span', { class: 'sdb-tpl-thumb', 'aria-hidden': 'true', 'data-tpl': t.id },
        h('span', { class: 'sdb-tpl-view', 'data-cap': 'Plan' }), h('span', { class: 'sdb-tpl-view', 'data-cap': 'SLD' }));
      grid.appendChild(h('button', { type: 'button', class: 'sdb-tpl', onclick: () => { const design = designFor(t.o); if (!design) return app.toast(lastFit.message, 'warn'); app.load(design, 'Template: ' + t.name); close(); } },
        th, h('span', { class: 'sdb-tpl-name', text: t.name }), h('span', { class: 'sdb-tpl-text', text: t.text })));
    }
    pane.appendChild(grid);
    pane.appendChild(h('div', { class: 'sdb-blank' }, h('p', { text: 'Or start from an empty site: draw its single line diagram first, voltage levels, bays and plant wired together, and Arrange lays the plan out from it.' }),
      h('button', { type: 'button', class: 'btn-secondary', text: 'Blank site', onclick: () => { app.blank(); close(); } })));
    return pane;
  }
  // Each card's plan and diagram share its width in proportion to their shapes, at one height
  function drawThumbs() {
    const TW = 320, TH = 124;
    for (const th of body.querySelectorAll('.sdb-tpl-thumb[data-tpl]:not([data-drawn])')) {
      const t = TEMPLATES.find(x => x.id === th.dataset.tpl), o = { ...QB_DEFAULTS, ...t.o };
      const P = planSketch(o, { compact: true }), D = sldSketch(o, { compact: true });
      const wp = Math.round(Math.max(0.34, Math.min(0.62, P.aspect / (P.aspect + D.aspect))) * TW), ws = TW - wp;
      th.style.gridTemplateColumns = 'minmax(0, ' + wp + 'fr) minmax(0, ' + ws + 'fr)';
      th.children[0].innerHTML = P.svg(wp, TH);
      th.children[1].innerHTML = D.svg(ws, TH);
      th.dataset.drawn = '';
    }
  }

  function summary(o, n) {
    const parts = [];
    if (o.lines) parts.push(o.lines + (o.lines > 1 ? ' line bays' : ' line bay'));
    if (o.cables) parts.push(o.cables + (o.cables > 1 ? ' cable bays' : ' cable bay'));
    if (o.txs) parts.push(o.txs + ' × ' + o.mva + ' MVA ' + o.kv + '/' + o.lv + ' kV transformer' + (o.txs > 1 ? 's' : ''));
    if (o.spares) parts.push(o.spares + ' future bay' + (o.spares > 1 ? 's' : ''));
    if (!n) return 'Add a line, cable or transformer bay.';
    const nf = Math.max(0, Math.round(+o.lvFeeders || 0));
    const inHV = o.hvMode === 'indoor';
    const board = o.txs && (o.lvMode === 'indoor' || (inHV && o.lvMode === 'outdoor')) ? (inHV ? ' ' + o.lv + ' kV switchroom in the same building: ' : ' Indoor ' + o.lv + ' kV switchboard: ') + o.txs + (o.txs > 1 ? ' incomers, ' : ' incomer, ') + nf + (nf === 1 ? ' feeder.' : ' feeders.') : '';
    return (inHV ? 'Indoor gas-insulated switchgear, ' + SCHEMES[o.scheme].toLowerCase() : SCHEMES[o.scheme]) + ' at ' + o.kv + ' kV: ' + parts.join(', ') + '.' + board;
  }

  return { open, close, get isOpen() { return !overlay.hidden; } };
}
