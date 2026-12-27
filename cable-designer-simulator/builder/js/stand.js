/* The support in open air as it is drawn: what fit() of engine/support.js found, given its posts, wall, pole or
   tower down to the ground. Metres, y up, the ground at y = 0. */

import { fit, runs, arms, wallAt, sheet, armed } from './engine/support.js';

const R = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], seg = (a, b, w) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (b[1] - a[1]) / L * w / 2, y = (b[0] - a[0]) / L * w / 2; return [[a[0] - x, a[1] + y], [a[0] + x, a[1] - y], [b[0] + x, b[1] - y], [b[0] - x, b[1] + y]]; };
/* { items: [{ c: 'metal' | 'post' | 'wall', p: outline }], head: [x0, x1, y0, y1] of what is by the cables, foot: whether it
   stands on the ground }, from the back to the front, or null. */
export function standOf(d, P) {
  const F = fit(d, P); if (!F) return null; const { mount, sup } = d.scene, out = [], put = (c, ...l) => l.forEach(p => out.push({ c, p })), foot = F.y0 > 0.02, base = foot ? 0 : -1e3; let head = [F.x0, F.x1, F.y0, F.y1];
  const grow = (x0, x1, y0, y1) => { head = [Math.min(head[0], x0), Math.max(head[1], x1), Math.min(head[2], y0), Math.max(head[3], y1)]; };
  if (mount === 'free' || sheet(mount)) {
    const L = runs(F, sup.h / 1000), t = Math.max(0.0015, sup.t / 1000), low = c => mount === 'free' ? c.y0 - 0.03 : c.y0 - 0.004 - t, frames = [];
    for (const c of [...L].sort((a, b) => a.x0 - b.x0)) { const f = frames[frames.length - 1]; if (f && c.x0 < f.x1 + 0.12) { f.x1 = Math.max(f.x1, c.x1); f.l.push(c); } else frames.push({ x0: c.x0, x1: c.x1, l: [c] }); }
    for (const f of frames) {
      const bot = Math.min(...f.l.map(low)), up = Math.max(...f.l.map(low)), w = foot ? Math.min(0.16, Math.max(0.035, bot * 0.03)) : 0.035, a = f.x0 - 0.03 - w, b = f.x1 + 0.03 + w, y0 = foot ? 0 : bot - 0.3;
      put('post', R(a, a + w, y0, up + 0.05), R(b - w, b, y0, up + 0.05)); if (foot) put('post', R(a - w * 0.7, a + w * 1.7, 0, Math.min(0.02, w * 0.4)), R(b - w * 1.7, b + w * 0.7, 0, Math.min(0.02, w * 0.4)));
      const done = []; for (const c of f.l) { const y = low(c); if (done.some(z => Math.abs(z - y) < 0.02)) continue; done.push(y); put('post', R(a, b, y - Math.max(0.03, w * 0.8), y)); } grow(a, b, bot - 0.1, up + 0.05);
    }
    for (const c of L) {
      const y = low(c), top = y + c.h; grow(c.x0, c.x1, y, top); if (mount === 'free') { put('rung', R(c.x0, c.x1, c.y0 - 0.021, c.y0)); for (const [x, s] of [[c.x0, 1], [c.x1, -1]]) { const f = Math.min(0.02, c.h * 0.3); put('metal', [[x, y], [x + s * f, y], [x + s * f, y + t], [x + s * t, y + t], [x + s * t, top - t], [x + s * f, top - t], [x + s * f, top], [x, top]]); } continue; }
      if (mount === 'tray') { put('metal', [[c.x0, top], [c.x0, y], [c.x1, y], [c.x1, top], [c.x1 - t, top], [c.x1 - t, y + t], [c.x0 + t, y + t], [c.x0 + t, top]]); continue; }
      put('metal', R(c.x0, c.x0 + t, y, top), R(c.x1 - t, c.x1, y, top)); const n = Math.max(3, Math.round((c.x1 - c.x0) / 0.03)), s = (c.x1 - c.x0) / n; for (let i = 0; i < n; i++) put('metal', R(c.x0 + (i ? (i + 0.15) * s : 0), c.x0 + (i < n - 1 ? (i + 0.85) * s : n * s), y, y + t));
    }
  } else if (mount === 'wall' || mount === 'bracket') {
    // one column of cables is fixed to the wall itself; the rest lie on ledges of it, or on brackets
    const lone = mount === 'wall' && F.tiers.every(t => t.on.length === 1 && Math.abs(t.x0 - F.x0) < 0.03), x = mount === 'bracket' ? wallAt(F) : lone ? F.x0 : F.x0 - 0.12, th = Math.max(0.12, 0.05 * F.y1), top = F.y1 + 0.18, y0 = foot ? 0 : F.y0 - 0.5;
    if (mount === 'bracket') for (const b of arms(F, mount, sup.arm / 1000)) { const a = b.a, y = b.y + a / 2, t = Math.max(0.004, a / 12); put('metal', [[b.x0, y], [b.x1, y], [b.x1, y - Math.min(a, 0.02 + a * 0.25)], [b.x0, y - a]], R(b.x0, b.x0 + t * 1.6, y - a * 1.7, y + a * 0.5)); put('edge', R(b.x0, b.x1, y - t, y)); grow(b.x0, b.x1, y - a, y); }
    else if (!lone) for (const t of F.tiers) { put('wall', R(x - 0.01, t.x1 + 0.06, t.y0 - Math.min(0.1, 0.04 + 0.05 * (t.x1 - x)), t.y0)); grow(x, t.x1 + 0.06, t.y0 - 0.1, t.y0); }
    put('wall', R(x - th, x, y0, top)); grow(x - 0.1, x, F.y0 - 0.05, top - 0.08);
  } else if (armed(mount)) {
    const A = arms(F, mount, sup.arm / 1000), c = (F.x0 + F.x1) / 2, tip = A[A.length - 1], H = tip.y;
    if (mount === 'pole') { const w = Math.min(0.32, Math.max(0.16, 0.02 * H + 0.1)); put('post', foot ? [[c - w * 0.8, 0], [c + w * 0.8, 0], [c + w / 2, H + 0.25], [c - w / 2, H + 0.25]] : R(c - w / 2, c + w / 2, F.y0 - 1, H + 0.25)); }
    else {
      // four legs drawn as two, braced: wide at the ground, upright from the lowest arm on
      const w = Math.max(0.5, 0.045 * H) / 2, y1 = Math.max(base, F.y0 - 0.6), W = foot ? Math.max(w * 1.6, 0.1 * H) : w, L = foot ? 0 : F.y0 - 2, top = H + Math.max(0.5, 0.08 * H), leg = 0.05 + 0.002 * H, half = y => y >= y1 ? w : W + (w - W) * (y - L) / Math.max(1e-6, y1 - L), post = [];
      const ys = [L]; while (ys[ys.length - 1] < y1 - 0.01) { const y = ys[ys.length - 1]; ys.push(Math.min(y1, y + Math.max(0.6, 1.5 * half(y)))); } for (let y = y1; y < H - 0.01;) ys.push(y = Math.min(H, y + 2 * w));
      for (let i = 1; i < ys.length; i++) { const [p, q] = [ys[i - 1], ys[i]], a = half(p), b = half(q); if (q - p < 0.02) continue; post.push(seg([c - a, p], [c + b, q], leg * 0.45), seg([c + a, p], [c - b, q], leg * 0.45), seg([c - b, q], [c + b, q], leg * 0.45)); }
      put('post', ...post, seg([c - W, L], [c - w, y1], leg), seg([c + W, L], [c + w, y1], leg), seg([c - w, y1], [c - w, H], leg), seg([c + w, y1], [c + w, H], leg), seg([c - w, H], [c, top], leg * 0.8), seg([c + w, H], [c, top], leg * 0.8)); if (foot) put('wall', R(c - W - 0.18, c - W + 0.18, 0, 0.14), R(c + W - 0.18, c + W + 0.18, 0, 0.14));
    }
    for (const b of A) {
      const a = b.a, y = b.y, k = mount === 'tower' ? Math.max(0.25, 0.3 * (b.x1 - c)) : 0; if (k) put('post', seg([c, y + a / 2 + k], [b.x0 + a / 2, y], a * 0.5), seg([c, y + a / 2 + k], [b.x1 - a / 2, y], a * 0.5)); put('metal', R(b.x0, b.x1, y - a / 2, y + a / 2)); put('edge', R(b.x0, b.x1, y + a / 2 - a / 12, y + a / 2)); grow(b.x0, b.x1, b.t.y0 - 0.1, y + a / 2 + (k || 0.1));
      for (const g of b.t.on) { const x = (g.x0 + g.x1) / 2, r = Math.max(0.006, Math.min(0.012, (g.x1 - g.x0) * 0.12)), s = (g.x1 - g.x0) / 2 + r; put('hang', R(x - r / 2, x + r / 2, g.y1 + r, y - a / 2), R(x - s * 0.6, x + s * 0.6, g.y1, g.y1 + r)); }
    }
  }
  return { items: out, head, foot, wall: mount === 'wall' };
}
/* A frame [left, top, right, bottom], depth down, opened to hold the support, and the ground too where the cables stay
   at least `least` px wide. scale(frame): the px a metre it gets. */
export function withStand(b, d, P, scale, least = 13) {
  const s = standOf(d, P); if (!s) return b; const [x0, x1, y0, y1] = s.head, near = [Math.min(b[0], x0), Math.min(b[1], -y1), Math.max(b[2], x1), Math.max(b[3], -y0)]; if (!s.foot) return near;
  const all = [...near]; all[3] = Math.max(all[3], 0.06 * Math.max(1, y1)); for (const { p } of s.items) for (const [x, y] of p) if (y > -1e-9) { all[0] = Math.min(all[0], x); all[2] = Math.max(all[2], x); all[1] = Math.min(all[1], -y); } return scale(all) * Math.max(...P.map(k => k.De)) >= least ? all : near;
}
