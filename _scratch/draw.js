// Draws the guide's animations frame by frame on a canvas and encodes each as a GIF.
// Loaded by _gifs.mjs into headless Chromium; not part of any page.
import { GIFEncoder, quantize, applyPalette } from '../loadflow-simulator/vendor/gifenc.js';

const W = 960, H = 540;
const THEME = {
  light: {
    bg: '#ffffff', out: '#f0f4ff', text: '#14203a', muted: '#4c5b76', border: '#dce3f0',
    route: '#1f4fd1', halo: '#ffffff', front: '#2a78d6', neg: '#d93030', negTint: '#f6c9c4', ghost: '#9aa6bb',
    ramp: ['#eef3fb', '#c4d5ef', '#8fb0e0', '#5583c9', '#2b56a3', '#14306b'],
    land: { open: '#b9c4a3', crop: '#a9cf62', forest: '#2e8b57', wetland: '#53b9ab', industrial: '#a58ad0', water: '#3c8de8',
      residential: '#ea8467', special: '#c862b2', protected: '#1e6a39', minorroad: '#9a9a9a', majorroad: '#d9a800',
      railway: '#7d5e4d', river: '#2a66cc', powerline: '#e89200', building: '#d03b3b' },
  },
  dark: {
    bg: '#162033', out: '#0f1728', text: '#eaf1ff', muted: '#a8b6cf', border: '#2c3a52',
    route: '#8dbbff', halo: '#0f1728', front: '#8dbbff', neg: '#ff6b6b', negTint: '#5a2a33', ghost: '#5d6b84',
    ramp: ['#1d2b45', '#28466f', '#336aa3', '#4f8fd0', '#86b6ee', '#d4e5ff'],
    land: { open: '#7d8a6a', crop: '#9bbd5c', forest: '#2f8f4e', wetland: '#4fb3a6', industrial: '#9a7fc4', water: '#3d8bea',
      residential: '#e07b5f', special: '#c45fae', protected: '#1f6b3a', minorroad: '#a6a6a6', majorroad: '#e3c14a',
      railway: '#8a6b5a', river: '#2f6fd6', powerline: '#f0a020', building: '#d84a4a' },
  },
};
const SANS = '"DM Sans", sans-serif', MONO = '"DM Mono", monospace';
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const money = (n) => (n >= 1e6 ? '$' + (n / 1e6).toFixed(2) + 'M' : '$' + fmt(n));
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

let D = null;
const canvas = document.createElement('canvas');
canvas.width = W; canvas.height = H;
document.body.appendChild(canvas);
const ctx = canvas.getContext('2d', { willReadFrequently: true });

/* ── The film: frames and their delays, encoded with one palette ───────────── */
function film() {
  const frames = [];
  return {
    add(ms) {
      if (window.STOP != null && frames.length >= window.STOP) throw 'stop';
      const data = ctx.getImageData(0, 0, W, H).data;
      const last = frames[frames.length - 1];
      if (last && same(last.data, data)) { last.delay += ms; return; }
      frames.push({ data: new Uint8ClampedArray(data), delay: ms });
    },
    encode() {
      // One palette for the whole film, from a sample of every frame's pixels.
      const pick = [];
      const step = Math.max(1, Math.floor(frames.length / 12));
      for (let i = 0; i < frames.length; i += step) pick.push(frames[i]);
      pick.push(frames[frames.length - 1]);
      const n = W * H / 4, sample = new Uint8ClampedArray(pick.length * n * 4);
      pick.forEach((f, k) => { for (let p = 0; p < n; p++) { const q = (p * 4 + (k & 3)) * 4; sample.set(f.data.subarray(q, q + 4), (k * n + p) * 4); } });
      const pal = quantize(sample, 255);
      const palette = pal.concat([[255, 0, 255]]);
      const enc = GIFEncoder();
      let prev = null;
      frames.forEach((f, i) => {
        const idx = applyPalette(f.data, pal);
        if (i === 0) enc.writeFrame(idx, W, H, { palette, delay: f.delay, repeat: 0 });
        else {
          const out = new Uint8Array(idx.length);
          for (let p = 0; p < idx.length; p++) out[p] = idx[p] === prev[p] ? 255 : idx[p];
          enc.writeFrame(out, W, H, { delay: f.delay, transparent: true, transparentIndex: 255, dispose: 1 });
        }
        prev = idx;
      });
      enc.finish();
      // The still: the last frame on its own, for a reader who turns motion off.
      const one = GIFEncoder();
      one.writeFrame(applyPalette(frames[frames.length - 1].data, pal), W, H, { palette: pal });
      one.finish();
      return { gif: toB64(enc.bytes()), still: toB64(one.bytes()), frames: frames.length };
    },
  };
}
function toB64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function same(a, b) { for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) return false; return true; }

