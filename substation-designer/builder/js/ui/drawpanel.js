/* The Draw panel: what the designer adds to the sheets by hand (draft.js), beside the Components.
   A button starts its tool, and the pen under them is what the next thing is drawn with. What the
   sheet on screen does not take (coordinates off the plan, a level on it) is left out. */

import { MARKS, SYMBOLS, PENS, DASH_NAMES, INKS, symbolsFor, isModelView } from '../marks.js';
import { h, select, two } from './fields.js';

const I = {
  dim: 'M4 6v12M20 6v12M4 12h16M4 12l3-2M4 12l3 2M20 12l-3-2M20 12l-3 2',
  ang: 'M4 19h16M4 19 16 6M13 19a9 9 0 0 0-3-6.5',
  lvl: 'M4 16h16M8 9h8l-4 7z',
  xy: 'M12 4v16M4 12h16M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  lead: 'M4 19 11 9h9M4 19l1-4M4 19l4-2',
  cut: 'M4 12h3M10 12h4M17 12h3M4 12V6M4 6 2.5 8.5M4 6l1.5 2.5M20 12V6M20 6l-1.5 2.5M20 6l1.5 2.5',
  text: 'M5 6h14M12 6v13M9 19h6',
  line: 'M4 18 10 8l5 7 5-9',
  rect: 'M4 7h16v10H4z',
  circ: 'M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0',
  arc: 'M4 17a9 9 0 0 1 16 0',
  cloud: 'M7 17a3 3 0 0 1-1-6 4 4 0 0 1 7-2 3.5 3.5 0 0 1 5 3 2.8 2.8 0 0 1 0 5z',
};
export const markIcon = k => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (I[k] || I.line) + '"/></svg>';
export function symbolIcon(k) {
  const f = v => Math.round(v * 1000) / 1000, Y = SYMBOLS[k];
  let b = [-0.5, -0.5, 0.5, 0.5];
  if (k === 'man') b = [-0.5, 0, 0.5, 1];
  const o = Y.d.map(([t, l, shut]) => {
    if (t[0] === 'c') return '<circle cx="' + f(l[0]) + '" cy="' + f(-l[1]) + '" r="' + f(l[2]) + '"' + (t === 'cf' ? ' fill="currentColor"' : '') + '/>';
    let s = ''; for (let i = 0; i < l.length; i += 2) s += (i ? 'L' : 'M') + f(l[i]) + ' ' + f(-l[i + 1]);
    return '<path d="' + s + (shut || t === 'f' ? 'Z' : '') + '"' + (t === 'f' ? ' fill="currentColor"' : '') + '/>';
  }).join('');
  return '<svg viewBox="' + [b[0] - 0.08, -b[3] - 0.08, b[2] - b[0] + 0.16, b[3] - b[1] + 0.16].join(' ') + '" fill="none" stroke="currentColor" stroke-width="0.045" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' + o + (Y.words ? '<text x="0" y="' + f(0.16 - (Y.ty || 0)) + '" font-size="0.42" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none">' + Y.words + '</text>' : '') + '</svg>';
}
// The pen as three small choices. get, set(k, v): where it lives, the tool's next pen or a mark's own
export function penRow(get, set) {
  const inks = h('div', { class: 'sdb-inks', role: 'group', 'aria-label': 'Colour' });
  const paint = () => { for (const b of inks.children) b.setAttribute('aria-pressed', b.dataset.ink === (get('c') || 'ink') ? 'true' : 'false'); };
  for (const [k, v] of Object.entries(INKS)) inks.appendChild(h('button', { type: 'button', class: 'sdb-ink', 'data-ink': k, title: v[0], 'aria-label': v[0], style: '--ink:' + (k === 'ink' ? 'var(--sd-ink)' : v[1]), onclick: () => { set('c', k); paint(); } }));
  paint();
  return h('div', { class: 'sdb-pen' }, two(
    select({ label: 'Weight', value: String(get('w') || 0), opts: [['0', 'Usual']].concat(PENS.map(([v, l]) => [String(v), l.replace(/^.*, /, '')])), onChange: v => set('w', +v) }),
    select({ label: 'Line', value: get('t') || 'solid', opts: DASH_NAMES, onChange: v => set('t', v) })), inks);
}

