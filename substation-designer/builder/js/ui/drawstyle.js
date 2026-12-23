/* The Drawing style modal (opened from Properties): how every sheet of the design is drawn. The
   standard the sheets follow, the language and units of their words and figures, the lettering,
   the line weights and colours, and what each sheet shows, with templates to start from and a
   preview of a sample substation drawn as the sheets will be.

   The style is part of the design (design.draw, drawstyle.js), so it travels with a saved file,
   the mini cache and Undo. Edits apply as they are made, each an undo step (a colour dragged is
   one step), so every way out (Done, the cross, Esc, a click beside the modal) keeps them. Undo
   and redo work while it is open, and the form follows them. The modal itself is in English
   whatever language the drawings are in.

   The preview is a small substation the Quick Builder makes once, with this design's title block
   and style, drawn by the same code as an export (sheet.js, print) and shown as an image: the
   whole sheet, and a detail at about the size it prints. A click on the sheet moves the detail. */

import { h, select, toggle, group, iconBtn } from './fields.js';
import * as DS from '../drawstyle.js';
import { SHEETS, draw, viewsOf } from '../sheet.js';
import { generate } from '../generator.js';
import { layout } from '../layout.js';
import { normalise, clone } from '../model.js';

const LS_KIND = 'sdb-ds-kind';
// The keys that change the layout (layout.js reads them): an edit of one lays the design out again
const LAYOUT_KEYS = ['egrid', 'tl'];
const COLOR_WORDS = {
  paper: ['Paper', 'Behind the drawing. A dark paper works too: the greys are mixed from it and the line colour.'],
  ink: ['Lines and words', 'Every outline, word and figure.'],
  cond: ['Conductors', 'Busbars, conductors and the single line diagram’s circuits.'],
  cable: ['Cables', 'Cables and cable trenches.'],
  earth: ['Earth grid', 'The copper mesh on the plan and its line in the sections.'],
  safe: ['Safety clearances', 'The clearance outlines and the H line.'],
  rs: ['Rolling sphere', 'The zone the sphere cannot reach, when Rolling sphere is on.'],
  hit: ['Exposed parts', 'What the rolling sphere touches.'],
};
const STD_DETAIL = [
  ['term', 'Dimension line ends'],
  ['dimText', 'Dimension figures'],
  ['lvl', 'Levels'],
  ['proj', 'Projection'],
  ['zorder', 'Grid references'],
  ['pens', 'Line weights'],
];
const KINDS = [['plan', 'General arrangement plan'], ['sec', 'Section through a bay'], ['sld', 'Single line diagram']];
// Where the detail looks, on a sheet of width SW and height SH (mm)
const SPOTS = [['draw', 'Drawing'], ['notes', 'Notes'], ['tb', 'Title block']];
function spotAt(id, SW, SH) {
  const colW = SW < 500 ? 128 : 180;
  if (id === 'tb') return [SW - 10 - colW * 0.55, SH - 34];
  if (id === 'notes') return [SW - 10 - colW * 0.55, 46];
  return [(26 + SW - colW - 16) / 2, SH * 0.5];
}