/* ── Small pieces ─────────────────────────────────────────────────────────── */
function clear(th) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = th.bg; ctx.fillRect(0, 0, W, H); }
function text(s, x, y, o) {
  o = o || {};
  ctx.font = `${o.weight || 500} ${o.size || 16}px ${o.mono ? MONO : SANS}`;
  ctx.fillStyle = o.color; ctx.textAlign = o.align || 'left'; ctx.textBaseline = o.base || 'alphabetic';
  ctx.fillText(s, x, y);
  return ctx.measureText(s).width;
}
function title(th, s, step) {
  let x = 28;
  if (step) {
    ctx.fillStyle = th.route; ctx.beginPath(); ctx.arc(x + 12, 30, 12, 0, 7); ctx.fill();
    text(String(step), x + 12, 31, { size: 14, weight: 700, color: th.bg, align: 'center', base: 'middle' });
    x += 34;
  }
  text(s, x, 37, { size: 20, weight: 600, color: th.text });
}
function pin(th, x, y, label) {
  ctx.fillStyle = th.text; ctx.strokeStyle = th.bg; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fill(); ctx.stroke();
  text(label, x, y + 1, { size: 13, weight: 700, color: th.bg, align: 'center', base: 'middle' });
}
// Where north is on a Bunbury strip, which is turned so that A is on the left. Plane x runs
// east and y north; the strip's x runs along A to B and its y down, so north points along (uy, -ux).
// Drawn as a compass: a thin ring with N set in a gap on the north side, and an arrowhead inside,
// its east half filled and its west half drawn in outline.
function north(th) {
  const B = D.qs, dx = B.uy, dy = -B.ux, cx = W - 48, cy = 34, r = 19, gap = 0.44;
  const up = Math.atan2(dy, dx);
  ctx.save();
  ctx.strokeStyle = th.text; ctx.fillStyle = th.text; ctx.lineWidth = 1.6; ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.arc(cx, cy, r, up + gap, up - gap + Math.PI * 2); ctx.stroke();
  ctx.translate(cx, cy); ctx.rotate(Math.atan2(dx, -dy));
  const tip = [0, -r * 0.66], left = [-r * 0.42, r * 0.5], notch = [0, r * 0.24], right = [r * 0.42, r * 0.5];
  ctx.beginPath(); ctx.moveTo(...tip); ctx.lineTo(...right); ctx.lineTo(...notch); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 1.4; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(...tip); ctx.lineTo(...left); ctx.lineTo(...notch); ctx.closePath(); ctx.stroke();
  ctx.restore();
  text('N', cx + dx * r, cy + dy * r + 1, { size: 13, weight: 700, color: th.text, align: 'center', base: 'middle' });
}
// The A* search on a strip picture: cells not yet reached keep `base`, the newest ones show as
// the front, and the ones settled earlier take a tint of the route's colour.
function spread(th, base, tint) {
  const B = D.qs, when = unb64(B.when), seen = rgb(th.route), front = rgb(th.front), pic = new ImageData(W, B.h);
  return (k) => {
    for (let p = 0; p < W * B.h; p++) {
      const w = when[p], q = p * 4;
      let c;
      if (w === 255 || w > k) c = base.data.subarray(q, q + 3);
      else if (w === k) c = front;
      else c = mix(Array.from(base.data.subarray(q, q + 3)), seen, tint);
      pic.data[q] = c[0]; pic.data[q + 1] = c[1]; pic.data[q + 2] = c[2]; pic.data[q + 3] = 255;
    }
    ctx.putImageData(pic, 0, STRIP_Y);
  };
}
function poly(pts, color, width, halo, n) {
  n = n == null ? pts.length : n;
  if (n < 2) return;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const path = () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < n; i++) ctx.lineTo(pts[i][0], pts[i][1]); };
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = width + 3; path(); ctx.stroke(); }
  ctx.strokeStyle = color; ctx.lineWidth = width; path(); ctx.stroke();
}
// A share of a polyline, by length: the first `f` of it, ending part-way along a segment.
function partOf(pts, f) {
  const seg = []; let L = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); L += d; }
  let left = f * L; const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (left >= seg[i - 1]) { out.push(pts[i]); left -= seg[i - 1]; continue; }
    const t = seg[i - 1] ? left / seg[i - 1] : 0;
    out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]);
    break;
  }
  return out;
}
const MAXC = 3900, MINC = 940;
function costColour(th, c) {
  const t = Math.max(0, Math.min(1, Math.log(c / MINC) / Math.log(MAXC / MINC))) * (th.ramp.length - 1);
  const i = Math.min(th.ramp.length - 2, Math.floor(t));
  return mix(rgb(th.ramp[i]), rgb(th.ramp[i + 1]), t - i);
}
// What a cell shows: its land colour, or its cost (avoided land hatched).
function landRGB(th, ty) { return rgb(th.land[D.land[ty].key]); }
function costRGB(th, ty, open, px, py) {
  const pm = D.land[ty].perM;
  if (pm < 0 && !open) return ((px + py) % 7 < 2) ? rgb(th.neg) : rgb(th.negTint);
  return costColour(th, pm < 0 ? MAXC : pm);
}

