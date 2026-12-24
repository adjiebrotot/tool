/* Small DOM helpers and the field rows the Properties panel is built from, in the site's field
   markup (_ref/design-reference.md: .field-row, .affix-wrap, .toggle-row). */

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
  for (const c of kids.flat()) if (c != null && c !== false) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
}

let uid = 0;
const nid = () => 'sdf' + (++uid);
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = v => (typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : v);

// opts: the tip explains the selected option, and the shared tooltip adds the line that the
// others have their own (data-tip-options)
function tip(text, opts) { return text ? h('span', { class: 'tip-icon', 'data-tip': text, 'data-tip-options': opts ? '' : null, tabindex: '0', role: 'img', 'aria-label': 'About this field' }, '?') : null; }

// A label with its help icon right after its last word, on whatever line that word falls
function labelTip(id, cls, label, text, opts) {
  return h('span', { class: 'sdb-tw' }, h('label', { class: cls, for: id, text: label }), text ? tip(text, opts) : null);
}

function labelRow(id, label, extra) {
  return h('div', { class: 'sdb-lab' }, labelTip(id, 'field-label', label, extra && extra.tip, extra && extra.opts),
    h('span', { class: 'sdb-lab-fill' }), extra && extra.right ? extra.right : null);
}

// Told when a typed number is held to its limits (the app shows it): limits.say(text)
export const limits = { say: null };
const unitOf = o => (o.unit ? (o.unit === '%' || o.unit === '°' ? '' : ' ') + o.unit : '');
const range = o => (o.min != null && o.max != null ? fmt(o.min) + ' to ' + fmt(o.max) : o.min != null ? fmt(o.min) + ' or more' : 'up to ' + fmt(o.max)) + unitOf(o);

/* A number with its unit. o: { list: usual values offered as it is typed, label, value, unit, min, max, step, def (the default, shown and
   restored by ↺ when the value differs), tip, sub, onChange(v | null) } */
export function num(o) {
  const id = nid();
  const custom = o.def != null && o.custom;
  const reset = custom ? h('button', { type: 'button', class: 'btn-bare sdb-reset', title: 'Back to the default, ' + fmt(o.def) + (o.unit ? ' ' + o.unit : ''), 'aria-label': 'Back to the default for ' + o.label, onclick: () => o.onChange(null) }, '↺') : null;
  // The default goes under the box, beside the note if there is one: in the label's line it
  // squeezed a label of two fields to a line onto two lines
  const dflt = o.def != null && custom ? 'Default ' + fmt(o.def) + (o.unit ? ' ' + o.unit : '') : '';
  const inp = h('input', { class: 'affix-input' + (o.unit ? ' has-suffix' : ''), id, type: 'number', inputmode: 'decimal', step: o.step || 'any', min: o.min, max: o.max, value: fmt(o.value), list: o.list ? id + 'l' : null, 'data-unitless': o.unit ? null : '' });
  inp.addEventListener('change', () => {
    const raw = inp.value.trim();
    if (raw === '') { o.onChange(null); return; }
    let v = +raw;
    if (!isFinite(v)) { inp.value = fmt(o.value); return; }
    const typed = v;
    if (o.min != null && v < o.min) v = o.min;
    if (o.max != null && v > o.max) v = o.max;
    if (v !== typed) { inp.value = fmt(v); if (limits.say) limits.say(o.label + ' takes ' + range(o) + ': ' + fmt(typed) + unitOf(o) + ' was set to ' + fmt(v) + unitOf(o) + '.'); }
    if (v !== o.value) o.onChange(v);
  });
  return h('div', { class: 'field-row' + (custom ? ' sdb-custom' : '') },
    labelRow(id, o.label, { tip: o.tip, right: reset }),
    h('div', { class: 'affix-wrap' }, inp, o.list ? h('datalist', { id: id + 'l' }, ...o.list.map(v => h('option', { value: v }))) : null, o.unit ? h('span', { class: 'suffix', text: o.unit }) : null),
    o.sub || dflt ? h('div', { class: 'field-sub' + (dflt ? ' sdb-dflt' : ''), text: [dflt, o.sub].filter(Boolean).join('. ') }) : null);
}