export function createDrawStyle(app) {
  let overlay = null, dlg = null, form = null, nameEl = null, capEl = null, wholeImg = null, detailImg = null, marker = null, wholeBox = null, detailBox = null, kindSel = null, spotBar = null, opener = null;
  let kind = 'plan', spot = 'draw', focus = null;
  try { const k = localStorage.getItem(LS_KIND); if (KINDS.some(x => x[0] === k)) kind = k; } catch (e) { /* private mode */ }
  let painted = '';        // the draw object the form and preview last showed
  let demo = null;         // the sample: its design and its laid-out scenes
  let last = null;         // the sheet last drawn: { svg, SW, SH }
  let urls = [];
  let raf = 0;

  const w = () => app.d.draw;
  const st = () => DS.styleOf(app.d);
  const isOpen = () => !!overlay && !overlay.hidden;

  /* ---- Changing the style ---- */
  // fn changes the draw object; key: a field that changes in steps (a colour dragged), merged into
  // one undo step; form: draw the form again (a change that alters other rows)
  function change(label, fn, o = {}) {
    const keys = o.keys || [];
    app.commit('Drawing style: ' + label, d => { fn(d.draw); }, { style: !keys.some(k => LAYOUT_KEYS.includes(k)), merge: o.merge ? 'ds:' + o.merge : null });
    if (o.form !== false) renderForm();
    paint();
  }
  const setKey = (k, v, dflt) => dr => { if (v == null || v === dflt) delete dr[k]; else dr[k] = v; };

  /* ---- Building ---- */
  function build() {
    nameEl = h('span', { class: 'sdb-ds-name' });
    const close = iconBtn('close', 'Close. Your changes are already kept', closeIt, 'sdb-dlg-close');
    form = h('div', { class: 'sdb-ds-form sdb-insp' });
    kindSel = h('select', { class: 'sdb-ds-kinds', 'aria-label': 'Sample sheet' });
    for (const [k, t] of KINDS) kindSel.appendChild(h('option', { value: k, text: t }));
    kindSel.value = kind;
    kindSel.addEventListener('change', () => { kind = kindSel.value; focus = null; try { localStorage.setItem(LS_KIND, kind); } catch (e) { /* private mode */ } queue(); });
    wholeImg = h('img', { class: 'sdb-ds-img', alt: 'The sample sheet in this style', draggable: 'false' });
    marker = h('span', { class: 'sdb-ds-mark', 'aria-hidden': 'true' });
    wholeBox = h('div', { class: 'sdb-ds-whole', title: 'Click to look closer there' }, wholeImg, marker);
    detailImg = h('img', { class: 'sdb-ds-img', alt: 'A detail of the sample sheet, at about the size it prints', draggable: 'false' });
    detailBox = h('div', { class: 'sdb-ds-detail' }, detailImg);
    spotBar = h('div', { class: 'seg-group sdb-ds-spots', role: 'group', 'aria-label': 'Look closer at', 'data-seg-fit': 'off' });
    for (const [id, t] of SPOTS) spotBar.appendChild(h('button', { type: 'button', class: 'seg-btn', 'data-spot': id, 'aria-pressed': 'false', text: t, onclick: () => { spot = id; focus = null; paintDetail(); } }));
    capEl = h('p', { class: 'sdb-ds-cap' });
    // Click or drag on the sheet: the detail follows
    let dragging = false;
    const moveTo = e => {
      if (!last) return;
      const r = wholeImg.getBoundingClientRect();
      if (!r.width) return;
      focus = [(e.clientX - r.left) / r.width * last.SW, (e.clientY - r.top) / r.height * last.SH];
      spot = null;
      paintDetail();
    };
    wholeBox.addEventListener('pointerdown', e => { if (e.button !== 0) return; dragging = true; wholeBox.setPointerCapture(e.pointerId); moveTo(e); });
    wholeBox.addEventListener('pointermove', e => { if (dragging) moveTo(e); });
    const stop = () => { dragging = false; };
    wholeBox.addEventListener('pointerup', stop); wholeBox.addEventListener('pointercancel', stop);
    const reset = h('button', { type: 'button', class: 'btn-secondary', text: '↺ Reset', title: 'Put the Adjie Brotools style back and show everything again (Undo brings yours back)' });
    reset.addEventListener('click', () => {
      if (!confirm('Put the Adjie Brotools style back and show everything again? The sheet size and scale stay. Undo brings yours back.')) return;
      change('Reset', dr => {
        for (const k of DS.LOOK_KEYS.concat(DS.SHOW_KEYS, ['screen'])) delete dr[k];
        Object.assign(dr, { sheetOn: true, dims: true, labels: true, clear: true, levels: true, cl: true, prot: false });
        delete dr.egrid; delete dr.tl;
        dr.sheet = DS.sheetFor('iso', dr.sheet);
        fixScale(dr);
      }, { keys: LAYOUT_KEYS });
    });
    const ok = h('button', { type: 'button', class: 'btn-primary', text: '✓ Done', onclick: closeIt });
    dlg = h('div', { class: 'sdb-dlg sdb-ds', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sdbDsTitle', tabindex: '-1' },
      h('div', { class: 'sdb-dlg-head' }, h('h2', { id: 'sdbDsTitle', text: 'Drawing style' }), nameEl, close),
      h('div', { class: 'sdb-ds-body' },
        h('div', { class: 'sdb-ds-view' },
          h('div', { class: 'sdb-ds-bar' }, kindSel),
          wholeBox,
          h('div', { class: 'sdb-ds-bar' }, h('span', { class: 'sdb-ds-lab', text: 'Closer' }), spotBar),
          detailBox, capEl),
        form),
      h('div', { class: 'sdb-ds-foot' },
        h('span', { class: 'sdb-ds-note', text: 'Every sheet of this design, and its exports, draw in this style. Changes are kept as you make them.' }),
        reset, ok));
    overlay = h('div', { class: 'sdb-overlay', id: 'sdbDrawStyle', hidden: true, 'data-no-persist': '', 'data-no-abbr': '' }, dlg);
    overlay.addEventListener('mousedown', e => { if (e.target === overlay) closeIt(); });
    overlay.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (isOpen()) queue(); }).observe(wholeBox.parentNode);
  }

  function onKey(e) {
    // (an open dropdown takes its own Escape first)
    if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); closeIt(); return; }
    if (e.key !== 'Tab') return;
    const f = [...dlg.querySelectorAll('button, input, select, [tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const a = f[0], b = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); }
    else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
  }

  /* ---- The form ---- */
  const part = (title, ...rows) => h('div', { class: 'fg-sub sdb-part' }, h('div', { class: 'sdb-part-title', text: title }), ...rows);
  const tagged = (k, row) => { row.dataset.k = k; return row; };
  // A choice of the style. def: what it follows when not set (the standard's or the language's);
  // a value set apart from it shows ↺, which puts it back to follow again.
  function choice(k, label, o = {}) {
    const s = st(), opts = (o.opts || DS.CHOICES[k]).map(([v, t]) => [String(v), t]);
    const follows = o.follows;   // the key's own default follows something (the standard, the language)
    const def = o.def != null ? String(o.def) : null;
    const row = select({
      label, value: String(s[k]), opts, tip: o.tip, tipOpts: o.tipOpts, sub: o.sub,
      def, custom: follows ? w()[k] !== undefined : false,
      onChange: v => change(o.what || ('Change ' + label.toLowerCase()), o.set ? dr => o.set(dr, v) : dr => {
        const val = v == null ? null : (k === 'tsize' || k === 'lw') ? +v : v;
        if (val == null || (follows && String(val) === def) || (!follows && String(val) === String(o.base != null ? o.base : ''))) delete dr[k];
        else dr[k] = val;
      }, { keys: [k] }),
    });
    return tagged(k, row);
  }
  // A thing the sheet shows: on unless the key says false (or, with on1, off unless true)
  function shows(k, label, tip, on1) {
    const v = on1 ? w()[k] === true : w()[k] !== false;
    return tagged(k, toggle({ label, value: v, tip, onChange: x => change(label + (x ? ' on' : ' off'), dr => {
      if (on1) { if (x) dr[k] = true; else if (k === 'prot') dr[k] = false; else delete dr[k]; }
      else if (k === 'egrid' || DS.SHOW_KEYS.includes(k)) { if (x) delete dr[k]; else dr[k] = false; }
      else dr[k] = x;
    }, { keys: [k], form: false }) }));
  }

  function templatesRow() {
    const match = DS.matchTemplate(w());
    const grid = h('div', { class: 'sdb-ds-tpls', role: 'group', 'aria-label': 'Templates' });
    for (const t of DS.TEMPLATES) {
      const on = !!match && match.id === t.id;
      const tst = DS.styleOf({ draw: Object.assign({}, t.style) });
      grid.appendChild(h('button', { type: 'button', class: 'sdb-ds-tpl' + (on ? ' on' : ''), 'data-tpl': t.id, 'aria-pressed': on ? 'true' : 'false', title: t.desc,
        onclick: () => change('Template ' + t.name, dr => { const nw = DS.withTemplate(dr, t.id); for (const k of Object.keys(dr)) delete dr[k]; Object.assign(dr, nw); fixScale(dr); }) },
        h('span', { class: 'sdb-ds-thumb', html: specimen(tst) }),
        h('span', { class: 'sdb-ds-tpl-name', text: t.name }),
        h('span', { class: 'sdb-ds-tpl-desc', text: t.desc }),
        t.id === DS.DEFAULT_TEMPLATE ? h('span', { class: 'sdb-ds-tpl-tag', text: 'Default' }) : null));
    }
    return grid;
  }

  function sheetRows() {
    const s = st(), dr = w(), ansi = s.family === 'ansi';
    const opts = [['auto', ansi ? 'Auto, ANSI D or E' : 'Auto, A1 or A0']];
    for (const k of Object.keys(SHEETS)) {
      const [a, b] = SHEETS[k], isA = k[0] === 'A';
      opts.push([k, isA ? k + ', ' + a + ' × ' + b + ' mm' : 'ANSI ' + k + ', ' + Math.round(a / 25.4) + ' × ' + Math.round(b / 25.4) + ' in']);
    }
    const scales = DS.scalesFor(s);
    const sOpts = [['0', 'Auto, the largest that fits']].concat(scales.map(v => [String(v), DS.scaleText(v, s)]));
    if (dr.scale > 0 && !scales.includes(dr.scale)) sOpts.push([String(dr.scale), '1:' + dr.scale]);
    return [
      tagged('sheet', select({ label: 'Sheet', value: dr.sheet, opts, tip: ansi ? 'Auto takes ANSI D, or E when D would draw the plan smaller than 1" = 40\'-0" or a section smaller than 1" = 20\'-0".' : 'Auto takes A1, or A0 when A1 would draw the plan smaller than 1:500 or a section smaller than 1:250.', onChange: v => change('Change the sheet', d => { d.sheet = v; }, { keys: ['sheet'] }) })),
      tagged('scale', select({ label: 'Scale', value: String(dr.scale || 0), opts: sOpts, tip: 'Of the plan. Sections and elevations take the largest scale that fits. The sample here always takes the largest scale that fits.', onChange: v => change('Change the scale', d => { d.scale = +v; }, { keys: ['scale'] }) })),
    ];
  }

  // After a change of units, the scale moves to the nearest of the new set (or stays on Auto)
  function fixScale(dr) {
    if (!(dr.scale > 0)) return;
    const list = DS.scalesFor(DS.styleOf({ draw: dr }));
    if (list.includes(dr.scale)) return;
    dr.scale = list.reduce((a, b) => Math.abs(Math.log(b / dr.scale)) < Math.abs(Math.log(a / dr.scale)) ? b : a);
  }

  function colourGrid() {
    const s = st();
    const cells = DS.COLOR_KEYS.map(k => {
      const [label, tipWords] = COLOR_WORDS[k];
      const pick = h('input', { type: 'color', class: 'sdb-ds-pick', value: s.col[k].toLowerCase(), 'aria-label': label });
      const hex = h('input', { type: 'text', class: 'txt-input sdb-ds-hex', value: s.col[k], spellcheck: 'false', maxlength: '7', 'aria-label': label + ' (hex code)' });
      const set = c => change('Change the colour of ' + label.toLowerCase(), dr => { dr.pal = 'custom'; dr.col = Object.assign({}, DS.styleOf({ draw: dr }).col, { [k]: c }); }, { merge: 'col:' + k, form: false });
      pick.addEventListener('input', () => { hex.value = pick.value.toUpperCase(); set(hex.value); });
      pick.addEventListener('change', () => renderForm());
      hex.addEventListener('input', () => { const c = DS.hexColor(hex.value); hex.classList.toggle('sdb-invalid', !c); if (c) { pick.value = c.toLowerCase(); set(c); } });
      hex.addEventListener('blur', () => { const c = DS.hexColor(hex.value); hex.value = c || pick.value.toUpperCase(); hex.classList.remove('sdb-invalid'); renderForm(); });
      return h('div', { class: 'sdb-ds-colcell', 'data-k': 'col:' + k },
        h('span', { class: 'sdb-tw' }, h('span', { class: 'field-label', text: label }), h('span', { class: 'tip-icon', 'data-tip': tipWords, tabindex: '0', role: 'img', 'aria-label': 'About this field' }, '?')),
        h('div', { class: 'sdb-ds-color' }, pick, hex));
    });
    return h('div', { class: 'field-row sdb-ds-colgrid' }, ...cells);
  }

  function renderForm() {
    if (!form) return;
    const s = st(), dr = w(), S = DS.STANDARDS[s.std];
    const scroll = form.scrollTop;
    const a = document.activeElement;
    const had = a && form.contains(a) ? (a.closest('[data-k]') || {}).dataset : null;
    const hadTpl = a && a.dataset && a.dataset.tpl;
    form.textContent = '';
    const imp = s.units === 'imperial';
    const palOpts = Object.entries(DS.PALETTES).map(([k, p]) => [k, p.name]).concat(s.pal === 'custom' ? [['custom', 'Your own colours']] : []);
    const langDec = s.lang === 'id' ? ',' : '.', langDate = s.lang === 'en-US' ? 'mdy' : 'dmon';
    form.append(
      group('Start from a template', templatesRow()),
      group('Standard',
        choice('std', 'Drawing standard', {
          what: 'Change the standard', sub: S.text,
          // The standard applies whole: details set apart from the old one follow the new one
          set: (d, v) => { for (const k of DS.STD_KEYS) delete d[k]; if (v === 'iso') delete d.std; else d.std = v; d.sheet = DS.sheetFor(v, d.sheet); },
        }),
        part('Details (each follows the standard until you set it)', ...STD_DETAIL.map(([k, label]) => choice(k, label, { follows: true, def: S[k] })))),
      group('Sheet', ...sheetRows(), shows('sheetOn', 'Frame and title block')),
      group('Words and figures',
        choice('lang', 'Language of the drawings', { base: 'en-AU', tip: 'The words printed on the sheets: notes, labels, tables and the title block’s headings. What you type (names, the title) prints as you type it.' }),
        choice('units', 'Units', { base: 'metric', set: (d, v) => { if (v === 'metric') delete d.units; else d.units = v; fixScale(d); }, tip: 'Imperial writes lengths and levels in feet and inches, and the scales in the US engineer’s and architect’s series. The design itself stays in metres.' }),
        imp ? null : choice('dimu', 'Dimensions in', { follows: true, def: S.dimu }),
        choice('dec', 'Decimal marker', { follows: true, def: langDec, tip: 'Follows the language until you set it: a comma in Bahasa Indonesia, a point in English.' }),
        choice('date', 'Date', { follows: true, def: langDate, tip: 'The date in the title block and the revision rows. Follows the language until you set it.' }),
        choice('phases', 'Phase names', { base: 'L', tip: 'Written beside the busbars and conductors a section cuts.' })),
      group('Lettering',
        choice('font', 'Font', { base: 'iso', opts: Object.entries(DS.FONTS).map(([k, f]) => [k, f.name]), tip: 'A computer without the font uses the next in its list (Arial at the end). A DXF keeps the CAD program’s own text style.' }),
        choice('case', 'Letters', { base: 'upper' }),
        choice('tsize', 'Text size', { base: 1 })),
      group('Lines and colours',
        choice('lw', 'Line weight', { base: 1, tip: 'Every printed line, thicker or thinner by the same share.' }),
        tagged('pal', select({ label: 'Colours', value: s.pal, opts: palOpts, tip: 'Or set each colour below.', onChange: v => change('Change the colours', d => { delete d.col; if (v === 'std' || v === 'custom') delete d.pal; else d.pal = v; if (v === 'custom') { d.pal = 'custom'; d.col = Object.assign({}, s.col); } }) })),
        colourGrid(),
        choice('screen', 'On screen', { base: 'theme', tip: 'The drawing in the editor. Exports always take the sheet’s own colours.' })),
      group('What the sheets show',
        part('Around the drawing',
          shows('zones', 'Grid references in the border'),
          shows('north', 'North point', 'On the plan.'),
          shows('sbar', 'Scale bars'),
          shows('legend', 'Legend')),
        part('Beside the drawing',
          shows('notes', 'Notes'),
          shows('ctab', 'Clearance table'),
          shows('etab', 'Equipment table', 'And the symbols key on the single line diagram.'),
          shows('kplan', 'Key plan', 'On a section or an elevation: where it is on the plan.'),
          shows('refs', 'Reference drawings'),
          shows('revs', 'Revision rows', 'The rows of revisions over the title block.')),
        part('In the drawing',
          shows('dims', 'Dimensions'),
          shows('labels', 'Labels'),
          shows('egrid', 'Earth grid', 'The copper mesh on the plan and its line in the sections and elevations. Off, it is still sized and checked (Checks, Schedule), only not drawn.')),
        part('Plan',
          shows('cl', 'Bay centre lines'),
          shows('tl', 'Transmission lines outside the fence', 'The first tower or pole of every line and cable that leaves the site, with the slack span, the shield wires where there are any, or the buried cable to it. On the plan and in 3D.', true)),
        part('Sections',
          shows('levels', 'Height chain and levels', 'The heights up the right of a section or an elevation, and their level marks. Shown with the dimensions.'),
          shows('clear', 'Clearance line (H)', 'The dash-dot line at H, the least height of live parts over access ways.')),
        part('Single line diagram',
          shows('prot', 'Protection and metering', 'The protection relays, metering and their current and voltage transformer circuits.', true))));
    form.scrollTop = scroll;
    if (had && had.k) { const el = form.querySelector('[data-k="' + had.k + '"] select, [data-k="' + had.k + '"] input'); if (el) el.focus({ preventScroll: true }); }
    else if (hadTpl) { const el = form.querySelector('[data-tpl="' + hadTpl + '"]'); if (el) el.focus({ preventScroll: true }); }
    else if (a && !document.body.contains(a)) dlg.focus({ preventScroll: true });
  }

  /* A template's card: a dimension, a level, the phase names and a date in its look */
  function specimen(s) {
    const c = s.col, ink = c.ink, soft = DS.mix(c.paper, c.ink, 0.62), y = 22, x0 = 14, x1 = 106;
    const t = (x, yy, str, size, anchor, fill) => '<text x="' + x + '" y="' + yy + '" font-size="' + size + '" text-anchor="' + (anchor || 'middle') + '" fill="' + (fill || ink) + '">' + esc(str) + '</text>';
    const say = v => DS.say(v, s);
    const end = (x, dir) => {
      if (s.term === 'tick') return '<line x1="' + (x - 3) + '" y1="' + (y + 3) + '" x2="' + (x + 3) + '" y2="' + (y - 3) + '" stroke="' + ink + '" stroke-width="1"/>';
      if (s.term === 'dot') return '<circle cx="' + x + '" cy="' + y + '" r="1.6" fill="' + ink + '"/>';
      const l = 7, hw = s.term === 'narrow' ? 1.2 : 2;
      const p = x + ',' + y + ' ' + (x + dir * l) + ',' + (y - hw) + ' ' + (x + dir * l) + ',' + (y + hw);
      return s.term === 'open' ? '<polyline points="' + (x + dir * l) + ',' + (y - 2.4) + ' ' + x + ',' + y + ' ' + (x + dir * l) + ',' + (y + 2.4) + '" fill="none" stroke="' + ink + '" stroke-width=".8"/>' : '<polygon points="' + p + '" fill="' + ink + '"/>';
    };
    const ph = { L: ['L1', 'L2', 'L3'], RWB: ['R', 'W', 'B'], RST: ['R', 'S', 'T'], ABC: ['A', 'B', 'C'] }[s.phases];
    const wgt = DS.pen(0.5, s) * 2;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 62" font-family="' + esc(s.fontCss) + '" style="font-family:' + esc(s.fontCss) + '">' +
      '<rect x="0" y="0" width="120" height="62" fill="' + c.paper + '"/>' +
      '<line x1="' + x0 + '" y1="' + (y - 7) + '" x2="' + x0 + '" y2="' + (y + 4) + '" stroke="' + soft + '" stroke-width=".6"/><line x1="' + x1 + '" y1="' + (y - 7) + '" x2="' + x1 + '" y2="' + (y + 4) + '" stroke="' + soft + '" stroke-width=".6"/>' +
      '<line x1="' + x0 + '" y1="' + y + '" x2="' + x1 + '" y2="' + y + '" stroke="' + ink + '" stroke-width=".6"/>' + end(x0, 1) + end(x1, -1) +
      t(60, y - 3, say(DS.len(12.5, s)), 8.5) +
      ph.map((p, i) => '<line x1="' + (18 + i * 14) + '" y1="34" x2="' + (18 + i * 14) + '" y2="52" stroke="' + c.cond + '" stroke-width="' + wgt + '"/>' + t(18 + i * 14, 59, p, 6)).join('') +
      '<path d="M66 42 l4 0 l-2 3.4 z" fill="' + ink + '"/>' + t(73, 45, say(DS.level(8.5, s)), 6.5, 'start') +
      t(66, 56, say(DS.scaleText(s.units === 'imperial' ? 240 : 500, s)), 6, 'start', soft) +
      '</svg>';
  }

  /* ---- The preview ---- */
  function sample() {
    if (!demo) {
      const g = generate({ title: 'Sample substation', kv: 66, scheme: 'sbb', lines: 1, cables: 0, txs: 1, mva: 30, lv: 11, lvMode: 'none', spares: 0, roads: false, trenches: false, building: false, masts: false });
      demo = { base: normalise(g), scenes: new Map() };
    }
    const d = clone(demo.base);
    // This design's style and title block on the sample; the scale always the largest that fits
    d.draw = Object.assign({}, clone(app.d.draw), { scale: 0 });
    d.meta = Object.assign({}, d.meta, clone(app.d.meta));
    const key = (d.draw.egrid === false ? 'g0' : 'g1') + (d.draw.tl ? 't1' : 't0');
    let S = demo.scenes.get(key);
    if (!S) { S = layout(d); demo.scenes.set(key, S); }
    return { d, S };
  }
  const svgUrl = svg => { const u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); urls.push(u); return u; };
  function setSrc(img, url) {
    const old = img.dataset.url;
    img.dataset.url = url;
    img.onload = img.onerror = () => { if (old && old !== img.dataset.url) { URL.revokeObjectURL(old); urls = urls.filter(x => x !== old); } };
    img.src = url;
  }
  // The sheet at w px wide, or the part of it around (fx, fy), out to bw × bh px at px per mm
  function sized(svg, vb, wpx, hpx) {
    return svg.replace(/viewBox="[^"]*"/, 'viewBox="' + vb.map(v => Math.round(v * 100) / 100).join(' ') + '"').replace(/ width="[\d.]+mm" height="[\d.]+mm"/, ' width="' + Math.round(wpx) + '" height="' + Math.round(hpx) + '"');
  }
  function queue() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; paintPreview(); }); }
  function paintPreview() {
    if (!isOpen()) return;
    let svg;
    try {
      const { d, S } = sample();
      const v = kind === 'sld' ? 'sld' : kind === 'sec' ? (viewsOf(S, d).find(x => x.id.startsWith('sec:')) || { id: 'plan' }).id : 'plan';
      svg = draw(S, d, v, { print: true }).svg;
    } catch (e) { console.error(e); capEl.textContent = 'The sample could not be drawn: ' + (e && e.message ? e.message : e); return; }
    const m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
    const SW = +m[1], SH = +m[2];
    last = { svg, SW, SH };
    wholeBox.style.aspectRatio = SW + ' / ' + SH;
    fitWhole();
    const bw = Math.max(200, wholeBox.clientWidth || 560);
    setSrc(wholeImg, svgUrl(sized(svg, [0, 0, SW, SH], bw * 2, bw * 2 * SH / SW)));
    paintDetail();
    capEl.textContent = 'A sample substation with your title block, on ' + DS.sheetLabel(sizeOf(SW)) + ', drawn as your sheets will be. Click the sheet to look closer anywhere.';
  }
  // The whole sheet as large as the column takes with the detail's least height under it (beside
  // the form; on a narrow screen it is the column's width)
  function fitWhole() {
    const view = wholeBox.parentNode;
    if (window.matchMedia('(max-width: 860px)').matches) { wholeBox.style.width = ''; return; }
    const cs = getComputedStyle(view), px = v => parseFloat(v) || 0;
    let used = px(cs.paddingTop) + px(cs.paddingBottom) + px(cs.rowGap) * (view.children.length - 1);
    for (const c of view.children) if (c !== wholeBox) used += c === detailBox ? 200 : c.offsetHeight;
    const W = view.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight), H = view.clientHeight - used;
    wholeBox.style.width = Math.round(Math.max(240, Math.min(W, H * last.SW / last.SH))) + 'px';
  }
  const sizeOf = SW => Object.keys(SHEETS).find(k => Math.abs(SHEETS[k][0] - SW) < 1) || 'A1';
  function paintDetail() {
    if (!last) return;
    const { svg, SW, SH } = last;
    for (const b of spotBar.querySelectorAll('.seg-btn')) { const on = b.dataset.spot === spot; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    const bw = Math.max(200, detailBox.clientWidth || 560), bh = Math.max(120, detailBox.clientHeight || 240);
    // About the size it prints: 4 px a millimetre on A1, closer on a smaller sheet
    const pxmm = 4 * Math.sqrt(841 / SW), cw = bw / pxmm, ch = bh / pxmm;
    let [fx, fy] = focus || spotAt(spot || 'draw', SW, SH);
    fx = Math.max(cw / 2, Math.min(SW - cw / 2, fx));
    fy = Math.max(ch / 2, Math.min(SH - ch / 2, fy));
    setSrc(detailImg, svgUrl(sized(svg, [fx - cw / 2, fy - ch / 2, cw, ch], bw * 2, bh * 2)));
    Object.assign(marker.style, { left: ((fx - cw / 2) / SW * 100) + '%', top: ((fy - ch / 2) / SH * 100) + '%', width: (cw / SW * 100) + '%', height: (ch / SH * 100) + '%' });
  }

  /* ---- What follows every change: the name, the template marks, the preview ---- */
  function paint() {
    if (!isOpen()) return;
    painted = JSON.stringify(app.d.draw);
    nameEl.textContent = DS.styleName(app.d.draw);
    const match = DS.matchTemplate(app.d.draw);
    for (const b of form.querySelectorAll('.sdb-ds-tpl')) { const on = !!match && match.id === b.dataset.tpl; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    queue();
  }
  // After an undo, a redo or a load while open
  function sync() {
    if (!isOpen() || JSON.stringify(app.d.draw) === painted) return;
    renderForm();
    paint();
  }

  /* ---- Open and close ---- */
  function open() {
    if (!overlay) build();
    opener = document.activeElement;
    overlay.hidden = false;
    document.body.classList.add('sdb-modal-open');
    renderForm();
    paint();
    requestAnimationFrame(() => {
      const first = form.querySelector('.sdb-ds-tpl.on') || form.querySelector('.sdb-ds-tpl');
      if (first) first.focus({ preventScroll: true }); else dlg.focus();
    });
  }
  function closeIt() {
    if (!isOpen()) return;
    overlay.hidden = true;
    document.body.classList.remove('sdb-modal-open');
    for (const u of urls) URL.revokeObjectURL(u);
    urls = [];
    wholeImg.removeAttribute('src'); detailImg.removeAttribute('src');
    wholeImg.dataset.url = detailImg.dataset.url = '';
    if (app.onStyleClosed) app.onStyleClosed();
    // The Properties button was drawn again with the new style's name: focus that one
    const back = opener && document.body.contains(opener) ? opener : document.querySelector('#sdbSheets .sdb-ds-open');
    if (back) { try { back.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
    opener = null;
  }

  return { open, close: closeIt, isOpen, sync, specimen: s => specimen(s || st()) };
}

const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