/* ── 1. From a map to a grid ──────────────────────────────────────────────── */
const STRIP_Y = 66, ZOOM = 7;
function stripLayers(th) {
  const B = D.qs, n = W * B.h, type = unb64(B.type), open = unb64(B.open);
  const land = new ImageData(W, B.h), cost = new ImageData(W, B.h), out = rgb(th.out);
  for (let p = 0; p < n; p++) {
    const ty = type[p], px = p % W, py = (p - px) / W;
    const a = ty === 255 ? out : landRGB(th, ty), b = ty === 255 ? out : costRGB(th, ty, open[p], px, py);
    land.data.set([a[0], a[1], a[2], 255], p * 4); cost.data.set([b[0], b[1], b[2], 255], p * 4);
  }
  return { land, cost, type, open };
}
function inStrip(x, y) { return [x, STRIP_Y + y]; }
// Plane metres (from A) to strip pixels, as a canvas transform; `k` pixels a metre, centred on (cx, cy).
function planeTransform(k, cx, cy, mx, my) {
  const B = D.qs;
  ctx.setTransform(B.ux * k, B.uy * k, B.uy * k, -B.ux * k, cx - (B.ux * mx + B.uy * my) * k, cy - (B.uy * mx - B.ux * my) * k);
}
function drawPatch(th, mode, box, wipeX) {
  const B = D.qs, P = B.patch, pt = unb64(P.type), po = unb64(P.open), cell = B.cell;
  const k = ZOOM / cell, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  const mx = P.x + P.n * cell / 2, my = P.y + P.n * cell / 2;
  ctx.save();
  ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip();
  planeTransform(k, cx, cy, mx, my);
  for (let r = 0; r < P.n; r++) for (let c = 0; c < P.n; c++) {
    const i = r * P.n + c, ty = pt[i];
    // Which side of the wipe the cell's centre falls on, in screen pixels.
    const X = P.x + (c + 0.5) * cell, Y = P.y + (r + 0.5) * cell;
    const sx = cx + (B.ux * (X - mx) + B.uy * (Y - my)) * k;
    const useCost = mode === 'cost' || (mode === 'wipe' && sx < wipeX);
    let col;
    if (useCost) {
      const pm = D.land[ty].perM;
      col = pm < 0 && !po[i] ? mix(rgb(th.negTint), rgb(th.neg), 0.6) : costColour(th, pm < 0 ? MAXC : pm);
    } else col = landRGB(th, ty);
    ctx.fillStyle = hex(col);
    ctx.fillRect(P.x + c * cell, P.y + r * cell, cell + 0.05, cell + 0.05);
  }
  ctx.strokeStyle = th.bg; ctx.globalAlpha = 0.55; ctx.lineWidth = 1 / k;
  ctx.beginPath();
  for (let i = 0; i <= P.n; i++) {
    ctx.moveTo(P.x + i * cell, P.y); ctx.lineTo(P.x + i * cell, P.y + P.n * cell);
    ctx.moveTo(P.x, P.y + i * cell); ctx.lineTo(P.x + P.n * cell, P.y + i * cell);
  }
  ctx.stroke();
  ctx.restore();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.strokeStyle = th.text; ctx.lineWidth = 1.5; ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
}
function patchFootprint(box) {
  // The patch box, drawn on the strip at the strip's own scale.
  const B = D.qs, P = B.patch, cell = B.cell, k = ZOOM / cell, s = 1 / B.s;
  const mx = P.x + P.n * cell / 2, my = P.y + P.n * cell / 2;
  const cxs = (B.ux * mx + B.uy * my - B.x0) * s, cys = B.h / 2 + (B.uy * mx - B.ux * my) * s;
  const w = box.w / k * s, h = box.h / k * s;
  return { x: cxs - w / 2, y: STRIP_Y + cys - h / 2, w, h };
}
function legendLand(th, x, y, present) {
  let i = 0;
  present.forEach((ty) => {
    const col = i % 2, row = Math.floor(i / 2), lx = x + col * 222, ly = y + row * 24;
    ctx.fillStyle = th.land[D.land[ty].key]; ctx.fillRect(lx, ly - 11, 14, 14);
    text(D.land[ty].name, lx + 22, ly + 1, { size: 13.5, color: th.muted });
    i++;
  });
}
function legendCost(th, x, y) {
  const w = 380, h = 14;
  for (let i = 0; i < w; i++) {
    const c = MINC * Math.pow(MAXC / MINC, i / (w - 1));
    ctx.fillStyle = hex(costColour(th, c)); ctx.fillRect(x + i, y - 12, 1.2, h);
  }
  ctx.strokeStyle = th.border; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y - 11.5, w - 1, h - 1);
  [940, 1580, 2900].forEach((c, i) => {
    const px = x + (w - 1) * Math.log(c / MINC) / Math.log(MAXC / MINC);
    ctx.fillStyle = th.muted; ctx.fillRect(px, y + 2, 1, 5);
    text('$' + fmt(c), px, y + 22, { size: 13, color: th.muted, align: i ? 'center' : 'left', mono: true });
  });
  text('a metre of line', x, y + 44, { size: 13.5, color: th.muted });
  const hx = x, hy = y + 64;
  for (let i = 0; i < 14; i++) for (let j = 0; j < 14; j++) { ctx.fillStyle = ((i + j) % 7 < 2) ? th.neg : th.negTint; ctx.fillRect(hx + i, hy - 11 + j, 1, 1); }
  text('Avoided: no route may enter', hx + 22, hy + 1, { size: 13.5, color: th.muted });
}
function renderGrid(th) {
  const B = D.qs, L = stripLayers(th), F = film();
  const counts = new Map();
  for (let p = 0; p < L.type.length; p++) if (L.type[p] !== 255) counts.set(L.type[p], (counts.get(L.type[p]) || 0) + 1);
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const present = [...counts.entries()].filter(([, n]) => n / total > 0.004).sort((a, b) => b[1] - a[1]).map(([t]) => t).slice(0, 10);
  const below = STRIP_Y + B.h, box = { x: 500, y: below + 30, w: 432, h: H - below - 56 };
  const foot = patchFootprint(box);
  const frame = (mode, wipeX, titleText, step) => {
    clear(th);
    title(th, titleText, step);
    let img = mode === 'land' ? L.land : L.cost;
    if (mode === 'wipe') {
      ctx.putImageData(L.land, 0, STRIP_Y);
      ctx.putImageData(L.cost, 0, STRIP_Y, 0, 0, Math.max(0, Math.round(wipeX)), B.h);
    } else ctx.putImageData(img, 0, STRIP_Y);
    pin(th, B.a[0], STRIP_Y + B.a[1], 'A'); pin(th, B.b[0], STRIP_Y + B.b[1], 'B');
    north(th);
    // The close-up and where it sits.
    ctx.strokeStyle = th.text; ctx.lineWidth = 1.5; ctx.strokeRect(foot.x, foot.y, foot.w, foot.h);
    ctx.globalAlpha = 0.5; ctx.beginPath();
    ctx.moveTo(foot.x, foot.y + foot.h); ctx.lineTo(box.x, box.y);
    ctx.moveTo(foot.x + foot.w, foot.y + foot.h); ctx.lineTo(box.x + box.w, box.y);
    ctx.stroke(); ctx.globalAlpha = 1;
    drawPatch(th, mode, box, wipeX);
    if (mode === 'wipe') { ctx.fillStyle = th.text; ctx.fillRect(Math.round(wipeX) - 1, STRIP_Y, 2, B.h); }
    text('10 m cells', box.x + box.w, box.y + box.h + 16, { size: 12.5, color: th.muted, align: 'right' });
  };
  frame('land', 0, 'The corridor, as OpenStreetMap maps it', 1);
  legendLand(th, 28, below + 52, present);
  F.add(2600);
  for (let i = 1; i <= 16; i++) {
    const x = ease(i / 16) * W;
    frame('wipe', x, 'Each cell takes the cost of a metre on its land', 2);
    if (i < 9) legendLand(th, 28, below + 52, present); else legendCost(th, 28, below + 58);
    F.add(70);
  }
  frame('cost', W, 'Each cell takes the cost of a metre on its land', 2);
  legendCost(th, 28, below + 58);
  F.add(4200);
  return F.encode();
}

