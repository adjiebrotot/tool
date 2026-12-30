/* Farm kit: one canvas for the map, the plan and the ground, in metres on the site's plane.
 *
 *   const m = new SiteMap(host, { draw(ctx, map), down, move, up, hover, dbl, moved });
 *   m.fit(box, pad)   m.zoom(f)   m.to(x, y) → screen   m.at(px, py) → plane   m.paint()
 *
 * x is east and y north. Whatever draws sees CSS pixels, with y down, and calls m.to() for a
 * place; m.k is pixels a metre. OpenStreetMap's tiles are laid under everything by tiles(). */
import { $ } from './builder-shell.js';
const C = 40075016.686, D = Math.PI / 180, TILE = 'https://tile.openstreetmap.org/';
export const cssInk = (() => { const memo = new Map(); let mode = null; return n => { const m = document.body.className; if (m !== mode) { memo.clear(); mode = m; } if (!memo.has(n)) { const p = document.createElement('i'); p.style.color = `var(${n})`; p.hidden = true; document.body.append(p); const c = getComputedStyle(p).color, v = document.createElement('canvas').getContext('2d'); v.fillStyle = '#000'; v.fillStyle = c; memo.set(n, /^color\(|^oklab|^lab/.test(c) ? flat(c) : c); p.remove(); } return memo.get(n); }; })();
function flat(c) { const v = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }); v.fillStyle = c; v.fillRect(0, 0, 1, 1); const d = v.getImageData(0, 0, 1, 1).data; return `rgba(${d[0]}, ${d[1]}, ${d[2]}, ${(d[3] / 255).toFixed(3)})`; }
export const alpha = (c, a) => { const m = /(\d+(?:\.\d+)?)[ ,]+(\d+(?:\.\d+)?)[ ,]+(\d+(?:\.\d+)?)/.exec(c); return m ? `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${a})` : c; };
export const isDark = () => !document.body.classList.contains('light');

export class SiteMap {
  constructor(host, on) {
    this.host = host; this.on = on; this.cv = document.createElement('canvas'); host.append(this.cv); this.c = this.cv.getContext('2d'); this.x = 0; this.y = 0; this.k = 0.2; this.min = 0.002; this.max = 60; this.kept = new Map(); this.hat = new Map(); this.pads = [0, 0, 0, 0]; this.dirty = false; this.keys = new Map(); this.w = 1; this.h = 1;
    new ResizeObserver(() => this.size()).observe(host); this.size(); this.wire();
  }
  size() { const w = this.host.clientWidth, h = this.host.clientHeight, r = Math.min(2.5, devicePixelRatio || 1); if (!w || !h) return; const first = this.w <= 1; this.r = r; this.w = w; this.h = h; this.cv.width = Math.round(w * r); this.cv.height = Math.round(h * r); if (first && this.want) this.fit(...this.want); this.paint(true); }
  /* The middle of the room the panels leave. */
  mid() { const [t, r, b, l] = this.pads; return [(l + this.w - r) / 2, (t + this.h - b) / 2]; }
  to(x, y) { const m = this.mid(); return [m[0] + (x - this.x) * this.k, m[1] - (y - this.y) * this.k]; }
  at(px, py) { const m = this.mid(); return [this.x + (px - m[0]) / this.k, this.y - (py - m[1]) / this.k]; }
  view() { const a = this.at(0, this.h), b = this.at(this.w, 0); return [a[0], a[1], b[0], b[1]]; }
  fit(b, pad = 28) { this.want = [b, pad]; if (this.w <= 1) return; const [t, r, q, l] = this.pads, w = Math.max(60, this.w - l - r - 2 * pad), h = Math.max(60, this.h - t - q - 2 * pad); this.k = Math.max(this.min, Math.min(this.max, Math.min(w / Math.max(1, b[2] - b[0]), h / Math.max(1, b[3] - b[1])))); this.x = (b[0] + b[2]) / 2; this.y = (b[1] + b[3]) / 2; this.changed(); }
  zoom(f, px, py) { if (px == null) [px, py] = this.mid(); const a = this.at(px, py); this.k = Math.max(this.min, Math.min(this.max, this.k * f)); const b = this.at(px, py); this.x += a[0] - b[0]; this.y += a[1] - b[1]; this.changed(); }
  pan(dx, dy) { this.x -= dx / this.k; this.y += dy / this.k; this.changed(); }
  changed() { this.want = null; if (this.on.moved) this.on.moved(this); this.paint(); }
  paint(now) { if (now) { this.dirty = false; this.draw(); return; } if (this.dirty) return; this.dirty = true; requestAnimationFrame(() => { if (!this.dirty) return; this.dirty = false; this.draw(); }); }
  draw() { const c = this.c; c.setTransform(this.r, 0, 0, this.r, 0, 0); c.clearRect(0, 0, this.w, this.h); if (!this.hidden) this.on.draw(c, this); }
  /* The scale a drawing of this size would be at, on a screen of 96 dots an inch. */
  scale() { return 96 / 0.0254 / this.k; }