export function createDrawPanel(app, host) {
  let drawn = '';
  const pen = () => app.stage.draft.pen;
  function tool(k, label, tip, opts, html, cls) {
    const T = app.stage.draft.tool, on = !!T && T.k === k && (k !== 'sym' || T.opts.sym === opts.sym) && (k !== 'dim' || (T.opts.m || '') === (opts.m || ''));
    return h('button', { type: 'button', class: 'sdb-draw-tool' + (cls ? ' ' + cls : '') + (on ? ' active' : ''), 'aria-pressed': on ? 'true' : 'false', 'data-draw': k + (opts.sym ? ':' + opts.sym : opts.m ? ':' + opts.m : ''), 'data-tip': tip, 'aria-label': label,
      onclick: () => { if (on) app.stage.draft.stop(); else app.draw(k, opts); } }, h('span', { class: 'sdb-draw-ic', html }), h('span', { class: 'sdb-draw-lab', text: label }));
  }
  const sec = (title, ...kids) => h('div', { class: 'sdb-draw-sec' }, h('div', { class: 'sdb-cat-title', text: title }), ...kids);
  function render() {
    const v = app.view === '3d' ? '3d' : app.stage.viewId();
    host.innerHTML = '';
    if (v === '3d') { host.appendChild(h('div', { class: 'sdb-pal-empty', text: 'Drawing is on the sheets: open the plan, a section or the single line diagram.' })); return; }
    const grid = (...k) => h('div', { class: 'sdb-draw-grid' }, ...k.filter(Boolean));
    const T = (k, o = {}, label = MARKS[k].name, tip = MARKS[k].tip) => MARKS[k].on(v) ? tool(k, label, tip, o, markIcon(k)) : null;
    host.append(
      sec(isModelView(v) ? 'Dimensions and notes' : 'Notes', grid(T('dim'), T('dim', { m: 'h' }, 'Horizontal', 'The distance between two points measured across the sheet only.'), T('dim', { m: 'v' }, 'Vertical', 'The distance between two points measured up the sheet only.'), T('ang'), T('lvl'), T('xy'), T('lead'))),
      v === 'plan' ? sec('Sections', grid(tool('cut', 'Section line', 'A section anywhere: two ends and the side to look towards. It gets a letter, marks on the plan and a sheet of its own.', {}, markIcon('cut')))) : '',
      sec('Shapes and text', grid(T('text'), T('line'), T('rect'), T('circ'), T('arc'), T('cloud'))),
      sec('Symbols', h('div', { class: 'sdb-draw-grid is-sym' }, ...symbolsFor(v).map(k => tool('sym', SYMBOLS[k].name, SYMBOLS[k].name + (SYMBOLS[k].m ? ', at its real size' : '') + '.', { sym: k }, symbolIcon(k), 'is-sym')))),
      sec('Pen', penRow(k => pen()[k], (k, x) => { pen()[k] = x; app.stage.draft.redraw(); })),
      sec('Background', h('p', { class: 'field-sub', text: 'A survey or a picture under the plan, locked until you unlock it: DXF, PDF, PNG, JPG or SVG.' }), h('button', { type: 'button', class: 'sdb-add', text: '+ Add a background', onclick: () => app.pickBackdrop() })));
    for (const e of host.querySelectorAll('.sdb-draw-sec')) if (!e.children.length) e.remove();
  }
  return { render, sync() { const t = app.stage.draft.tool, k = app.view + '|' + (app.view === '3d' ? '' : app.stage.viewId()) + '|' + (t ? t.k + JSON.stringify(t.opts) : ''); if (k !== drawn) { drawn = k; render(); } } };
}