/* ── 2. The moves ─────────────────────────────────────────────────────────── */
function renderMoves(th) {
  const F = film(), N = 7, CS = 62, GX = 40, GY = 70, C = 3;
  const cx = (c) => GX + (c + 0.5) * CS, cy = (r) => GY + (N - r - 0.5) * CS; // r counts up from the bottom
  const centre = [C, C];
  const sets = D.moves;
  const LAND = (k) => D.land.findIndex((t) => t.key === k);
  // The cells round the centre: open land, a wood, a house.
  const ground = {};
  const one = sets[1].find((m) => m.dx === 2 && m.dy === 1), bad = sets[1].find((m) => m.dx === -1 && m.dy === -2);
  one.mid.forEach((p) => { ground[(C + p[0]) + ',' + (C + p[1])] = 'forest'; });
  const badMid = bad.mid[0];
  ground[(C + badMid[0]) + ',' + (C + badMid[1])] = 'residential';
  const grid = (showLand, hi) => {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const key = c + ',' + r, g = ground[key] || 'open';
      let fill = th.out;
      if (showLand) fill = g === 'residential' ? th.negTint : hex(mix(rgb(th.bg), rgb(th.land[g]), 0.55));
      if (hi && hi[key]) fill = hi[key];
      ctx.fillStyle = fill; ctx.fillRect(GX + c * CS, GY + (N - 1 - r) * CS, CS, CS);
    }
    ctx.strokeStyle = th.border; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= N; i++) { ctx.moveTo(GX + i * CS + 0.5, GY); ctx.lineTo(GX + i * CS + 0.5, GY + N * CS); ctx.moveTo(GX, GY + i * CS + 0.5); ctx.lineTo(GX + N * CS, GY + i * CS + 0.5); }
    ctx.stroke();
    ctx.fillStyle = th.text; ctx.beginPath(); ctx.arc(cx(C), cy(C), 6, 0, 7); ctx.fill();
  };
  const arrow = (m, color, w, f) => {
    f = f == null ? 1 : f;
    const x0 = cx(C), y0 = cy(C), x1 = cx(C + m.dx), y1 = cy(C + m.dy);
    const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L;
    const ex = x0 + (x1 - x0) * f, ey = y0 + (y1 - y0) * f;
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0 + ux * 8, y0 + uy * 8); ctx.lineTo(ex - ux * 4, ey - uy * 4); ctx.stroke();
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(ex, ey); ctx.lineTo(ex - ux * 11 - uy * 5.5, ey - uy * 11 + ux * 5.5); ctx.lineTo(ex - ux * 11 + uy * 5.5, ey - uy * 11 - ux * 5.5); ctx.closePath(); ctx.fill();
  };
  const TX = 520;
  const side = (big, small) => {
    text(big, TX, 170, { size: 46, weight: 600, color: th.text });
    text(small, TX, 210, { size: 18, color: th.muted });
  };
  const LBL = [['8 moves', '45° apart'], ['16 moves', '18.4° to 26.6° apart'], ['32 moves', '7.1° to 18.4° apart']];
  // Rings of moves appearing.
  for (let k = 0; k < 3; k++) {
    const prev = k ? sets[k - 1] : [], fresh = sets[k].filter((m) => !prev.some((p) => p.dx === m.dx && p.dy === m.dy));
    for (let s = 1; s <= 5; s++) {
      clear(th); title(th, 'From each cell, the route may step to a set of cells', null);
      grid(false);
      prev.forEach((m) => arrow(m, th.ghost, 2));
      fresh.forEach((m) => arrow(m, th.route, 2.5, ease(s / 5)));
      side(LBL[k][0], LBL[k][1]);
      F.add(s === 5 ? 1900 : 60);
    }
  }
  // One step and what it costs.
  const per = (k) => D.land[LAND(k)].perM;
  const hiOne = {};
  one.mid.forEach((p) => { hiOne[(C + p[0]) + ',' + (C + p[1])] = th.land.forest; });
  const lines = [
    ['Half the cell it leaves', '$' + fmt(per('open') / 2)],
    ['The two forest cells it crosses', '$' + fmt(per('forest')) + ' each'],
    ['Half the cell it reaches', '$' + fmt(per('open') / 2)],
  ];
  const len = Math.hypot(2, 1) * 10;   // 10 m cells, as in the Quick Starts
  const w = len * (per('open') / 2 + per('forest') * 2 + per('open') / 2) / 3;
  for (let s = 0; s <= 4; s++) {
    clear(th); title(th, 'A step costs its length times the land it crosses', null);
    grid(true, s ? hiOne : null);
    if (s) arrow(one, th.route, 3.5);
    text('2 across, 1 up: ' + len.toFixed(2) + ' m', TX, 112, { size: 18, weight: 600, color: th.text });
    lines.slice(0, Math.min(3, s)).forEach((l, i) => {
      text(l[0], TX, 150 + i * 30, { size: 15.5, color: th.muted });
      text(l[1], TX + 410, 150 + i * 30, { size: 15.5, color: th.text, align: 'right', mono: true });
    });
    if (s >= 4) {
      ctx.fillStyle = th.border; ctx.fillRect(TX, 244, 410, 1);
      text(len.toFixed(2) + ' m × (560 + 1,580 + 1,580 + 560) ÷ 3', TX, 274, { size: 14.5, color: th.muted, mono: true });
      text('$' + fmt(w), TX, 320, { size: 34, weight: 600, color: th.route });
      text('for the step', TX + 4 + ctx.measureText('$' + fmt(w)).width + 8, 320, { size: 16, color: th.muted });
    }
    F.add(s === 4 ? 3600 : 900);
  }
  // A step refused.
  for (let s = 0; s <= 1; s++) {
    clear(th); title(th, 'A step that crosses avoided land is not a move', null);
    grid(true);
    arrow(one, th.ghost, 2.5);
    arrow(bad, th.neg, 3.5);
    if (s) {
      const x = cx(C + badMid[0]), y = cy(C + badMid[1]);
      ctx.strokeStyle = th.neg; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 12, y - 12); ctx.lineTo(x + 12, y + 12); ctx.moveTo(x + 12, y - 12); ctx.lineTo(x - 12, y + 12); ctx.stroke();
    }
    text('1 across, 2 down', TX, 112, { size: 18, weight: 600, color: th.text });
    text('passes through a house:', TX, 150, { size: 15.5, color: th.muted });
    text('the search never takes it', TX, 176, { size: 15.5, color: th.muted });
    F.add(s ? 3200 : 500);
  }
  return F.encode();
}

