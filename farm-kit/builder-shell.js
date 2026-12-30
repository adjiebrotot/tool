/* farm-kit: the builder's shell, shared by the farm tools. What a builder needs before it knows what it
   builds: undo, docks that fold and move, tabs, toasts, windows, the Export menu, and the forms in the
   panels, which are written as strings and tied to the design by the path of each value (data-f). */

export const $ = id => document.getElementById(id);
export const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const ico = name => (window.SharedIcon ? SharedIcon.svg(name) : '');

/* ── Numbers as the tool writes them ── */
export function num(v, dp = 0) { return v == null || !isFinite(v) ? '–' : (Math.abs(v) < 0.5 * 10 ** -dp ? 0 : v).toLocaleString('en-AU', { minimumFractionDigits: dp, maximumFractionDigits: dp }).replace('-', '−'); }
export const short = (v, dp = 2) => (v == null || !isFinite(v) ? '' : String(+(+v).toFixed(dp)));
export const read = s => { const v = parseFloat(String(s).replace(/[\s,_$%]/g, '').replace('−', '-')); return isFinite(v) ? v : null; };

/* ── The design, and every step back ── */
export function history(get, set, onChange) {
  let past = [], next = [], now = JSON.stringify(get());
  const api = {
    // The design changed: one step, unless it goes on from the last one (a drag, typing in one field)
    commit(tag) { const s = JSON.stringify(get()); if (s === now) return false; if (!(tag && tag === api.tag && Date.now() - api.at < 900)) { past.push(now); if (past.length > 120) past.shift(); } next = []; now = s; api.tag = tag || null; api.at = Date.now(); onChange(); return true; },
    // What the tool worked out for itself goes with the last step, not into one of its own
    settle() { now = JSON.stringify(get()); },
    undo() { if (!past.length) return; next.push(now); now = past.pop(); api.tag = null; set(JSON.parse(now)); onChange(); },
    redo() { if (!next.length) return; past.push(now); now = next.pop(); api.tag = null; set(JSON.parse(now)); onChange(); },
    clear() { past = []; next = []; now = JSON.stringify(get()); onChange(); },
    get can() { return { undo: past.length > 0, redo: next.length > 0 }; }, tag: null, at: 0,
  };
  return api;
}

/* ── Toasts ── */
export function toast(text, kind, act) {
  const host = document.querySelector('.fk-toasts'); if (!host) return;
  while (host.children.length > 2) host.firstChild.remove();
  const t = document.createElement('div'); t.className = 'fk-toast' + (kind ? ' is-' + kind : ''); t.textContent = text;
  if (act) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary'; b.textContent = act.name; b.addEventListener('click', () => { t.remove(); act.run(); }); t.append(b); }
  host.append(t); requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 250); }, act ? 9000 : 3200 + 45 * text.length);
}

/* ── Docks: fold with the arrow, move by the head, double-click to put back ── */
export function dock(el, onChange) {
  const head = el.querySelector('.fk-dock-head'), btn = el.querySelector('.fk-fold');
  const phone = () => window.innerWidth < 768;
  function fold(on) { el.classList.toggle('is-folded', on); btn.setAttribute('aria-expanded', on ? 'false' : 'true'); if (onChange) onChange(); }
  btn.addEventListener('click', () => fold(!el.classList.contains('is-folded')));
  let from = null;
  head.addEventListener('pointerdown', e => { if (phone() || e.button || e.target.closest('button')) return; const r = el.getBoundingClientRect(); from = { x: e.clientX - r.left, y: e.clientY - r.top, moved: false }; head.setPointerCapture(e.pointerId); });
  head.addEventListener('pointermove', e => {
    if (!from) return;
    if (!from.moved && Math.hypot(e.movementX, e.movementY) < 1) return;
    from.moved = true; el.classList.add('is-free', 'is-dragging');
    const x = Math.max(4, Math.min(innerWidth - el.offsetWidth - 4, e.clientX - from.x)), y = Math.max(4, Math.min(innerHeight - 60, e.clientY - from.y));
    el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.setProperty('--fk-free', y + 'px'); if (onChange) onChange();
  });
  head.addEventListener('pointerup', () => { from = null; el.classList.remove('is-dragging'); });
  head.addEventListener('dblclick', e => { if (e.target.closest('button')) return; el.classList.remove('is-free'); el.style.left = el.style.top = ''; if (onChange) onChange(); });
  return { fold, get folded() { return el.classList.contains('is-folded'); } };
}

