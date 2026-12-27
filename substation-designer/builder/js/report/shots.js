/* The 3D pictures of the reports: a second view of the same model, off the screen and in daylight, so
   the reader's own view, its camera and its theme are not touched. What a picture is about glows in it, and
   the rest is darkened. One is opened for a report, takes
   its pictures and is given back. */

import { createView3d, loadThree } from '../view3d.js';

const W = 1000;               // the width a picture is taken at (px, drawn at two to one)

/* A camera on the design: { take(o) → { src, w, h }, each(o, list, next), close() }, or null where three.js does not load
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
    /* o as view3d.js's shoot. crop: height over width of what is kept, from the middle. px: how wide the picture
       is made. glow: the owners to light up, with the rest of the picture darkened. from may then be several
       directions, the best first: another is taken only where that one hides much of what is lit. */
    take(o) {
      let from = o.from;
      if (o.glow && Array.isArray(from[0])) {
        // (each trial draws the whole model once more, so it ends at the first that shows most of it)
        let best = null;
        for (const f of from) {
          view.shoot({ ...o, from: f, dry: true });
          const n = light(maskOf(o.glow, 300)), part = n / (light(maskOf(o.glow, 300, true)) || 1);
          if (!best || part > best.part * 1.1) best = { f, part };
          if (part >= 0.7) break;
        }
        from = best.f;
      }
      const day = still(view.shoot({ ...o, from }), o.px || 2 * W, Math.min(o.crop || ratio, ratio));
      return o.glow ? lit(day, seenOf(o.glow, day)) : pic(day);
    },
    /* One view of the design many times over, each with other owners lit: list of their ids → their pictures.
       next: awaited after each */
    async each(o, list, next) {
      const day = still(view.shoot(o), o.px || W, Math.min(o.crop || ratio, ratio)), out = [];
      for (const ids of list) { out.push(lit(day, seenOf(ids, day))); await next(); }
      return out;
    },
  };
  // The mask of some owners, w pixels wide, on a canvas of its own
  function maskOf(ids, w, through, r = ratio) {
    const c = view.mask(ids, w, through), h = c.height * w / c.width, m = sheet(w, w * r);
    m.getContext('2d').drawImage(c, 0, c.height - h + (h - m.height) / 2, w, m.height, 0, 0, w, m.height);
    return m;
  }
  // What of these owners shows; where most of it is hidden, all of it, faint, as if seen through what stands before it
  function seenOf(ids, day) {
    const w = day.width, r = day.height / w, m = maskOf(ids, w, false, r);
    if (light(m) < light(maskOf(ids, 300, true, r)) * 0.3) { const g = m.getContext('2d'); g.globalCompositeOperation = 'lighten'; g.globalAlpha = 0.6; g.drawImage(maskOf(ids, w, true, r), 0, 0); }
    return m;
  }
}
const pic = cv => ({ src: cv.toDataURL('image/jpeg', 0.88), w: cv.width, h: cv.height });
const sheet = (w, h) => { const cv = document.createElement('canvas'); cv.width = Math.round(w); cv.height = Math.round(h); return cv; };
// The middle of a picture, as high as r says, at the width asked for
function still(c, w, r) { const cv = sheet(w, w * r), g = cv.getContext('2d'), h = c.width * r; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, (c.height - h) / 2, c.width, h, 0, 0, cv.width, cv.height); return cv; }
// How much of a mask is lit, on a copy of it 200 pixels wide
function light(c) { const cv = sheet(200, 200 * c.height / c.width), g = cv.getContext('2d'); g.drawImage(c, 0, 0, cv.width, cv.height); const D = g.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < D.length; i += 4) n += D[i]; return n / 255; }

/* The picture by day, darkened, and what the mask shows left in full light with a glow round it. */
const DARK = '#8C96AB', GLOW = '#FFC445';
function lit(day, mask) {
  const w = day.width, h = day.height, few = light(mask) < 120, G = mask.getContext('2d'), D = G.getImageData(0, 0, w, h), P = D.data;
  for (let i = 0; i < P.length; i += 4) { P[i + 3] = P[i]; P[i] = P[i + 1] = P[i + 2] = 255; }
  G.putImageData(D, 0, 0);
  const over = (src, how, paint) => { const c = sheet(w, h), g = c.getContext('2d'); g.drawImage(src, 0, 0); g.globalCompositeOperation = how; paint(g); return c; };
  const halo = over(mask, 'source-in', g => { g.fillStyle = GLOW; g.fillRect(0, 0, w, h); }), part = over(day, 'destination-in', g => g.drawImage(mask, 0, 0));
  const out = over(day, 'multiply', g => { g.fillStyle = DARK; g.fillRect(0, 0, w, h); }), g = out.getContext('2d');
  g.globalCompositeOperation = 'screen'; g.shadowColor = GLOW;
  // (a small thing gets a second round of it, so that it is found at a glance)
  const L = [[0.045, 0.8], [0.018, 0.9], [0.006, 1]];
  for (const [r, a] of few ? [...L, ...L, [0.03, 1], [0.03, 1]] : L) { g.globalAlpha = a; g.shadowBlur = w * r; g.drawImage(halo, 0, 0); }
  g.shadowColor = 'transparent'; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.drawImage(part, 0, 0);
  g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.16; g.drawImage(halo, 0, 0);
  return pic(out);
}