/* ── 3. The search ────────────────────────────────────────────────────────── */
function renderSearch(th) {
  const B = D.qs, F = film(), L = stripLayers(th);
  // The cost picture, faded toward the background so the search shows on it.
  const base = new ImageData(W, B.h), bg = rgb(th.bg), out = rgb(th.out);
  for (let p = 0; p < W * B.h; p++) {
    const ty = L.type[p];
    const c = ty === 255 ? out : mix(Array.from(L.cost.data.subarray(p * 4, p * 4 + 3)), bg, 0.45);
    base.data.set([c[0], c[1], c[2], 255], p * 4);
  }
  const draw = spread(th, base, 0.42);
  const BX = 28, BY = STRIP_Y + B.h + 62, BW = 640;
  const bars = (settled, dij) => {
    const scale = BW / B.inside;
    ctx.fillStyle = th.out; ctx.fillRect(BX, BY, BW, 18);
    ctx.fillStyle = th.route; ctx.fillRect(BX, BY, settled * scale, 18);
    text('A*', BX, BY - 8, { size: 14, weight: 600, color: th.text });
    text(fmt(settled) + ' cells settled', BX + BW, BY - 8, { size: 14, color: th.muted, align: 'right', mono: true });
    if (dij != null) {
      ctx.fillStyle = th.out; ctx.fillRect(BX, BY + 56, BW, 18);
      ctx.fillStyle = th.ghost; ctx.fillRect(BX, BY + 56, dij * scale, 18);
      text('Dijkstra, same path', BX, BY + 48, { size: 14, weight: 600, color: th.text });
      text(fmt(dij) + ' cells settled', BX + BW, BY + 48, { size: 14, color: th.muted, align: 'right', mono: true });
    }
    text('of ' + fmt(B.inside) + ' cells in the corridor', BX, BY + 110, { size: 13.5, color: th.muted });
  };
  for (let k = 0; k < B.frames; k++) {
    clear(th); title(th, 'A* settles the cheapest cell first, leaning toward B', null);
    draw(k); north(th);
    pin(th, B.a[0], STRIP_Y + B.a[1], 'A'); pin(th, B.b[0], STRIP_Y + B.b[1], 'B');
    bars(k < B.frames - 1 ? (k + 1) * B.every : B.explored, null);
    F.add(k === 0 ? 900 : 110);
  }
  for (let s = 1; s <= 10; s++) {
    clear(th); title(th, 'B is settled: the cheapest path on the grid', null);
    draw(B.frames - 1); north(th);
    poly(partOf(B.path, ease(s / 10)).map((p) => inStrip(p[0], p[1])), th.route, 3, th.halo);
    pin(th, B.a[0], STRIP_Y + B.a[1], 'A'); pin(th, B.b[0], STRIP_Y + B.b[1], 'B');
    bars(B.explored, s === 10 ? B.dijkstra : null);
    F.add(s === 10 ? 4800 : 70);
  }
  return F.encode();
}

