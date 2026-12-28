/* The picture under the plan (underlay.js), on the page: opened from a file, drawn below the plan's
   lines, dragged into place, and brought to scale by two points of it that are a known way apart. */

import { h, num, toggle, group, two } from './fields.js';
import { keep, picture, underSvg, scaled, levelled, carried } from '../underlay.js';

const SVGNS = 'http://www.w3.org/2000/svg', MOST = 1.2e6;   // (characters: the page's memory holds about 5 million)
const R2 = v => Math.round(v * 100) / 100;
export const isPicture = f => /^image\/(png|jpeg|webp|svg\+xml|gif|bmp)$/.test(f.type) || /\.(png|jpe?g|webp|svg|gif|bmp)$/i.test(f.name);

/* app, host: the stage's box; toModel, toPaper of a place on the screen; map(), svg() what is drawn;
   stopTools() ends the stage's other tools */
export function createUnderlay(app, { host, toModel, map, svg, stopTools }) {
  // mode: 'measure' or 'drag', a tool of the plan; press: the pointer it holds down, where on the
  // site and the picture as it lay; live: the picture while it is dragged
  let mode = null, press = null, shown = '', live = null, replay = false;
  // The marks, each kept with the picture as it lay then, so that they stay on it through any change
  // or undo of its place; key: the picture they and the tool belong to
  let picks = [], key = null;
  const plan = () => { const m = map(); return m && m.kind === 'plan' ? m : null; };
  const spots = () => picks.map(k => carried(k.p, k.u, live || app.d.under));
  function off() {
    mode = null; press = null; live = null;
    if (picks.length < 2) picks = [];
    host.classList.remove('is-tracing');
  }
  // Another picture, or none (an undo, Clear, another design): its marks and the tool go with it
  function sync() {
    const k = app.d.under ? app.d.under.key : null;
    if (k === key) return;
    key = k; picks = [];
    if (mode) off();
  }
  function stop() { if (!mode) return; off(); draw(); app.renderPanel(); }

  // Below the plan's lines, over the paper
  function draw() {
    sync();
    const at = svg(), m = plan(), u = live || app.d.under;
    if (!at) return;
    let g = at.querySelector('.sd-under');
    const pic = u && m ? underSvg(u, m) : '', paper = at.querySelector('.sd-paper');
    if (!pic || !paper) { if (g) g.remove(); shown = ''; }
    else {
      if (!g) { g = document.createElementNS(SVGNS, 'g'); g.setAttribute('class', 'sd-under'); g.setAttribute('clip-path', 'url(#sdClip)'); shown = ''; }
      if (g.previousSibling !== paper) paper.after(g);
      if (pic !== shown) { g.innerHTML = pic; shown = pic; }
    }
    marks(at, m);
  }
  function marks(at, m) {
    const over = at.querySelector('.sd-overlay');
    let g = at.querySelector('.sd-under-pt');
    if (!m || !over || !picks.length) { if (g) g.remove(); return; }
    if (!g) { g = document.createElementNS(SVGNS, 'g'); g.setAttribute('class', 'sd-under-pt'); at.insertBefore(g, over); }
    const P = spots().map(p => m.toPaper(p[0], p[1])), f = v => v.toFixed(2);
    g.innerHTML = (P[1] ? '<line x1="' + f(P[0][0]) + '" y1="' + f(P[0][1]) + '" x2="' + f(P[1][0]) + '" y2="' + f(P[1][1]) + '"/>' : '') +
      P.map(p => '<path d="M' + f(p[0] - 4) + ' ' + f(p[1]) + 'h8M' + f(p[0]) + ' ' + f(p[1] - 4) + 'v8"/><circle cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="2"/>').join('');
  }
  const set = (label, fn) => app.commit(label, d => { if (d.under) d.under = fn(d.under); }, { style: true });
  function setMode(m) {
    if (mode === m) { stop(); return; }
    stopTools();
    off();
    mode = m;
    if (mode === 'measure') picks = [];
    host.classList.add('is-tracing');
    app.showPlan();
    draw();
    app.renderPanel();
  }
  // Two points of the picture, or a drag of it: taken before the stage's own pointer. What the stage
  // was given to press (another view, the middle button) is its own to the end.
  const fresh = e => { replay = true; try { host.dispatchEvent(new PointerEvent('pointerdown', e)); } finally { replay = false; } };
  host.addEventListener('pointerdown', e => {
    if (replay || !mode || e.button !== 0 || !plan() || !app.d.under) return;
    if (press) {   // a second finger: the two of them move and zoom the sheet
      const first = press.e;
      press = null;
      if (live) { live = null; draw(); }
      fresh(first);
      return;
    }
    e.preventDefault(); e.stopImmediatePropagation();
    press = { e, p: toModel(e.clientX, e.clientY), u: app.d.under };
    host.setPointerCapture(e.pointerId);
  }, true);
  host.addEventListener('pointermove', e => {
    if (!press) { if (mode && !e.buttons && plan()) e.stopImmediatePropagation(); return; }
    if (e.pointerId !== press.e.pointerId) return;
    e.stopImmediatePropagation();
    if (mode !== 'drag') return;
    const q = toModel(e.clientX, e.clientY), { p, u } = press;
    live = Object.assign({}, u, { x: R2(u.x + q[0] - p[0]), y: R2(u.y + q[1] - p[1]) });
    draw();
  }, true);
  for (const t of ['pointerup', 'pointercancel']) host.addEventListener(t, e => {
    if (!press || e.pointerId !== press.e.pointerId) return;
    e.stopImmediatePropagation();
    const { p, u } = press, to = live;
    press = null; live = null;
    if (mode === 'measure' && t === 'pointerup') {
      picks.push({ p: p.map(v => Math.round(v * 1000) / 1000), u });
      if (picks.length === 2) off();
      draw(); app.renderPanel();
    } else if (to && t === 'pointerup') set('Move the picture', () => to);
    else draw();
  }, true);
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && mode) { e.stopImmediatePropagation(); stop(); } }, true);

  // A file read in, brought down to a size the page can keep, and laid over the whole site
  async function open(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('it is not a picture this browser can read')); img.src = url; });
      const w0 = img.naturalWidth || 1600, h0 = img.naturalHeight || 1200, svgFile = /svg/i.test(file.type) || /\.svg$/i.test(file.name);
      let side = svgFile ? 3000 : Math.min(3600, Math.max(w0, h0)), data = '', W = 0, H = 0;
      for (let i = 0; i < 12; i++, side *= 0.82) {
        const k = side / Math.max(w0, h0), c = document.createElement('canvas');
        W = c.width = Math.max(1, Math.round(w0 * k)); H = c.height = Math.max(1, Math.round(h0 * k));
        const x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(img, 0, 0, W, H);
        // (WebP, or JPEG where the browser does not write it)
        data = c.toDataURL('image/webp', 0.8);
        if (!data.startsWith('data:image/webp')) data = c.toDataURL('image/jpeg', 0.8);
        if (data.length <= MOST) break;
      }
      const key = data.length <= MOST ? keep(data) : null;
      if (!key) throw new Error('it is too large');
      const s = app.d.site, was = app.d.under;
      const wide = Math.min(s.W, s.D * W / H);
      app.showPlan();
      app.commit('Put a picture under the plan', d => { d.under = { key, name: file.name.slice(0, 120), px: [W, H], x: R2(s.W / 2), y: R2(s.D / 2), w: R2(wide), rot: 0, op: was ? was.op : 0.5 }; }, { style: true });
      app.showDesign();
      app.say('To scale the picture, mark two of its points a known distance apart.');
      picks = [];
      if (mode !== 'measure') setMode('measure');
    } catch (e) {
      console.error(e);
      app.say('That picture could not be opened: ' + (e && e.message ? e.message : e) + '.', 'error');
    } finally { URL.revokeObjectURL(url); }
  }

  // Its fields, with the design's (inspector.js)
  function panel() {
    sync();
    const u = app.d.under, title = 'Picture to trace', b = (text, onclick, on, cls) => h('button', { type: 'button', class: (cls || 'btn-secondary') + (on ? ' active' : ''), 'aria-pressed': on == null ? null : on ? 'true' : 'false', text, onclick });
    if (!u) return group(title, h('p', { class: 'field-sub', text: 'A drawing or a view from above, laid to scale under the plan. It stays off the sheets.' }), h('div', { class: 'sdb-insp-actions' }, b('Open a picture', () => app.pickPicture())));
    const P = spots(), len = P.length === 2 ? Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]) : 0;
    return group(title,
      h('p', { class: 'field-sub', text: u.name + (picture(u) ? '' : ': the picture is not in this file, open it again.') }),
      toggle({ label: 'Show it', value: !u.hide, onChange: v => set(v ? 'Show the picture' : 'Hide the picture', q => { const o = Object.assign({}, q); if (v) delete o.hide; else o.hide = true; return o; }) }),
      h('div', { class: 'sdb-insp-actions' }, b('Measure two points', () => setMode('measure'), mode === 'measure'), b('Move it', () => setMode('drag'), mode === 'drag')),
      mode === 'measure' ? h('p', { class: 'field-sub', text: picks.length ? 'Now the second point.' : 'Mark the first of two points on the plan. Esc stops.' }) : null,
      len > 0 ? num({ label: 'Distance between the points', unit: 'm', value: R2(len), min: 0.01, max: 20000, step: 0.01, tip: 'Type the true distance and the picture is scaled to it.', onChange: v => { if (v > 0) set('Scale the picture', q => scaled(q, ...spots(), v)); } }) : null,
      len > 0 ? h('div', { class: 'sdb-insp-actions' }, b('Turn that line level or upright', () => set('Turn the picture', q => levelled(q, ...spots())))) : null,
      two(num({ label: 'Width', unit: 'm', value: u.w, min: 0.5, max: 20000, step: 0.1, onChange: v => { if (v) set('Size the picture', q => Object.assign({}, q, { w: v })); } }),
        num({ label: 'Turned', unit: '°', value: u.rot, min: -360, max: 360, step: 0.1, tip: 'Anticlockwise.', onChange: v => set('Turn the picture', q => Object.assign({}, q, { rot: v || 0 })) })),
      two(num({ label: 'Middle, east', unit: 'm', value: u.x, min: -1e5, max: 1e5, step: 0.1, onChange: v => set('Move the picture', q => Object.assign({}, q, { x: v || 0 })) }),
        num({ label: 'Middle, north', unit: 'm', value: u.y, min: -1e5, max: 1e5, step: 0.1, onChange: v => set('Move the picture', q => Object.assign({}, q, { y: v || 0 })) })),
      num({ label: 'Strength', unit: '%', value: Math.round(u.op * 100), min: 5, max: 100, step: 5, onChange: v => set('Fade the picture', q => Object.assign({}, q, { op: (v || 50) / 100 })) }),
      h('div', { class: 'sdb-insp-actions' }, b('Open another', () => app.pickPicture()), b('Remove', () => app.commit('Remove the picture', d => { delete d.under; }, { style: true }), null, 'btn-secondary sdb-del')));
  }
  return { draw, open, panel, stop };
}
