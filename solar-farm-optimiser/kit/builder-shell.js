/* Farm kit: the builder's frame. Elements, windows, toasts, menus, docks and undo, with no
 * knowledge of what is being built. The solar and the wind tool share it. */
export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/* Markup to its first element. */
export const make = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const fmt = (v, d = 0) => !isFinite(v) ? '–' : (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toLocaleString('en-AU', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/^-/, '−');
export const phone = () => matchMedia('(max-width: 767px)').matches;
export const debounce = (f, ms) => { let t; const g = (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; g.now = (...a) => { clearTimeout(t); f(...a); }; g.stop = () => clearTimeout(t); return g; };

/* ── Toasts ── */
export function toast(text, o = {}) {
  const box = $('.fk-toasts'), t = make(`<div class="fk-toast${o.kind ? ' fk-toast-' + o.kind : ''}"><span class="fk-toast-msg">${esc(text)}</span></div>`); if (!box) return t;
  while (box.children.length > 2) box.firstElementChild.remove();
  const end = () => { t.classList.remove('show'); setTimeout(() => t.remove(), 250); };
  if (o.action) { const b = make(`<button type="button" class="btn-secondary">${esc(o.action)}</button>`); b.onclick = () => { end(); o.run(); }; t.append(b); }
  t.append(Object.assign(make(globalThis.SharedIcon ? globalThis.SharedIcon.button('close', 'Close') : '<button type="button">✕</button>'), { onclick: end }));
  box.append(t); requestAnimationFrame(() => t.classList.add('show')); setTimeout(end, o.ms || (o.kind === 'error' ? 9000 : o.action ? 8000 : 4500)); return t;
}

/* ── Windows ── One element a window, kept in the page. Focus goes in and comes back. */
const stack = [];
export function openDialog(el, o = {}) {
  if (!el.hidden) return; el.hidden = false; const back = document.activeElement; stack.push({ el, back, o });
  if (!o.beside) document.body.classList.add('fk-modal-open');
  const d = $('.fk-dlg', el); d.focus({ preventScroll: true });
}
export function closeDialog(el) {
  const i = stack.findIndex(s => s.el === el); if (i < 0) { el.hidden = true; return; } const [s] = stack.splice(i, 1); el.hidden = true;
  if (!stack.some(q => !q.o.beside)) document.body.classList.remove('fk-modal-open');
  if (s.back && document.contains(s.back)) s.back.focus({ preventScroll: true }); if (s.o.closed) s.o.closed();
}
export const topDialog = () => stack.length ? stack[stack.length - 1].el : null;
export function wireDialogs() {
  $$('.fk-overlay').forEach(el => {
    $$('[data-close]', el).forEach(b => b.addEventListener('click', () => closeDialog(el)));
    el.addEventListener('pointerdown', e => { if (e.target === el && !el.classList.contains('is-side')) closeDialog(el); });
  });
  document.addEventListener('keydown', e => {
    const s = stack[stack.length - 1]; if (!s) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeDialog(s.el); }
    if (e.key === 'Tab' && !s.o.beside) { const f = $$('button, a[href], input, select, textarea, summary, [tabindex="0"]', $('.fk-dlg', s.el)).filter(b => b.offsetParent && !b.disabled); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && (document.activeElement === a || document.activeElement === $('.fk-dlg', s.el))) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  }, true);
}

/* ── A menu under its button ── */
export function menu(btn, el) {
  const shut = () => { el.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', out, true); }, out = e => { if (!el.contains(e.target) && !btn.contains(e.target)) shut(); };
  btn.addEventListener('click', () => {
    if (!el.hidden) return shut(); el.hidden = false; btn.setAttribute('aria-expanded', 'true');
    const r = btn.getBoundingClientRect(), p = el.offsetParent.getBoundingClientRect(); el.style.left = Math.max(8, Math.min(p.width - el.offsetWidth - 8, r.right - p.left - el.offsetWidth)) + 'px'; el.style.top = r.bottom - p.top + 10 + 'px';
    document.addEventListener('pointerdown', out, true); const f = $('button:not(:disabled)', el); if (f) f.focus({ preventScroll: true });
  });
  el.addEventListener('keydown', e => { const f = $$('button:not(:disabled)', el), i = f.indexOf(document.activeElement); if (e.key === 'Escape') { e.stopPropagation(); shut(); btn.focus(); } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); f[(i + (e.key === 'ArrowDown' ? 1 : f.length - 1)) % f.length].focus(); } });
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.closest('.share-host')) shut(); });
  return { shut };
}