/* ── 4. From a grid path to angle points ──────────────────────────────────── */
function renderBends(th) {
  const G = D.bends, F = film(), CS = 16, GX = Math.round((W - G.W * CS) / 2), GY = 62;
  const at = (p) => [GX + p[0] * CS, GY + (G.H - p[1]) * CS];
  const ground = () => {
    for (let r = 0; r < G.H; r++) for (let c = 0; c < G.W; c++) {
      const ty = G.type[r * G.W + c], key = D.land[ty].key;
      ctx.fillStyle = D.land[ty].perM < 0 ? th.negTint : hex(mix(rgb(th.bg), rgb(th.land[key]), key === 'open' ? 0.45 : 0.8));
      ctx.fillRect(GX + c * CS, GY + (G.H - 1 - r) * CS, CS, CS);
    }
    ctx.strokeStyle = th.bg; ctx.globalAlpha = 0.6; ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 0; i <= G.W; i++) { ctx.moveTo(GX + i * CS + 0.5, GY); ctx.lineTo(GX + i * CS + 0.5, GY + G.H * CS); }
    for (let i = 0; i <= G.H; i++) { ctx.moveTo(GX, GY + i * CS + 0.5); ctx.lineTo(GX + G.W * CS, GY + i * CS + 0.5); }
    ctx.stroke(); ctx.globalAlpha = 1;
  };
  const gp = G.path.map(at);
  const ends = () => { pin(th, gp[0][0], gp[0][1], 'A'); pin(th, gp[gp.length - 1][0], gp[gp.length - 1][1], 'B'); };
  const corners = (alpha) => {
    ctx.globalAlpha = alpha;
    G.corners.forEach((i) => { ctx.fillStyle = th.text; ctx.beginPath(); ctx.arc(gp[i][0], gp[i][1], 4.5, 0, 7); ctx.fill(); });
    ctx.globalAlpha = 1;
  };
  const key = () => {
    const items = [['powerline', 'Existing power line'], ['forest', 'Forest'], ['minorroad', 'Road'], ['residential', 'Village (avoided)']];
    let x = GX;
    items.forEach(([k, name]) => {
      const ty = D.land.findIndex((t) => t.key === k);
      ctx.fillStyle = D.land[ty].perM < 0 ? th.negTint : hex(mix(rgb(th.bg), rgb(th.land[k]), 0.8));
      ctx.fillRect(x, GY + G.H * CS + 14, 12, 12);
      x += 18 + text(name, x + 18, GY + G.H * CS + 25, { size: 13, color: th.muted }) + 22;
    });
  };
  const rows = (upto, current, grow) => {
    const y0 = GY + G.H * CS + 58;
    G.lines.forEach((l, i) => {
      if (i > upto) return;
      const y = y0 + i * 0;
      const x = GX + i * 300;
      const on = i === current;
      ctx.strokeStyle = on ? th.route : th.ghost; ctx.lineWidth = on ? 3 : 2;
      ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 22, y - 5); ctx.stroke();
      text(l.bend ? '$' + fmt(l.bend) + ' a bend' : '$0 a bend', x + 30, y, { size: 14.5, weight: 600, color: on ? th.text : th.muted });
      text(l.bends + ' angle point' + (l.bends === 1 ? '' : 's') + ', ' + money(l.total), x + 30, y + 20, { size: 13.5, color: th.muted });
    });
  };
  // The grid path, traced.
  for (let s = 1; s <= 10; s++) {
    clear(th); title(th, 'The grid path turns at ' + G.corners.length + ' corners', null);
    ground(); key();
    poly(partOf(gp, ease(s / 10)), th.text, 2, null);
    ends();
    F.add(s === 10 ? 300 : 70);
  }
  clear(th); title(th, 'The grid path turns at ' + G.corners.length + ' corners', null);
  ground(); key(); poly(gp, th.text, 2, null); corners(1); ends();
  F.add(2200);
  // The straightened lines, one cost of a bend at a time.
  G.lines.forEach((l, i) => {
    const pts = l.pts.map(at);
    for (let s = 1; s <= 8; s++) {
      clear(th); title(th, 'Keep a corner only where it saves more than a bend costs', null);
      ground(); key();
      poly(gp, th.ghost, 1.5, null); corners(0.35);
      for (let j = 0; j < i; j++) poly(G.lines[j].pts.map(at), th.ghost, 2, null);
      poly(partOf(pts, ease(s / 8)), th.route, 3.5, th.halo);
      if (s === 8) pts.slice(1, -1).forEach((p) => { ctx.fillStyle = th.bg; ctx.strokeStyle = th.route; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(p[0], p[1], 6, 0, 7); ctx.fill(); ctx.stroke(); });
      ends();
      rows(i, i);
      F.add(s === 8 ? (i === G.lines.length - 1 ? 4200 : 2400) : 60);
    }
  });
  return F.encode();
}