  /* ── Pointer ── A press the tool does not take pans; two fingers zoom. */
  wire() {
    const h = this.host, pts = new Map(), p = e => { const r = h.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; let mode = null, last = null, moved = false, pinch = 0;
    h.addEventListener('pointerdown', e => {
      if (e.button > 1) return; const q = p(e); pts.set(e.pointerId, q); h.setPointerCapture(e.pointerId); h.focus({ preventScroll: true }); moved = false;
      if (pts.size === 2) { if (mode === 'tool' && this.on.cancel) this.on.cancel(); mode = 'pinch'; const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); last = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return; }
      this.start = q; mode = e.button === 1 || this.space ? 'pan' : this.on.down && this.on.down(q, this.at(...q), e) ? 'tool' : 'pan'; last = q; if (mode === 'pan') h.classList.add('is-panning');
    });
    h.addEventListener('pointermove', e => {
      const q = p(e); if (!pts.has(e.pointerId)) { if (this.on.hover) this.on.hover(q, this.at(...q), e); return; } pts.set(e.pointerId, q);
      if (mode === 'pinch' && pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; this.pan(m[0] - last[0], m[1] - last[1]); this.zoom(d / (pinch || d), ...m); pinch = d; last = m; return; }
      if (!moved && Math.hypot(q[0] - this.start[0], q[1] - this.start[1]) < (e.pointerType === 'touch' ? 7 : 3)) return; moved = true;
      if (mode === 'pan') this.pan(q[0] - last[0], q[1] - last[1]); else if (mode === 'tool' && this.on.move) this.on.move(q, this.at(...q), e); last = q;
    });
    const end = e => { if (!pts.has(e.pointerId)) return; const q = p(e); pts.delete(e.pointerId); if (mode === 'pinch') { mode = pts.size ? 'over' : null; return; } h.classList.remove('is-panning'); const m = mode; mode = null; if (e.type === 'pointercancel') { if (this.on.cancel) this.on.cancel(); return; } if (m === 'tool' || m === 'pan') { if (this.on.up) this.on.up(q, this.at(...q), e, moved, m); } };
    h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end); h.addEventListener('pointerleave', e => { if (!pts.size && this.on.leave) this.on.leave(e); });
    h.addEventListener('dblclick', e => { const q = p(e); if (this.on.dbl) this.on.dbl(q, this.at(...q), e); });
    h.addEventListener('wheel', e => { e.preventDefault(); const q = p(e), d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY; this.zoom(Math.exp(-Math.max(-160, Math.min(160, d)) * (e.ctrlKey ? 0.01 : 0.0022)), ...q); }, { passive: false });
    h.addEventListener('keydown', e => { if (e.key === ' ') { this.space = true; e.preventDefault(); } }); h.addEventListener('keyup', e => { if (e.key === ' ') this.space = false; });
  }

  /* ── OpenStreetMap's tiles ── Each lies on the plane by its corners. P: the land's plane. */
  tiles(P) {
    const c = this.c, lat = P.back(this.x, this.y)[1], z = Math.max(2, Math.min(19, Math.round(Math.log2(C * Math.cos(lat * D) * this.k / 256) + (this.r > 1.4 ? 0.35 : 0.1)))), n = 2 ** z, v = this.view();
    const lx = lon => (lon + 180) / 360 * n, ly = a => (1 - Math.asinh(Math.tan(a * D)) / Math.PI) / 2 * n, q = [[v[0], v[1]], [v[2], v[1]], [v[0], v[3]], [v[2], v[3]]].map(p => P.back(...p)); if (q.some(p => !isFinite(p[0]) || Math.abs(p[1]) > 84)) return;
    const x0 = Math.floor(Math.min(...q.map(p => lx(p[0])))), x1 = Math.floor(Math.max(...q.map(p => lx(p[0])))), y0 = Math.max(0, Math.floor(Math.min(...q.map(p => ly(p[1]))))), y1 = Math.min(n - 1, Math.floor(Math.max(...q.map(p => ly(p[1]))))); if ((x1 - x0 + 1) * (y1 - y0 + 1) > 140) return;
    const at = (tx, ty) => this.to(...P.to(tx / n * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * ty / n))) / D));
    const put = (img, sx, sy, s, tx, ty) => { const a = at(tx, ty), b = at(tx + 1, ty), d = at(tx, ty + 1), e = 0.6 / 256; c.save(); c.setTransform(...[(b[0] - a[0]) / 256, (b[1] - a[1]) / 256, (d[0] - a[0]) / 256, (d[1] - a[1]) / 256, a[0], a[1]].map(m => m * this.r)); c.drawImage(img, sx, sy, s, s, 0, 0, 256 + e * 256, 256 + e * 256); c.restore(); };
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const t = this.tile(z, ((x % n) + n) % n, y); if (t) { put(t, 0, 0, 256, x, y); continue; }
      // Until it comes, the coarser tile it lies in.
      for (let u = 1; u <= 4 && z - u >= 2; u++) { const g = this.kept.get(`${z - u}/${(((x >> u) % (n >> u)) + (n >> u)) % (n >> u)}/${y >> u}/${isDark() ? 1 : 0}`); if (g && g.img) { const s = 256 / (1 << u); put(g.img, (x - ((x >> u) << u)) * s, (y - ((y >> u) << u)) * s, s, x, y); break; } }
    }
  }
  tile(z, x, y) {
    const dark = isDark(), key = `${z}/${x}/${y}/${dark ? 1 : 0}`, t = this.kept.get(key); if (t) { t.used = performance.now(); return t.img; }
    const e = { img: null, used: performance.now() }; this.kept.set(key, e); if (this.kept.size > 500) [...this.kept.entries()].sort((a, b) => a[1].used - b[1].used).slice(0, 150).forEach(([k]) => this.kept.delete(k));
    const i = new Image(); i.crossOrigin = 'anonymous'; i.referrerPolicy = 'strict-origin-when-cross-origin'; i.onload = () => { e.img = tone(i, dark); this.paint(); }; i.onerror = () => { e.bad = true; if (this.on.tileless) this.on.tileless(); }; i.src = `${TILE}${z}/${x}/${y}.png`; return null;
  }
  /* A pattern of slanting lines, for ground kept clear. */
  hatch(color, gap = 7, back = 'transparent', w = 1.2) {
    const key = [color, gap, back, w, this.r].join(); if (!this.hat.has(key)) { const s = Math.round(gap * this.r), v = Object.assign(document.createElement('canvas'), { width: s, height: s }), c = v.getContext('2d'); if (back !== 'transparent') { c.fillStyle = back; c.fillRect(0, 0, s, s); } c.strokeStyle = color; c.lineWidth = w * this.r; c.beginPath(); for (const d of [-s, 0, s]) { c.moveTo(d - 2, s + 2); c.lineTo(d + s + 2, -2); } c.stroke(); const p = this.c.createPattern(v, 'repeat'); p.setTransform(new DOMMatrix().scale(1 / this.r)); this.hat.set(key, p); }
    return this.hat.get(key);
  }
  /* A path of rings or a line, in plane metres. */
  path(rings, shut = true) { const c = this.c; c.beginPath(); for (const r of rings) { for (let i = 0; i < r.length; i++) { const p = this.to(r[i][0], r[i][1]); if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); } if (shut) c.closePath(); } }
  label(text, x, y, o = {}) {
    const c = this.c, lines = Array.isArray(text) ? text : [text], f = o.size || 12, pad = o.box ? 8 : 3, lh = f * 1.3; c.save(); c.font = `${o.weight || 700} ${f}px "DM Sans", sans-serif`; c.textAlign = 'left'; c.textBaseline = 'middle';
    const w = Math.max(...lines.map((t, i) => { if (i && o.sub) c.font = `400 ${f}px "DM Sans", sans-serif`; return c.measureText(t).width; })) + 2 * pad, h = lines.length * lh + (o.box ? 6 : 2), ax = o.align === 'left' ? 0 : o.align === 'right' ? -w : -w / 2, ay = o.v === 'top' ? 0 : o.v === 'bottom' ? -h : -h / 2, X = x + ax, Y = y + ay;
    if (o.turn) { c.translate(x, y); c.rotate(o.turn); c.translate(-x, -y); }
    if (o.box) { c.beginPath(); c.roundRect(X, Y, w, h, o.round || 7); c.fillStyle = cssInk('--fk-paper'); c.fill(); c.lineWidth = 1.4; c.strokeStyle = o.line || o.color || cssInk('--fk-ink'); c.stroke(); }
    lines.forEach((t, i) => { c.font = `${i && o.sub ? 400 : o.weight || 700} ${f}px "DM Sans", sans-serif`; const ty = Y + (o.box ? 3 : 1) + lh * (i + 0.5); if (!o.box && o.halo !== false) { c.lineWidth = 3.5; c.lineJoin = 'round'; c.strokeStyle = o.halo || cssInk('--fk-paper'); c.strokeText(t, X + pad, ty); } c.fillStyle = i && o.sub ? cssInk('--fk-soft') : o.color || cssInk('--fk-ink'); c.fillText(t, X + pad, ty); });
    c.restore(); return [X, Y, w, h];
  }
}
/* A light map for the day; for the night the same one, turned over and quietened. */
function tone(i, dark) {
  const v = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), c = v.getContext('2d'); c.drawImage(i, 0, 0, 256, 256);
  if (dark) { c.globalCompositeOperation = 'difference'; c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 256); c.globalCompositeOperation = 'color'; c.fillStyle = '#5c6f95'; c.fillRect(0, 0, 256, 256); c.globalCompositeOperation = 'multiply'; c.fillStyle = '#a9b6d2'; c.fillRect(0, 0, 256, 256); }
  else { c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(255, 255, 255, .28)'; c.fillRect(0, 0, 256, 256); }
  return v;
}
