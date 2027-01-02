/* Small DOM helpers and the field rows of the panels, in the site's field markup (shared.css). */

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const k of Object.keys(attrs)) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c != null && c !== false) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
}
export const esc = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let uid = 0;
const nid = () => 'cdf' + (++uid);
/* A number as a field shows it: up to six significant figures, tiny ones as a power of ten. */
export const fmt = v => typeof v !== 'number' || !Number.isFinite(v) ? v ?? '' : v === 0 ? '0' : Math.abs(v) < 1e-4 ? v.toExponential(3).replace(/\.?0+e/, 'e') : String(+v.toPrecision(6));
export const show = (v, d = 1) => v === null || v === undefined || !Number.isFinite(v) ? '–' : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

const tip = t => t ? h('span', { class: 'tip-icon', 'data-tip': t, tabindex: '0', role: 'img', 'aria-label': 'About this field' }, '?') : null;
const labelTip = (id, cls, label, t) => h('span', { class: 'cds-tw' }, h('label', { class: cls, for: id, text: label }), tip(t));
const labelRow = (id, o, right) => h('div', { class: 'cds-lab' }, labelTip(id, 'field-label', o.label, o.tip), h('span', { class: 'cds-lab-fill' }), right || null);
const resetBtn = (o, what) => h('button', { type: 'button', class: 'btn-bare cds-reset', 'data-of': o.k, title: 'Back to ' + what, 'aria-label': 'Back to the default for ' + o.label, onclick: () => o.onChange(null) }, '↺');

// Told when a typed number is held to its limits (the app shows it): limits.say(text)
export const limits = { say: null };
const unitOf = o => o.unit ? (o.unit === '%' || o.unit === '°' ? '' : ' ') + o.unit : '';
const range = o => (o.min != null && o.max != null ? fmt(o.min) + ' to ' + fmt(o.max) : o.min != null ? fmt(o.min) + ' or more' : 'up to ' + fmt(o.max)) + unitOf(o);

/* A number with its unit. std: what the standard gives, shown grey while the field is left blank.
   live: called on every keystroke that reads as a number within the limits. */
export function num(o) {
  const id = nid(), auto = o.std !== undefined, own = auto && o.value !== null && o.value !== undefined && o.value !== '';
  const inp = h('input', { class: 'affix-input' + (o.unit ? ' has-suffix' : ''), id, type: 'number', inputmode: 'decimal', step: o.step || 'any', min: o.min, max: o.max, value: fmt(o.value), placeholder: auto ? (o.std === null ? o.none || 'Off' : fmt(o.std)) : null, 'data-k': o.k, 'data-unitless': o.unit ? null : '' });
  const read = () => { const raw = inp.value.trim(); return raw === '' ? null : Number.isFinite(+raw) ? +raw : undefined; };
  if (o.live) inp.addEventListener('input', () => { const v = read(); if (v === undefined || (v === null && !auto) || v !== null && (o.min != null && v < o.min || o.max != null && v > o.max)) return; o.live(v); });
  inp.addEventListener('change', () => {
    let v = read();
    if (v === null && auto) { o.onChange(null); return; }
    if (v === undefined || v === null) { inp.value = fmt(o.value); return; }
    const typed = v;
    if (o.int) v = Math.round(v); if (o.min != null && v < o.min) v = o.min; if (o.max != null && v > o.max) v = o.max;
    if (v !== typed) { inp.value = fmt(v); if (limits.say) limits.say(o.label + ' takes ' + range(o) + ': ' + fmt(typed) + unitOf(o) + ' was set to ' + fmt(v) + unitOf(o) + '.'); }
    o.onChange(v);
  });
  return h('div', { class: 'field-row' + (own ? ' cds-custom' : '') }, labelRow(id, o, own ? resetBtn(o, o.std === null ? 'off' : fmt(o.std) + unitOf(o)) : null),
    h('div', { class: 'affix-wrap' }, inp, o.unit ? h('span', { class: 'suffix', text: o.unit }) : null), o.sub ? h('div', { class: 'field-sub', text: o.sub }) : null);
}
export function text(o) {
  const id = nid(), inp = h('input', { class: 'txt-input', id, type: 'text', value: o.value ?? '', placeholder: o.placeholder || null, maxlength: o.max || 80, spellcheck: 'false', autocomplete: 'off', 'data-k': o.k });
  inp.addEventListener('change', () => o.onChange(inp.value.trim()));
  return h('div', { class: 'field-row' }, labelRow(id, o), inp, o.sub ? h('div', { class: 'field-sub', text: o.sub }) : null);
}
export function select(o) {
  const id = nid(), s = h('select', { id, 'data-k': o.k });
  for (const [v, l] of o.opts) s.appendChild(h('option', { value: String(v), text: l }));
  s.value = String(o.value); if (s.selectedIndex < 0 && o.opts.length) s.selectedIndex = 0;
  s.addEventListener('change', () => o.onChange(o.opts[s.selectedIndex][0]));
  return h('div', { class: 'field-row' }, labelRow(id, o), s, o.sub ? h('div', { class: 'field-sub', text: o.sub }) : null);
}
/* A short choice as the site's segmented control. off: the values that cannot be picked now. */
export function seg(o) {
  const id = nid(), g = h('div', { class: 'seg-group seg-fill', role: 'group', id, 'aria-label': o.label, 'data-k': o.k }, o.opts.map(([v, l, t]) => h('button', { type: 'button', class: 'seg-btn' + (String(v) === String(o.value) ? ' active' : ''), 'data-val': String(v), title: t || null, 'aria-pressed': String(v) === String(o.value) ? 'true' : 'false', disabled: !!o.off?.includes(v), text: l, onclick: () => { if (String(v) !== String(o.value)) o.onChange(v); } })));
  return h('div', { class: 'field-row' }, h('div', { class: 'cds-lab' }, h('span', { class: 'cds-tw' }, h('span', { class: 'field-label', text: o.label }), tip(o.tip))), g, o.sub ? h('div', { class: 'field-sub', text: o.sub }) : null);
}
export function toggle(o) {
  const id = nid(), inp = h('input', { type: 'checkbox', id, 'data-k': o.k }); inp.checked = !!o.value;
  inp.addEventListener('change', () => o.onChange(inp.checked));
  return h('div', { class: 'toggle-row' }, labelTip(id, 'toggle-label', o.label, o.tip), h('label', { class: 'toggle-switch' }, inp, h('span', { class: 'toggle-track' }, h('span', { class: 'toggle-knob' }))));
}
export const group = (title, ...kids) => h('div', { class: 'field-group' }, typeof title === 'string' ? h('div', { class: 'group-title', text: title }) : title, ...kids);
const folds = new Map();
export function fold(key, title, { open = false, sum = '' } = {}, ...kids) {
  const d = h('details', { class: 'field-group cds-fold' }, h('summary', { class: 'group-title' }, h('span', { text: title }), sum ? h('span', { class: 'cds-fold-sum', text: sum }) : null), ...kids);
  d.open = folds.has(key) ? folds.get(key) : open; d.addEventListener('toggle', () => folds.set(key, d.open)); return d;
}
export const cols = (n, ...kids) => h('div', { class: 'field-cols' + (n === 3 ? ' is-3' : '') }, ...kids);