/* ── 5. The worked example: Bunbury ───────────────────────────────────────── */
function renderWorked(th) {
  const B = D.qs, Wk = B.worked, F = film(), type = unb64(B.type), open = unb64(B.open);
  // The land, faded a little so the lines show on it, with avoided land hatched.
  const base = new ImageData(W, B.h), bg = rgb(th.bg), out = rgb(th.out);
  for (let p = 0; p < W * B.h; p++) {
    const ty = type[p], px = p % W, py = (p - px) / W;
    let c;
    if (ty === 255) c = out;
    else if (D.land[ty].perM < 0 && !open[p]) c = costRGB(th, ty, 0, px, py);
    else c = mix(landRGB(th, ty), bg, 0.4);
    base.data.set([c[0], c[1], c[2], 255], p * 4);
  }
  // The A* search spreading over that land, as in the search animation.
  const TINT = 0.45, draw = spread(th, base, TINT), last = B.frames - 1;
  const searched = mix(mix(landRGB(th, D.land.findIndex((t) => t.key === 'open')), bg, 0.4), rgb(th.route), TINT);
  const settled = (k) => (k < last ? (k + 1) * B.every : B.explored);
  const a = inStrip(B.a[0], B.a[1]), b = inStrip(B.b[0], B.b[1]);
  const grid = B.path.map((p) => inStrip(p[0], p[1]));
  const line = B.line.map((p) => inStrip(p[0], p[1]));
  const corners = Wk.corners.map((p) => inStrip(p[0], p[1]));
  const km = (m) => (m / 1000).toFixed(2) + ' km';
  // The tally under the strip, one row a figure, as the guide's own sums show it.
  const TX = 28, TW = 600, TY = STRIP_Y + B.h + 44, RH = 31;
  const row = (i, label, what, value, o) => {
    o = o || {};
    const y = TY + i * RH;
    if (o.total) { ctx.fillStyle = th.border; ctx.fillRect(TX, y - 21, TW, 1.5); }
    text(label, TX, y, { size: 15, weight: o.total ? 700 : 600, color: th.text });
    if (what) text(what, TX + 190, y, { size: 13.5, color: th.muted });
    text(value, TX + TW, y, { size: 15, weight: o.total ? 700 : 500, color: o.color || th.text, align: 'right', mono: true });
  };
  const key = () => {
    const x = 690, y = STRIP_Y + B.h + 44;
    ctx.setLineDash([7, 5]); poly([[x, y - 5], [x + 30, y - 5]], th.text, 2); ctx.setLineDash([]);
    text('Straight line', x + 40, y, { size: 13.5, color: th.muted });
    poly([[x, y + 26], [x + 30, y + 26]], th.neg, 4);
    text('Through avoided land', x + 40, y + 31, { size: 13.5, color: th.muted });
    ctx.fillStyle = hex(searched); ctx.fillRect(x, y + 50, 30, 14);
    text('Searched by A*', x + 40, y + 62, { size: 13.5, color: th.muted });
    poly([[x, y + 88], [x + 30, y + 88]], th.ghost, 2);
    text('Grid path', x + 40, y + 93, { size: 13.5, color: th.muted });
    poly([[x, y + 119], [x + 30, y + 119]], th.route, 3, th.halo);
    text('Route', x + 40, y + 124, { size: 13.5, color: th.muted });
    dot(x + 15, y + 150);
    text('Angle point', x + 40, y + 155, { size: 13.5, color: th.muted });
  };
  function dot(x, y) { ctx.fillStyle = th.bg; ctx.strokeStyle = th.route; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); ctx.stroke(); }
  // How far the straight line has run, in strip pixels, and the avoided runs it has passed.
  const straight = (f) => {
    const xe = a[0] + (b[0] - a[0]) * f;
    ctx.setLineDash([7, 5]); poly([a, [xe, a[1]]], th.text, 2); ctx.setLineDash([]);
    let px = 0;
    Wk.avoid.forEach(([x0, x1]) => {
      const e = Math.min(x1, xe);
      if (e <= x0) return;
      poly([[x0, a[1]], [e, a[1]]], th.neg, 4);
      px += e - x0;
    });
    return px;
  };
  const avoidPx = Wk.avoid.reduce((t, r) => t + r[1] - r[0], 0);
  // A frame: the land, or the land with the search up to snapshot `k`.
  const frame = (step, titleText, k) => {
    clear(th); title(th, titleText, step);
    if (k == null) ctx.putImageData(base, 0, STRIP_Y); else draw(k);
    north(th); key();
  };
  const ends = () => { pin(th, a[0], a[1], 'A'); pin(th, b[0], b[1], 'B'); };
  const T1 = 'The straight line runs through Eaton and Australind';
  const T2s = 'A* searches out from A, cheapest cells first';
  const T2 = 'The cheapest path on the grid keeps to their east';
  const T3 = 'Straightened into ' + (Wk.angles + 1) + ' spans with ' + Wk.angles + ' angle points';
  frame(1, T1); ends(); F.add(1400);
  for (let i = 1; i <= 12; i++) {
    const f = ease(i / 12);
    frame(1, T1);
    const got = straight(f);
    ends();
    row(0, 'Straight line', 'A to B', km(Wk.straight * f));
    row(1, 'Through avoided land', 'villages, houses and their clearance', km(Wk.blocked * (avoidPx ? got / avoidPx : 0)), { color: th.neg });
    F.add(i === 12 ? 2600 : 80);
  }
  const rows1 = () => {
    row(0, 'Straight line', 'A to B', km(Wk.straight));
    row(1, 'Through avoided land', 'villages, houses and their clearance', km(Wk.blocked), { color: th.neg });
  };
  const search = (k) => row(2, 'A* search', 'of ' + fmt(B.inside) + ' cells in the corridor', fmt(settled(k)) + ' cells');
  // Every second snapshot of the search, and the last, to keep the file small.
  const ks = [];
  for (let k = 0; k < last; k += 2) ks.push(k);
  ks.push(last);
  ks.forEach((k, i) => {
    frame(2, T2s, k);
    straight(1);
    ends(); rows1(); search(k);
    F.add(i === 0 ? 900 : i === ks.length - 1 ? 1200 : 120);
  });
  const gridRow = () => row(3, 'Grid path', km(Wk.gridLength) + ' with ' + [8, 16, 32][Wk.k - 1] + ' moves', money(Wk.gridCost));
  for (let i = 1; i <= 14; i++) {
    frame(2, T2, last);
    straight(1);
    poly(partOf(grid, ease(i / 14)), th.route, 2.5, th.halo);
    ends(); rows1(); search(last);
    if (i === 14) gridRow();
    F.add(i === 14 ? 2600 : 80);
  }
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const f = ease(i / steps);
    frame(3, T3, last);
    ctx.globalAlpha = 0.5; straight(1); ctx.globalAlpha = 1;
    poly(grid, th.ghost, 2);
    const part = partOf(line, f);
    poly(part, th.route, 3, th.halo);
    // An angle point shows once the line has passed it.
    corners.slice(0, Math.max(0, part.length - 2)).forEach((p) => dot(p[0], p[1]));
    ends(); rows1(); search(last); gridRow();
    if (i === steps) {
      row(4, 'Straightened', km(Wk.length) + ' in ' + (Wk.angles + 1) + ' spans', money(Wk.lineCost));
      row(5, 'Angle points', Wk.angles + ' × ' + money(Wk.bend), money(Wk.bendCost));
      row(6, 'Route', null, money(Wk.cost), { total: true });
    }
    F.add(i === steps ? 5200 : 80);
  }
  return F.encode();
}

/* ── Entry ────────────────────────────────────────────────────────────────── */
const fonts = [
  new FontFace('DM Sans', 'url(../assets/fonts/dm-sans.woff2)', { weight: '100 1000' }),
  new FontFace('DM Mono', 'url(../assets/fonts/dm-mono-400.woff2)', { weight: '400' }),
];
await Promise.all(fonts.map((f) => f.load().then(() => document.fonts.add(f))));
window.GIFS = {
  ready: true,
  setData(p) { D = p; },
  render(name, theme) {
    const th = THEME[theme];
    return ({ grid: renderGrid, moves: renderMoves, search: renderSearch, bends: renderBends, worked: renderWorked })[name](th);
  },
};