/* ── Tabs: [data-tab] buttons over #<prefix><tab> panels ── */
export function tabs(root, prefix, onPick) {
  const btns = [...root.querySelectorAll('.ctrl-tab[data-tab]')]; let now = null;
  function pick(k, quiet) { now = k; btns.forEach(b => { const on = b.dataset.tab === k; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); const p = $(prefix + b.dataset.tab); if (p) { p.hidden = !on; p.classList.toggle('active', on); } }); if (!quiet && onPick) onPick(k); }
  btns.forEach(b => b.addEventListener('click', () => pick(b.dataset.tab)));
  return { pick, get now() { return now; } };
}

/* ── Windows: one at a time, focus kept in, Esc closes ── */
let openDlg = null;
export function dialog({ title, sub, body, foot, width, onClose, id }) {
  closeDialog();
  const o = document.createElement('div'), back = document.activeElement; o.className = 'fk-overlay'; o.setAttribute('data-no-persist', ''); if (id) o.id = id;
  o.innerHTML = `<div class="fk-dlg" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"${width ? ` style="--w:${width}px"` : ''}><div class="fk-dlg-head"><h2>${esc(title)}</h2>${sub ? `<span>${esc(sub)}</span>` : ''}<button type="button" class="btn-bare fk-dlg-close" aria-label="Close" title="Close">${ico('close') || '✕'}</button></div><div class="fk-dlg-body">${body || ''}</div>${foot ? `<div class="fk-dlg-foot">${foot}</div>` : ''}</div>`;
  document.body.append(o); document.body.classList.add('fk-modal');
  const box = o.firstElementChild, api = { el: o, body: o.querySelector('.fk-dlg-body'), foot: o.querySelector('.fk-dlg-foot'), head: o.querySelector('.fk-dlg-head'), close };
  function close(quiet) { if (openDlg !== api) return; openDlg = null; o.remove(); document.body.classList.remove('fk-modal'); if (back && back.focus) back.focus({ preventScroll: true }); if (onClose && quiet !== true) onClose(); }
  o.querySelector('.fk-dlg-close').addEventListener('click', () => close());
  o.addEventListener('pointerdown', e => { if (e.target === o) close(); });
  o.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key !== 'Tab') return;
    const f = [...box.querySelectorAll('button,input,select,textarea,a[href]')].filter(q => !q.disabled && q.offsetParent); if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
  openDlg = api; box.focus({ preventScroll: true }); if (window.SharedIcon && SharedIcon.hydrate) SharedIcon.hydrate(o);
  return api;
}
export function closeDialog() { if (openDlg) openDlg.close(); }
export const dialogOpen = () => openDlg;

/* ── A menu under its button ── */
export function menu(btn, el, onPick) {
  function show(on) { el.hidden = !on; btn.setAttribute('aria-expanded', on); if (on) { const r = btn.getBoundingClientRect(); el.style.left = Math.max(8, Math.min(innerWidth - el.offsetWidth - 8, r.right - el.offsetWidth)) + 'px'; const f = el.querySelector('button:not(:disabled)'); if (f) f.focus({ preventScroll: true }); } }
  btn.addEventListener('click', () => show(el.hidden));
  el.addEventListener('click', e => { const b = e.target.closest('button[data-do]'); if (!b) return; show(false); onPick(b.dataset.do); });
  document.addEventListener('pointerdown', e => { if (!el.hidden && !el.contains(e.target) && !btn.contains(e.target)) show(false); });
  el.addEventListener('keydown', e => { if (e.key === 'Escape') { show(false); btn.focus(); } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const f = [...el.querySelectorAll('button:not(:disabled)')], i = f.indexOf(document.activeElement); f[(i + (e.key === 'ArrowDown' ? 1 : f.length - 1)) % f.length].focus(); } });
  return { show };
}