export function text(o) {
  const id = nid();
  const inp = h('input', { class: 'txt-input', id, type: o.type || 'text', value: o.value == null ? '' : o.value, placeholder: o.placeholder || null, maxlength: o.max || 120, spellcheck: o.spell ? 'true' : 'false', autocomplete: 'off' });
  inp.addEventListener('change', () => o.onChange(inp.value));
  return h('div', { class: 'field-row' }, labelRow(id, o.label, { tip: o.tip }), inp, o.sub ? h('div', { class: 'field-sub', text: o.sub }) : null);
}

/* A choice. opts: [[value, label]]. tipOpts: { value: what that option does }, for options too
   many or too long for one tip: the tip then explains the selected one only. */
export function select(o) {
  const id = nid();
  const s = h('select', { id });
  for (const [v, l] of o.opts) s.appendChild(h('option', { value: String(v), text: l }));
  s.value = String(o.value);
  if (s.selectedIndex < 0 && o.opts.length) s.selectedIndex = 0;
  const optTip = () => {
    const t = o.tipOpts && o.tipOpts[s.value];
    return t ? '<strong>' + esc(s.options[s.selectedIndex].text) + ':</strong> ' + esc(t) : '';
  };
  s.addEventListener('change', () => {
    const ic = o.tipOpts && row.querySelector('.tip-icon');
    if (ic) ic.setAttribute('data-tip', optTip() || o.tip || '');
    o.onChange(s.value);
  });
  const custom = o.def != null && String(o.value) !== String(o.def) && o.custom;
  const reset = custom ? h('button', { type: 'button', class: 'btn-bare sdb-reset', title: 'Back to the default', 'aria-label': 'Back to the default for ' + o.label, onclick: () => o.onChange(null) }, '↺') : null;
  const first = o.tipOpts ? optTip() : '';
  const row = h('div', { class: 'field-row' + (custom ? ' sdb-custom' : '') }, labelRow(id, o.label, { tip: first || o.tip, opts: !!first, right: reset }), s, o.sub ? h('div', { class: 'field-sub', text: o.sub }) : null);
  return row;
}

export function toggle(o) {
  const id = nid();
  const inp = h('input', { type: 'checkbox', id });
  inp.checked = !!o.value; if (o.disabled) inp.disabled = true;
  inp.addEventListener('change', () => o.onChange(inp.checked));
  return h('div', { class: 'toggle-row' }, labelTip(id, 'toggle-label', o.label, o.tip),
    h('label', { class: 'toggle-switch' }, inp, h('span', { class: 'toggle-track' }, h('span', { class: 'toggle-knob' }))));
}

export function group(title, ...kids) {
  const t = typeof title === 'string' ? h('div', { class: 'group-title', text: title }) : title;
  return h('div', { class: 'field-group' }, t, ...kids);
}

// A group that folds, its heading saying what it holds while it is shut. Open or shut, it stays as
// the reader left it for every switchyard or bay after.
const folds = new Map();
export function fold(key, title, { open = false, sum = '' } = {}, ...kids) {
  const d = h('details', { class: 'field-group sdb-fold' }, h('summary', { class: 'group-title' }, h('span', { text: title }), sum ? h('span', { class: 'sdb-fold-sum', text: sum }) : null), ...kids);
  d.open = folds.has(key) ? folds.get(key) : open;
  d.addEventListener('toggle', () => folds.set(key, d.open));
  return d;
}

// Two or three fields on one line, one row of the form (shared.css .field-cols)
export function two(...kids) { return h('div', { class: 'field-cols' }, ...kids); }
export function three(...kids) { return h('div', { class: 'field-cols is-3' }, ...kids); }

export function icon(name) {
  const S = window.SharedIcon, t = document.createElement('template');
  t.innerHTML = S && S.svg ? S.svg(name) : '';
  return t.content.firstElementChild || document.createTextNode('');
}

// A bare icon button: title and aria-label name it (a bin deletes, ✕ closes, nothing else).
export function iconBtn(name, label, onclick, cls) {
  const b = h('button', { type: 'button', class: 'btn-bare' + (name === 'trash' ? ' is-delete' : '') + (cls ? ' ' + cls : ''), title: label, 'aria-label': label, onclick });
  b.appendChild(icon(name));
  return b;
}
