/* Solar Farm Site Optimiser: the map, the plan and the section, drawn on farm-kit/site-map.js's map.
 *
 *   const m = new SiteMap(host, { draw(ctx, map), down, move, up, hover, dbl, cancel, leave });
 *   m.fit(box, pad)   m.zoom(f)   m.to(x, y) → screen   m.at(px, py) → plane   m.paint()
 *
 * farm-kit pans, zooms and fetches the street tiles. Here is what the solar tool paints with: its inks,
 * hatching and words. x is east and y north; whatever draws sees CSS pixels, and m.k is pixels a metre. */
import { createMap, tileLayer, STREET } from '../../../farm-kit/site-map.js';
export const cssInk = (() => { const memo = new Map(); let mode = null; return n => { const m = document.body.className; if (m !== mode) { memo.clear(); mode = m; } if (!memo.has(n)) { const p = document.createElement('i'); p.style.color = `var(${n})`; p.hidden = true; document.body.append(p); const c = getComputedStyle(p).color, v = document.createElement('canvas').getContext('2d'); v.fillStyle = '#000'; v.fillStyle = c; memo.set(n, /^color\(|^oklab|^lab/.test(c) ? flat(c) : c); p.remove(); } return memo.get(n); }; })();
function flat(c) { const v = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }); v.fillStyle = c; v.fillRect(0, 0, 1, 1); const d = v.getImageData(0, 0, 1, 1).data; return `rgba(${d[0]}, ${d[1]}, ${d[2]}, ${(d[3] / 255).toFixed(3)})`; }
export const alpha = (c, a) => { const m = /(\d+(?:\.\d+)?)[ ,]+(\d+(?:\.\d+)?)[ ,]+(\d+(?:\.\d+)?)/.exec(c); return m ? `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${a})` : c; };
export const isDark = () => !document.body.classList.contains('light');

export class SiteMap {
  constructor(host, on) {
    this.host = host; this.on = on; this.pads = [0, 0, 0, 0]; this.hat = new Map(); let held = false;
    const m = this.m = createMap(host, {
      canvas: g => { this.c = g; if (this.want && this.w > 1) { this.fit(...this.want); this.m.draw(); } on.draw(g, this); }, svg: () => '',
      down: (e, at, q) => held = !this.space && !!on.down && !!on.down(q, at, e), cancel: () => { if (held && on.cancel) on.cancel(); held = false; }, leave: () => on.leave && on.leave(),
      move: (e, at, q, far) => { if (!e.buttons) { if (on.hover) on.hover(q, at, e); } else if (far && on.move) on.move(q, at, e); },
      up: (e, at, q, click, tool) => { held = false; if (e.button !== 2 && on.up) on.up(q, at, e, !click, tool ? 'tool' : 'pan'); }
    }), q = e => m.at(e);
    this.street = tileLayer(STREET, () => this.paint()); m.V.s = 0.2; m.size();
    host.addEventListener('dblclick', e => { if (on.dbl) on.dbl(q(e), this.at(...q(e)), e); });
    host.addEventListener('keydown', e => { if (e.key === ' ' && e.target === host) { this.space = true; e.preventDefault(); } }); host.addEventListener('keyup', e => { if (e.key === ' ') this.space = false; });
  }
  get x() { return this.m.V.x; } set x(v) { this.m.V.x = v; } get y() { return this.m.V.y; } set y(v) { this.m.V.y = v; } get k() { return this.m.V.s; } set k(v) { this.m.V.s = v; }
  get w() { return this.m.V.w; } get h() { return this.m.V.h; } get r() { return this.m.V.dpr; } get cv() { return this.m.canvas; }
  size() { this.m.size(); }
  to(x, y) { return this.m.to([x, y]); }
  at(px, py) { return this.m.from(px, py); }
  view() { const b = this.m.box(); return [b.x0, b.y0, b.x1, b.y1]; }
  /* A box in the room the panels leave. Before the page has a size, it waits. */
  fit(b, pad = 28) { this.want = this.w <= 1 ? [b, pad] : null; if (this.want) return; const [t, r, q, l] = this.pads.map(v => v + pad); this.m.fit({ x0: b[0], y0: b[1], x1: b[2], y1: b[3] }, { t, r, b: q, l }, 24); }
  zoom(f) { const [t, r, b, l] = this.pads; this.m.zoom(f, (l + this.w - r) / 2, (t + this.h - b) / 2); }
  paint(now) { if (now) this.m.drawNow(); else this.m.draw(); }
  /* The scale a drawing of this size would be at, on a screen of 96 dots an inch. */
  scale() { return this.m.scale; }
  /* The street map, light for the day; for the night the same one, turned over and quietened. P: the land's plane. */
  tiles(P) {
    const c = this.c, all = (how, ink) => { c.globalCompositeOperation = how; c.fillStyle = ink; c.fillRect(0, 0, this.w, this.h); }; c.save(); all('source-over', '#eef0ea');
    this.street.draw(c, this.m, { fwd: (lat, lon) => P.to(lon, lat), inv: (x, y) => P.back(x, y).reverse() });
    if (isDark()) { all('difference', '#fff'); all('color', '#5c6f95'); all('multiply', '#a9b6d2'); } else all('source-over', 'rgba(255, 255, 255, .28)'); c.restore();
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
