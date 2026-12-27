/* The 3D pictures of the reports: a second view of the same model, off the screen and in daylight, so
   the reader's own view, its camera and its theme are not touched. One is opened for a report, takes
   its pictures and is given back. */

import { createView3d, loadThree } from '../view3d.js';

const W = 1000;               // the width a picture is taken at (px, drawn at two to one)
const INK = '#1F2A3D', ACCENT = '#0052CC';

/* A camera on the design: { take(o) → { src, w, h, marks }, close() }, or null where three.js does not load
   (the report is then written without its 3D pictures). ratio: height over width. */
export async function camera(app, ratio = 0.56) {
  try { await loadThree(); } catch (e) { return null; }
  const host = document.createElement('div'), msg = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + W + 'px;height:' + Math.round(W * ratio) + 'px;pointer-events:none;';
  document.body.appendChild(host);
  const own = { S: app.S, d: app.d, rev: 1, sel: null, multi: [], insets: null, nameOf: app.nameOf, select() {}, selOwners: () => [] };
  let view = null;
  const close = () => { try { if (view) view.dispose(); } catch (e) { console.error(e); } host.remove(); };
  try {
    view = createView3d(own, host, msg, true);
    if (!await view.show()) { close(); return null; }
  } catch (e) { console.error(e); close(); return null; }   // (no WebGL here)
  return {
    close,
    /* o as view3d.js's shoot, with marks as [{ n, at: [x, y, z] }]: each is a numbered badge standing off
       its point on a short line. crop: height over width of what is kept, from the middle. */
    take(o) {
      const shot = view.shoot({ ...o, marks: (o.marks || []).map(m => m.at) }), k = shot.canvas.width / shot.w;
      const cv = document.createElement('canvas'), g = cv.getContext('2d');
      cv.width = shot.canvas.width; cv.height = shot.canvas.height;
      g.drawImage(shot.canvas, 0, 0);
      const marks = badges((o.marks || []).map((m, i) => ({ n: m.n, ...shot.at[i] })).filter(m => m.seen), shot.w, shot.h);
      g.scale(k, k);
      for (const m of marks) {
        g.lineCap = 'round';
        for (const [c, lw] of [['rgba(255,255,255,.85)', 4], [INK, 1.6]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(m.bx, m.by); g.lineTo(m.x, m.y); g.stroke(); }
        g.fillStyle = INK; g.beginPath(); g.arc(m.x, m.y, 3.2, 0, 7); g.fill();
      }
      for (const m of marks) {
        g.fillStyle = ACCENT; g.strokeStyle = '#FFFFFF'; g.lineWidth = 2.4;
        g.beginPath(); g.arc(m.bx, m.by, R, 0, 7); g.fill(); g.stroke();
        g.fillStyle = '#FFFFFF'; g.font = '700 16px "DM Sans", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(m.n), m.bx, m.by + 0.8);
      }
      let out = cv, h = shot.h;
      if (o.crop && o.crop < ratio) { h = Math.round(shot.w * o.crop); out = document.createElement('canvas'); out.width = cv.width; out.height = Math.round(h * k); out.getContext('2d').drawImage(cv, 0, -Math.round((cv.height - out.height) / 2)); }
      return { src: out.toDataURL('image/jpeg', 0.88), w: shot.w, h, shown: marks.map(m => m.n) };
    },
  };
}

/* Where each badge stands: over its point, then pushed apart until none covers another or a point. */
const R = 14;
function badges(marks, w, h) {
  const B = marks.map(m => ({ ...m, bx: m.x, by: Math.max(R + 4, m.y - 46) }));
  const keep = b => { b.bx = Math.max(R + 4, Math.min(w - R - 4, b.bx)); b.by = Math.max(R + 4, Math.min(h - R - 4, b.by)); };
  for (let it = 0; it < 120; it++) {
    let moved = false;
    for (let i = 0; i < B.length; i++) {
      for (let j = 0; j < B.length; j++) {
        if (j !== i) {
          const a = B[i], b = B[j], dx = b.bx - a.bx || (j - i) * 0.1, dy = (b.by - a.by) * 0.8, D = Math.hypot(dx, dy), need = 2 * R + 6;
          if (D < need) { const p = (need - D) / 2 / D; a.bx -= dx * p; b.bx += dx * p; a.by -= dy * p; b.by += dy * p; keep(a); keep(b); moved = true; }
        }
        // (and off the points themselves, so a line is always seen to start from its badge)
        const a = B[i], q = B[j], dx = a.bx - q.x || 0.1, dy = a.by - q.y, D = Math.hypot(dx, dy), need = R + 9;
        if (D < need) { const p = (need - D) / D; a.bx += dx * p; a.by += dy * p; keep(a); moved = true; }
      }
    }
    if (!moved) break;
  }
  return B;
}