/* ── Fields. Each is tied to a value by its path in the design: F.num('land.road', 'Roads', { unit: 'm' }) ── */
let auto = 0;
const tip = t => (t ? ` <span class="tip-icon" tabindex="0" data-tip="${esc(t)}">?</span>` : '');
export const at = (o, path) => path.split('.').reduce((v, k) => (v == null ? undefined : v[k]), o);
export function put(o, path, v) { const p = path.split('.'), k = p.pop(); let q = o; for (const s of p) q = q[s] == null ? (q[s] = {}) : q[s]; q[k] = v; }
export function fields(get) {
  const val = f => at(get(), f);
  const lab = (id, name, t) => `<label class="field-label" for="${id}">${name}${tip(t)}</label>`;
  const F = {
    row: (...c) => `<div class="field-cols${c.length === 3 ? ' is-3' : ''}">${c.join('')}</div>`,
    // blank: what an empty field stands for, shown in it
    num(f, name, o = {}) { const id = 'f' + ++auto, v = val(f), sfx = o.unit ? Math.round(18 + 7.2 * o.unit.length) : 0; return `<div class="field-row">${lab(id, name, o.tip)}<span class="affix-wrap"${sfx > 46 ? ` style="--sfx:${sfx}px"` : ''}><input class="affix-input${o.unit ? ' has-suffix' : ''}" id="${id}" type="text" inputmode="decimal" autocomplete="off" data-f="${f}" data-t="num"${o.min != null ? ` data-min="${o.min}"` : ''}${o.max != null ? ` data-max="${o.max}"` : ''}${o.int ? ' data-int' : ''}${o.key ? ` data-key="${o.key}"` : ''} value="${v == null ? '' : esc(shown(v))}" placeholder="${esc(o.blank == null ? '' : o.blank)}">${o.unit ? `<span class="suffix">${esc(o.unit)}</span>` : ''}</span>${o.sub ? `<div class="field-sub">${o.sub}</div>` : ''}</div>`; },
    text(f, name, o = {}) { const id = 'f' + ++auto; return `<div class="field-row">${lab(id, name, o.tip)}<input class="txt-input" id="${id}" type="text" autocomplete="off" maxlength="${o.max || 80}" data-f="${f}" data-t="text" value="${esc(val(f))}" placeholder="${esc(o.blank || '')}"></div>`; },
    date(f, name) { const id = 'f' + ++auto; return `<div class="field-row">${lab(id, name)}<input class="txt-input" id="${id}" type="date" data-f="${f}" data-t="text" value="${esc(val(f))}"></div>`; },
    pick(f, name, list, o = {}) { const id = 'f' + ++auto, v = String(val(f)); return `<div class="field-row">${lab(id, name, o.tip)}<select class="sel-sm" id="${id}" data-f="${f}" data-t="${o.t || 'text'}">${list.map(q => `<option value="${esc(q[0])}"${String(q[0]) === v ? ' selected' : ''}>${esc(q[1])}</option>`).join('')}</select>${o.sub ? `<div class="field-sub">${o.sub}</div>` : ''}</div>`; },
    seg(f, name, list, o = {}) { const v = String(val(f)); return `<div class="field-row"><span class="field-label">${name}${tip(o.tip)}</span><div class="seg-group" role="group" aria-label="${esc(name)}" data-seg-fit="off">${list.map(q => `<button type="button" class="seg-btn${String(q[0]) === v ? ' active' : ''}" data-f="${f}" data-v="${esc(q[0])}" data-t="${o.t || 'text'}" aria-pressed="${String(q[0]) === v}">${q[1]}</button>`).join('')}</div>${o.sub ? `<div class="field-sub">${o.sub}</div>` : ''}</div>`; },
    on(f, name, o = {}) { const id = 'f' + ++auto; return `<div class="toggle-row"><label class="toggle-label" for="${id}">${name}${tip(o.tip)}</label>${o.note ? `<span class="fk-note-in">${o.note}</span>` : ''}<span class="toggle-switch"><input type="checkbox" id="${id}" data-f="${f}" data-t="on"${val(f) ? ' checked' : ''}><label class="toggle-track" for="${id}"><span class="toggle-knob"></span></label></span></div>`; },
    group: (title, ...c) => `<section class="field-group"><div class="group-title">${title}</div>${c.join('')}</section>`,
    kv: (k, v, small) => `<div class="fk-kv"><span>${k}</span><b>${v}${small ? ` <small>${small}</small>` : ''}</b></div>`,
    note: t => `<p class="fk-note">${t}</p>`,
    btn: (act, name, o = {}) => `<button type="button" class="${o.main ? 'btn-primary' : 'btn-secondary'}" data-act="${act}"${o.arg != null ? ` data-arg="${esc(o.arg)}"` : ''}${o.off ? ' disabled' : ''}${o.title ? ` title="${esc(o.title)}"` : ''}>${o.icon ? ico(o.icon) : o.svg || ''}${name}</button>`,
    link: (act, name, arg) => `<button type="button" class="fk-link" data-act="${act}"${arg != null ? ` data-arg="${esc(arg)}"` : ''}>${name}</button>`,
  };
  return F;
}
const shown = v => (typeof v === 'number' && Math.abs(v) >= 10000 ? v.toLocaleString('en-AU', { maximumFractionDigits: 6 }) : v);
/* Listens once on a panel's root for every field and button in it.
   onSet(path, value, element) after a field changed; onAct(name, argument, element) after a press. */