/* ── Docks ── Folded by the chevron, moved by the head, a bottom sheet on a phone. */
export function dock(el) {
  const fold = $('.fk-dock-fold', el), head = $('.fk-dock-head', el);
  const set = shut => { el.classList.toggle('is-folded', shut); fold.setAttribute('aria-expanded', String(!shut)); const t = shut ? 'Open this panel' : 'Fold this panel'; fold.title = t; fold.setAttribute('aria-label', t); };
  fold.addEventListener('click', () => set(!el.classList.contains('is-folded')));
  let g = null;
  head.addEventListener('pointerdown', e => { if (phone() || e.button || e.target.closest('button')) return; const r = el.getBoundingClientRect(), p = el.offsetParent.getBoundingClientRect(); g = { x: e.clientX - r.left, y: e.clientY - r.top, p, w: r.width }; head.setPointerCapture(e.pointerId); });
  head.addEventListener('pointermove', e => { if (!g) return; const x = Math.max(4, Math.min(g.p.width - g.w - 4, e.clientX - g.p.left - g.x)), y = Math.max(4, Math.min(g.p.height - 60, e.clientY - g.p.top - g.y)); el.classList.add('is-free', 'is-dragging'); el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.setProperty('--fk-free-top', y + 'px'); });
  const up = () => { g = null; el.classList.remove('is-dragging'); }; head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up);
  // Back in its place when the window is too small for where it was left.
  addEventListener('resize', () => { if (el.classList.contains('is-free')) { const r = el.getBoundingClientRect(); if (r.right > innerWidth || r.top > innerHeight - 60 || phone()) { el.classList.remove('is-free'); el.style.left = el.style.top = ''; } } });
  return { fold: set, get folded() { return el.classList.contains('is-folded'); } };
}
export function tabs(root, attr, change) {
  const list = $$(`[data-${attr}]`, root);
  const set = k => { for (const b of list) { const on = b.dataset[attr] === k; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; const p = document.getElementById(b.getAttribute('aria-controls')); if (p) { p.classList.toggle('active', on); if (!p.classList.contains('ctrl-panel')) p.hidden = !on; } } if (change) change(k); };
  list.forEach((b, i) => { b.addEventListener('click', () => set(b.dataset[attr])); b.addEventListener('keydown', e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const n = list[(i + d + list.length) % list.length]; set(n.dataset[attr]); n.focus(); } }); });
  return set;
}

/* ── Undo ── Every step is the whole design as text; what is heavy stays out of it. */
export class Undo {
  constructor(take, put, changed) { this.take = take; this.put = put; this.changed = changed || (() => {}); this.back = []; this.fore = []; this.now = null; }
  reset() { this.back = []; this.fore = []; this.now = this.take(); this.changed(this); }
  /* Called after a change. A run of changes with one tag (typing, nudging) is one step. */
  mark(tag) { const s = this.take(); if (s === this.now) return false; if (!(tag && tag === this.tag && Date.now() - this.t < 1500)) { this.back.push(this.now); if (this.back.length > 120) this.back.shift(); } this.tag = tag; this.t = Date.now(); this.now = s; this.fore = []; this.changed(this); return true; }
  step(from, to) { if (!from.length) return false; to.push(this.now); this.now = from.pop(); this.tag = null; this.put(this.now); this.now = this.take(); this.changed(this); return true; }
  undo() { return this.step(this.back, this.fore); }
  redo() { return this.step(this.fore, this.back); }
}
export function download(name, data, type) {
  const b = data instanceof Blob ? data : new Blob([data], { type: type || 'text/plain' }), a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000);
}
export function pickFile(accept) {
  return new Promise(ok => { const i = make(`<input type="file" accept="${accept}" hidden data-no-persist>`); i.addEventListener('change', () => { ok(i.files[0] || null); i.remove(); }); i.addEventListener('cancel', () => { ok(null); i.remove(); }); document.body.append(i); i.click(); });
}
