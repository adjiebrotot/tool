/* The start dialog: the Quick Builder (a short form that lays out a whole substation), the
   templates, and a blank site. Opened on a first visit and from Quick start. */

import { QB_DEFAULTS, TEMPLATES, generate, lastFit } from '../generator.js';
import { SCHEMES } from '../model.js';
import { CLASSES } from '../classes.js';
import { h, num, text, select, toggle, group, two } from './fields.js';
import { llToXY } from '../plot.js';
import { outlineWords } from '../outline.js';

const LV = [11, 20, 22, 33, 66, 110, 132, 150, 220];

export function createStart(app, overlay, body) {
  const dlg = overlay.querySelector('.sdb-dlg');
  let qb = Object.assign({}, QB_DEFAULTS, app.qb || {});
  let lastFocus = null;
  // The templates' plans are pictures drawn beforehand (_build/template-thumbs.mjs), one for each
  // theme: drawing nine whole substations here made the dialog slow to open
  const IMG = new URL('../../img/tpl/', import.meta.url).href;
  const thumbSrc = id => IMG + id + '-' + (document.body.classList.contains('light') ? 'light' : 'dark') + '.webp';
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
  function designFor(input) {
    const options = { ...QB_DEFAULTS, ...input };
    if (options.siteMode !== 'fixed' || !plotOf(options)) delete options.plot;
    if (presets) for (const t of TEMPLATES) {
      const row = presets[t.id];
      if (row?.design && row.options && Object.keys(options).every(k => k === 'title' || options[k] === row.options[k])) {
        // app.load normalises into a fresh design. Leave the preset reusable.
        return { ...row.design, meta: { ...row.design.meta, title: options.title } };
      }
    }
    return generate(options);
  }
  function syncThumbs() {
    if (overlay.hidden) return;
    for (const im of body.querySelectorAll('img[data-tpl]')) {
      const src = thumbSrc(im.dataset.tpl);
      if (im.src !== src) im.src = src;
    }
  }
  new MutationObserver(syncThumbs)
    .observe(document.body, { attributes: true, attributeFilter: ['class'] });

  function open() {
    lastFocus = document.activeElement;
    // What the reader last set (a plot drawn on the map too), restored from the mini cache after this was made
    qb = Object.assign({}, QB_DEFAULTS, app.qb || {});
    loadTemplates();
    overlay.hidden = false;
    render();
    syncThumbs();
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

  function set(k, v) { qb[k] = v; app.qb = Object.assign({}, qb); render(true); }

  function render(keep) {
    const sc = keep ? body.scrollTop : 0;
    const active = keep && document.activeElement && document.activeElement.id;
    const left = h('div', { class: 'sdb-start-left sdb-qb' });
    left.appendChild(h('h3', { html: '<svg class="tico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.2 2.5 4.8 13.2h6L10 21.5l9.2-11.4h-6.6z"/></svg>Quick Builder' }));
    left.appendChild(h('p', { class: 'sdb-start-lede', text: 'Tell it the voltage, the scheme and the bays. It lays out the switchyard, the transformers, the lower voltage side and the site, with clearances from IEC 61936-1. Change anything afterwards.' }));
    const kvOpts = CLASSES.map(c => [c.kv, c.kv + ' kV']);
    const lvOpts = LV.filter(v => v < qb.kv).map(v => [v, v + ' kV']);
    if (!lvOpts.some(o => +o[0] === +qb.lv)) qb.lv = lvOpts.length ? lvOpts[lvOpts.length > 3 ? 3 : lvOpts.length - 1][0] : 11;
    if (qb.lv < 33 && qb.lvMode === 'outdoor') qb.lvMode = 'indoor';
    // Keep a selected scheme visible after a voltage change. The
    // generator explains incompatible choices before replacing the drawing.
    left.appendChild(group('Substation',
      text({ label: 'Name', value: qb.title, onChange: v => set('title', v || 'New substation') }),
      two(select({ label: 'Voltage', value: qb.kv, opts: kvOpts, onChange: v => set('kv', +v) }),
        select({ label: 'Busbar scheme', value: qb.scheme, opts: Object.keys(SCHEMES).filter(k => qb.kv > 33 || k !== 'mtb' || k === qb.scheme).map(k => [k, SCHEMES[k]]), onChange: v => set('scheme', v) })),
      two(select({ label: 'Busbars', value: qb.busType, opts: [['strung', 'Strung conductor'], ['tubular', 'Tubular, on posts']], onChange: v => set('busType', v) }),
        select({ label: 'Disconnectors', value: qb.dsType, opts: [['cb', 'Centre break'], ['db', 'Double break'], ['vb', 'Vertical break'], ['pg', 'Pantograph on the busbars']].filter(([k]) => qb.kv > 33 || k !== 'pg' || k === qb.dsType), onChange: v => set('dsType', v) })),
      select({ label: 'Circuit breakers', value: qb.cbType, opts: [['cb', 'Live tank'], ['cbdt', 'Dead tank']], onChange: v => set('cbType', v) })));
    const cnt = (k, label, max) => num({ label, value: qb[k], min: 0, max, step: 1, onChange: v => set(k, Math.max(0, Math.min(max, Math.round(v || 0)))) });
    left.appendChild(group('Bays',
      h('div', { class: 'sdb-four-col' }, cnt('lines', 'Lines', 16), cnt('cables', 'Cables', 16), cnt('txs', 'Transformers', 8), cnt('spares', 'Future', 8)),
      qb.scheme === 'bh' ? h('div', { class: 'field-sub', text: 'Breaker and a half: two circuits a diameter, three breakers between the two busbars.' }) : null));
    if (qb.txs > 0) {
      left.appendChild(group('Transformers and the lower voltage',
        two(num({ label: 'Rating each', unit: 'MVA', value: qb.mva, min: 5, max: 1500, step: 5, onChange: v => set('mva', v || 60) }),
          select({ label: 'Lower voltage', value: qb.lv, opts: lvOpts, onChange: v => set('lv', +v) })),
        two(select({ label: 'Lower voltage side', value: qb.lvMode, opts: [['outdoor', 'Outdoor switchyard'], ['indoor', 'Indoor switchgear building'], ['none', 'Not drawn']].filter(([k]) => qb.lv >= 33 || k !== 'outdoor'), onChange: v => set('lvMode', v) }),
          qb.lvMode === 'outdoor' ? num({ label: 'Its feeders', value: qb.lvFeeders, min: 0, max: 24, step: 1, onChange: v => set('lvFeeders', Math.max(0, Math.round(v || 0))) }) : h('div')),
        qb.lvMode === 'outdoor' && qb.lvFeeders > 0 ? select({ label: 'Outgoing feeder connection', value: qb.feederConn,
          opts: [['open', 'Open-air conductor'], ['cable', 'Cable sealing end']], tip: 'Sets the outdoor feeders. Each bay can be changed separately in Properties.', onChange: v => set('feederConn', v) }) : null,
        two(select({ label: 'HV connection', value: qb.hvConn, opts: [['bush', 'Open bushings'], ['cable', 'Cable']], tip: '', tipOpts: {
          bush: 'a strung connection from the bay\'s arresters to bushings on the tank cover.',
          cable: 'sealing ends at the end of the bay and a cable to an oil-filled cable box on the tank (EN 50299), for a tight site or a GIS.' }, onChange: v => set('hvConn', v) }),
          select({ label: 'LV connection', value: qb.lvConn, opts: [['auto', 'Cable to 36 kV, else bushings'], ['cable', 'Cable'], ['bush', 'Open bushings']], tip: '', tipOpts: {
            auto: 'the usual choice: a cable box up to 36 kV, where the LV side goes to switchgear, and open bushings above.',
            cable: 'a cable box on the tank at any LV voltage, oil-filled above 52 kV.',
            bush: 'open bushings at any LV voltage; an outdoor LV yard then lands the span on a gantry across the road.' }, onChange: v => set('lvConn', v) }))));
    }
    const site = group('Site',
      select({ label: 'Land', value: qb.siteMode, opts: [['auto', 'Sized to fit the design'], ['fixed', 'A plot I have']], onChange: v => set('siteMode', v) }));
    const plot = plotOf(qb);
    if (qb.siteMode === 'fixed' && plot) {
      const f = outlineWords(llToXY(plot.ll, { lat: plot.ll[0][0], lon: plot.ll[0][1], a: 0 }));
      site.appendChild(h('p', { class: 'field-sub sdb-qb-plot-sum', text: (plot.name ? plot.name + ': ' : 'Drawn on the map: ') + f + '. ' + (plot.access >= 0 ? 'The entrance comes in from the road side you marked.' : 'The builder picks the side the entrance comes in from.') + ' The switchyard is laid square to the plot\'s longest straight sides where it fits that way, and at another angle where it does not.' }));
      site.appendChild(h('div', { class: 'sdb-qb-plot' },
        h('button', { type: 'button', class: 'btn-secondary', text: 'Redraw on the map', onclick: drawPlot }),
        h('button', { type: 'button', class: 'btn-secondary', text: 'Use width and depth instead', onclick: () => { delete qb.plot; app.qb = Object.assign({}, qb); render(true); } })));
    } else if (qb.siteMode === 'fixed') {
      site.appendChild(two(num({ label: 'Width, east to west', unit: 'm', value: qb.W, min: 30, max: 1500, step: 5, onChange: v => set('W', v || 140) }), num({ label: 'Depth, north to south', unit: 'm', value: qb.D, min: 30, max: 1500, step: 5, onChange: v => set('D', v || 110) })));
      site.appendChild(h('div', { class: 'sdb-qb-plot' },
        h('button', { type: 'button', class: 'btn-secondary', text: 'Draw it on a map instead', title: 'Trace the plot\'s real outline on OpenStreetMap', onclick: drawPlot })));
    }
    site.appendChild(toggle({ label: 'Control building', value: qb.building, onChange: v => set('building', v) }));
    site.appendChild(toggle({ label: 'Lightning masts', value: qb.masts, onChange: v => set('masts', v) }));
    site.appendChild(toggle({ label: 'Roads', value: qb.roads, onChange: v => set('roads', v) }));
    site.appendChild(toggle({ label: 'Cable trenches', value: qb.trenches, onChange: v => set('trenches', v) }));
    left.appendChild(site);
    const n = qb.lines + qb.cables + qb.txs + qb.spares;
    left.appendChild(h('p', { class: 'sdb-qb-sum', text: summary(qb, n) }));
    left.appendChild(h('div', { class: 'sdb-qb-go' },
      h('button', { type: 'button', class: 'btn-primary', text: 'Build the substation', onclick: build }),
      h('button', { type: 'button', class: 'btn-secondary', text: '↺ Restore defaults', title: 'The form back to its defaults', onclick: () => { qb = Object.assign({}, QB_DEFAULTS); app.qb = null; render(true); } })));

    // Only the form changes. Keep the thumbnail elements (and decoded images)
    // mounted through input changes and when reopening the dialog.
    const form = body.querySelector('.sdb-start-left');
    if (form) form.replaceWith(left);
    else body.appendChild(h('div', { class: 'sdb-start' }, left, templates()));
    body.scrollTop = sc;
    if (active) { const el = document.getElementById(active); if (el) el.focus(); }
  }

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
  // A tight plot can take some seconds to fit (other road layouts, other orders of the bays): the
  // button says so, and the page paints it before the fit holds the main thread
  let fitting = false;
  function build(e) {
    if (fitting) return;
    const btn = e && e.currentTarget;
    if (!btn) return buildNow();
    fitting = true;
    btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = qb.siteMode === 'fixed' ? 'Fitting it into the plot…' : 'Checking the layout…';
    requestAnimationFrame(() => setTimeout(() => {
      try { buildNow(); } finally {
        fitting = false;
        if (btn.isConnected) { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = 'Build the substation'; }
      }
    }, 0));
  }
  // How the design went into a drawn plot, told after it loads
  function buildNow() {
    const design = designFor(qb), fit = qb.siteMode === 'fixed' ? lastFit : null;
    if (!design) {
      const summary = body.querySelector('.sdb-qb-sum');
      summary.classList.add('sdb-qb-failed');
      summary.setAttribute('role', 'alert');
      summary.textContent = 'No feasible layout found. ' + lastFit.message;
      summary.scrollIntoView({ block: 'nearest' });
      return;
    }
    app.load(design, 'Quick Builder: ' + qb.title, { qb });
    close();
    if (!fit) return;
    const say = [];
    if (fit.angle === 90 && !plotOf(qb)) say.push('The switchyard was turned 90° to fit the plot.');
    if (fit.oneRoad) say.push('The plot has no room for a ring road, so one road comes in from the gate and runs along the transformers.');
    const orders = { rev: 'the bays in the other order along the busbar', z: 'the lines at one end of the busbar and the transformers at the other', zr: 'the lines at one end of the busbar and the transformers at the other', mid: 'the transformers in the middle of the busbar', ends: 'the transformers at both ends of the busbar' };
    if (fit.order && orders[fit.order]) say.push('To fit the plot\'s shape, the yard has ' + orders[fit.order] + '.');
    if (fit.missAccess) say.push('The entrance could not reach the road side you marked, so it comes in from another side.');
    if (say.length) app.toast(say.join(' '), 'ok');
  }

  function templates() {
    const right = h('div', { class: 'sdb-start-right' });
    right.appendChild(h('h3', { text: 'Templates' }));
    right.appendChild(h('p', { class: 'sdb-start-lede', text: 'Worked layouts in the common schemes, each one checked clean. Open one and change it.' }));
    const grid = h('div', { class: 'sdb-tpls' });
    for (const t of TEMPLATES) {
      const th = h('span', { class: 'sdb-tpl-thumb', 'aria-hidden': 'true' });
      const im = document.createElement('img');
      im.alt = ''; im.width = 400; im.height = 250; im.decoding = 'async'; im.dataset.tpl = t.id;
      im.loading = 'lazy';
      th.appendChild(im);
      grid.appendChild(h('button', { type: 'button', class: 'sdb-tpl', onclick: () => { const design = designFor(t.o); if (!design) return app.toast(lastFit.message, 'warn'); app.load(design, 'Template: ' + t.name); close(); } },
        th, h('span', { class: 'sdb-tpl-name', text: t.name }), h('span', { class: 'sdb-tpl-text', text: t.text })));
    }
    right.appendChild(grid);
    right.appendChild(h('div', { class: 'sdb-blank' }, h('p', { text: 'Or start from an empty site and drag in a switchyard, bays and plant yourself.' }),
      h('button', { type: 'button', class: 'btn-secondary', text: 'Blank site', onclick: () => { app.blank(); close(); } })));
    return right;
  }

  function summary(o, n) {
    const parts = [];
    if (o.lines) parts.push(o.lines + (o.lines > 1 ? ' line bays' : ' line bay'));
    if (o.cables) parts.push(o.cables + (o.cables > 1 ? ' cable bays' : ' cable bay'));
    if (o.txs) parts.push(o.txs + ' × ' + o.mva + ' MVA ' + o.kv + '/' + o.lv + ' kV transformer' + (o.txs > 1 ? 's' : ''));
    if (o.spares) parts.push(o.spares + ' future bay' + (o.spares > 1 ? 's' : ''));
    if (!n) return 'Add a line, cable or transformer bay.';
    return SCHEMES[o.scheme] + ' at ' + o.kv + ' kV: ' + parts.join(', ') + '.';
  }

  return { open, close, get isOpen() { return !overlay.hidden; } };
}