export function bind(root, get, onSet, onAct) {
  function take(el) {
    const f = el.dataset.f; let v;
    if (el.dataset.t === 'on') v = el.checked;
    else if (el.dataset.t === 'num' && el.tagName === 'INPUT') {
      v = el.value.trim() === '' ? null : read(el.value);
      if (v == null && el.value.trim() !== '') { const old = at(get(), f); el.value = old == null ? '' : shown(old); return; }
      if (v != null) { if (el.dataset.min != null) v = Math.max(+el.dataset.min, v); if (el.dataset.max != null) v = Math.min(+el.dataset.max, v); if (el.dataset.int != null) v = Math.round(v); el.value = shown(v); }
    } else { v = el.dataset.v != null ? el.dataset.v : el.value; if (el.dataset.t === 'num') v = +v; if (el.dataset.t === 'bool') v = v === 'true'; }
    const old = at(get(), f); if (old === v || (old == null && v == null)) return;
    onSet(f, v, el);
  }
  root.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.f) take(e.target); });
  root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.f && e.target.tagName === 'INPUT') e.target.blur(); });
  root.addEventListener('click', e => { const s = e.target.closest('button[data-f]'); if (s && root.contains(s)) { take(s); return; } const b = e.target.closest('[data-act]'); if (b && root.contains(b)) onAct(b.dataset.act, b.dataset.arg, b, e); });
}
/* Writes a panel anew without losing the field the reader is in, or how far down they were */
export function paint(root, html) {
  const a = document.activeElement, scroll = root.closest('.fk-panels'), top = scroll && scroll.scrollTop, mine = a && root.contains(a), key = mine && a.dataset && a.dataset.f, act = mine && a.dataset && a.dataset.act, arg = mine && a.dataset && a.dataset.arg, sv = mine && a.dataset && a.dataset.v, raw = mine && a.tagName === 'INPUT' && a.type === 'text' ? a.value : null, s0 = raw != null ? a.selectionStart : null, s1 = raw != null ? a.selectionEnd : null;
  root.innerHTML = html;
  if (scroll) scroll.scrollTop = top;
  let b = null;
  if (key) b = [...root.querySelectorAll(`[data-f="${CSS.escape(key)}"]`)].find(q => sv == null || q.dataset.v === sv);
  else if (act) b = [...root.querySelectorAll(`[data-act="${CSS.escape(act)}"]`)].find(q => q.dataset.arg === arg);
  if (b) { b.focus({ preventScroll: true }); if (raw != null && b.value != null && b.type === 'text') { if (b.dataset.f === key && raw !== b.value && document.activeElement === b) b.value = raw; try { b.setSelectionRange(s0, s1); } catch (e) { /* not a text field */ } } }
}

/* ── Files ── */
export function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob instanceof Blob ? blob : new Blob([blob], { type: 'text/plain;charset=utf-8' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
export function pickFile(accept) { return new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.addEventListener('change', () => ok(i.files[0] || null)); i.addEventListener('cancel', () => ok(null)); i.click(); }); }
export const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'wind-farm';
export const csv = rows => '\ufeff' + rows.map(r => r.map(v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n') + '\r\n';