export function icon(name) { const S = window.SharedIcon, t = document.createElement('template'); t.innerHTML = S && S.svg ? S.svg(name) : ''; return t.content.firstElementChild || document.createTextNode(''); }
export function iconBtn(name, label, onclick, cls) { const b = h('button', { type: 'button', class: 'btn-bare' + (name === 'trash' ? ' is-delete' : '') + (cls ? ' ' + cls : ''), title: label, 'aria-label': label, onclick }); b.appendChild(icon(name)); return b; }

/* The fields of a schema (schema.js) as rows: pairs share a line, a switch or a segmented control
   takes its own. o: { get(path), set(path, v), live(path, v), std(path), ctx } */
export function rows(fields, o) {
  const out = []; let pair = [];
  const flush = () => { if (!pair.length) return; out.push(pair.length === 1 ? pair[0] : cols(pair.length, ...pair)); pair = []; };
  for (const f of fields) {
    if (f.show && !f.show(o.ctx)) continue;
    const neg = typeof f.neg === 'function' ? f.neg(o.ctx) : f.neg, val = neg ? 0 - o.get(f.k) : o.get(f.k), label = typeof f.l === 'function' ? f.l(o.ctx) : f.l, opts = typeof f.o === 'function' ? f.o(o.ctx) : f.o, common = { k: f.k, label, value: val, tip: typeof f.tip === 'function' ? f.tip(o.ctx) : f.tip, sub: typeof f.sub === 'function' ? f.sub(o.ctx) : f.sub, onChange: v => o.set(f.k, neg && v !== null ? 0 - v : v) };
    let el;
    if (f.t === 'num') el = num({ ...common, unit: typeof f.u === 'function' ? f.u(o.ctx) : f.u, min: f.min, max: f.max, step: f.step, int: f.int, none: f.none, std: f.std ? o.std(f.k) : undefined, live: o.live ? v => o.live(f.k, neg && v !== null ? 0 - v : v) : null });
    else if (f.t === 'text') el = text(common);
    else if (f.t === 'bool') el = toggle(common);
    else if (f.t === 'seg') el = seg({ ...common, opts, off: f.off?.(o.ctx) });
    else el = select({ ...common, opts });
    if (f.w === 1 || f.t === 'bool' || f.t === 'seg' && !f.half) { flush(); out.push(el); } else { pair.push(el); if (pair.length === 2) flush(); }
  }
  flush(); return out;
}
