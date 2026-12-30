/* Farm kit: the height of the ground, from open height tiles or the reader's own survey.
 *
 * Mapterhorn's tiles come first (30 m data or finer, credit required). The site's present
 * terrain tiles are the backup for the layout, never for cut and fill: they are too coarse.
 * Everything ends as one grid on the land's plane: { x0, y0, cell, W, H, z, source }. */
import { box } from './land.js';

const SITE = 'https://tiles.mapterhorn.com/', BACK = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/', C = 40075016.686, D2R = Math.PI / 180;
export const SOURCES = {
  mapterhorn: { key: 'mapterhorn', name: 'Mapterhorn', credit: '© Mapterhorn', url: 'https://mapterhorn.com/attribution/', dig: true, datum: 'EGM2008' },
  terrain: { key: 'terrain', name: 'AWS Terrain Tiles', credit: 'Terrain Tiles, Mapzen and others', url: 'https://registry.opendata.aws/terrain-tiles/', dig: false, datum: 'EGM96' },
  survey: { key: 'survey', name: 'Your survey', credit: 'the survey you loaded', dig: true, datum: 'the survey’s own' }
};
const px = (lon, z, s) => (lon + 180) / 360 * s * 2 ** z, py = (lat, z, s) => (1 - Math.asinh(Math.tan(lat * D2R)) / Math.PI) / 2 * s * 2 ** z;
const pixel = (lat, z, s) => C * Math.cos(lat * D2R) / (s * 2 ** z);

/* The tiles over a box [w, s, e, n] at a zoom, with a pixel or two to spare. */
export function tilesFor(b, z, s) {
  const n = 2 ** z, x0 = Math.floor((px(b[0], z, s) - 3) / s), x1 = Math.floor((px(b[2], z, s) + 3) / s), y0 = Math.floor((py(b[3], z, s) - 3) / s), y1 = Math.floor((py(b[1], z, s) + 3) / s), out = [];
  for (let y = Math.max(0, y0); y <= Math.min(n - 1, y1); y++) for (let x = x0; x <= x1; x++) out.push([z, ((x % n) + n) % n, y, x]);
  return out;
}
/* One mosaic of the box, from decoded tiles { key: Float32Array(s * s) }. */
function mosaic(b, z, s, got) {
  const x0 = Math.floor(px(b[0], z, s)) - 3, x1 = Math.ceil(px(b[2], z, s)) + 3, y0 = Math.floor(py(b[3], z, s)) - 3, y1 = Math.ceil(py(b[1], z, s)) + 3, W = x1 - x0, H = y1 - y0, a = new Float32Array(W * H).fill(NaN);
  for (const [, , y, x] of tilesFor(b, z, s)) {
    const t = got[x + ',' + y]; if (!t) continue;
    for (let j = Math.max(y0, y * s); j < Math.min(y1, (y + 1) * s); j++) for (let i = Math.max(x0, x * s); i < Math.min(x1, (x + 1) * s); i++) a[(j - y0) * W + i - x0] = t[(j - y * s) * s + i - x * s];
  }
  return { z, s, x0, y0, W, H, a };
}
/* A height between the pixels, on a cubic B-spline: smooth enough for contours, and it takes
   out the tiles' half metre steps without moving a slope. */
export function sample(m, lon, lat) {
  const fx = px(lon, m.z, m.s) - m.x0 - 0.5, fy = py(lat, m.z, m.s) - m.y0 - 0.5, i = Math.floor(fx), j = Math.floor(fy), w = weights(fx - i), v = weights(fy - j); let s = 0, k = 0;
  for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) {
    const a = Math.min(m.W - 1, Math.max(0, i + p - 1)), b = Math.min(m.H - 1, Math.max(0, j + q - 1)), h = m.a[b * m.W + a];
    if (h === h) { const c = w[p] * v[q]; s += h * c; k += c; }
  }
  return k > 0 ? s / k : NaN;
}
function weights(t) { const u = 1 - t; return [u * u * u / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (3 * u * u * u - 6 * u * u + 4) / 6, t * t * t / 6]; }

/* Fetch the heights for a box [w, s, e, n]. get(url) → { data (RGBA), size } decodes one tile;
   say(text) reports. Tries Mapterhorn's finest zoom that covers the place, then the backup. */
export async function fetchHeights(b, get, say = () => {}) {
  const mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], fails = [], s = 512;
  const load = async (list, url, size) => {
    const got = {}; let n = 0, miss = 0;
    await Promise.all(list.map(async t => { try { const d = await get(url(t)); got[t[3] + ',' + t[2]] = terrarium(d.data, size); } catch (e) { miss++; fails.push(e); } say(++n / list.length); }));
    return { got, miss };
  };
  for (const z of [14, 13, 12]) {
    const list = tilesFor(b, z, s); if (list.length > 60) continue;
    // One tile in the middle says whether this zoom is there at all.
    if (z > 12) { const m = tilesFor([mid[0], mid[1], mid[0], mid[1]], z, s)[0]; try { await get(`${SITE}${m[0]}/${m[1]}/${m[2]}.webp`); } catch (e) { continue; } }
    const { got, miss } = await load(list, t => `${SITE}${t[0]}/${t[1]}/${t[2]}.webp`, s);
    if (miss === 0) return { mosaic: mosaic(b, z, s, got), source: { ...SOURCES.mapterhorn, step: pixel(mid[1], z, s), native: z === 12 ? 30 : Math.max(1, Math.round(pixel(mid[1], z, s))) } };
  }
  for (const z of [13, 12]) {
    const list = tilesFor(b, z, 256); if (list.length > 60) continue;
    const { got, miss } = await load(list, t => `${BACK}${t[0]}/${t[1]}/${t[2]}.png`, 256);
    if (miss === 0) return { mosaic: mosaic(b, z, 256, got), source: { ...SOURCES.terrain, step: pixel(mid[1], z, 256), native: 30, down: 'Mapterhorn' } };
  }
  throw new Error('Neither height source answered. ' + (fails[0] && fails[0].message || ''));
}
export function terrarium(d, s) { const a = new Float32Array(s * s); for (let i = 0; i < a.length; i++) a[i] = d[4 * i] * 256 + d[4 * i + 1] + d[4 * i + 2] / 256 - 32768; return a; }
/* A browser's decoder for one tile, for the page or a worker. */
export async function browserTile(url) {
  const c = new AbortController(), timer = setTimeout(() => c.abort(), 30000);
  try {
    const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error('Heights: ' + r.status);
    const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), v = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(b.width, b.height) : Object.assign(document.createElement('canvas'), { width: b.width, height: b.height });
    const x = v.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); return { data: x.getImageData(0, 0, b.width, b.height).data, size: b.width };
  } finally { clearTimeout(timer); }
}

/* The grid on the plane. pad: metres kept round the shapes, for the drawings. */
export function toPlane(m, source, P, rings, pad = 150, cell) {
  const b = box(rings), w = b[2] - b[0] + 2 * pad, h = b[3] - b[1] + 2 * pad, c = cell || (w * h > 3e7 ? 10 : 5), W = Math.ceil(w / c) + 1, H = Math.ceil(h / c) + 1, x0 = Math.floor((b[0] - pad) / c) * c, y0 = Math.floor((b[1] - pad) / c) * c, z = new Float32Array(W * H);
  // The plane's own mapping is smooth, so it is worked out on a coarse net and read between.
  const K = 16, nw = Math.ceil(W / K) + 1, nh = Math.ceil(H / K) + 1, net = new Float64Array(nw * nh * 2);
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) { const q = P.back(x0 + i * K * c, y0 + j * K * c); net[2 * (j * nw + i)] = q[0]; net[2 * (j * nw + i) + 1] = q[1]; }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const a = Math.min(nw - 2, i / K | 0), d = Math.min(nh - 2, j / K | 0), u = i / K - a, v = j / K - d, k = 2 * (d * nw + a), r = 2 * nw, mix = o => (net[k + o] * (1 - u) + net[k + 2 + o] * u) * (1 - v) + (net[k + r + o] * (1 - u) + net[k + r + 2 + o] * u) * v;
    z[j * W + i] = sample(m, mix(0), mix(1));
  }
  return { x0, y0, cell: c, W, H, z, source };
}
export function heightAt(g, x, y) {
  const fx = Math.max(0, Math.min(g.W - 1.001, (x - g.x0) / g.cell)), fy = Math.max(0, Math.min(g.H - 1.001, (y - g.y0) / g.cell)), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * g.W + i, z = g.z;
  return (z[k] * (1 - u) + z[k + 1] * u) * (1 - v) + (z[k + g.W] * (1 - u) + z[k + g.W + 1] * u) * v;
}
/* The steepest fall of the ground at a point, as a share, over `run` metres each way. */
export function slopeAt(g, x, y, run = 15) {
  return Math.hypot(heightAt(g, x + run, y) - heightAt(g, x - run, y), heightAt(g, x, y + run) - heightAt(g, x, y - run)) / (2 * run);
}

/* ── The reader's own survey (E10) ── lines of x, y, level: map grid metres or longitude and
   latitude. The points become a grid by inverse distance over the nearest dozen. */
export function readSurvey(text, P) {
  const pts = [];
  for (const line of String(text).split(/\r?\n/)) {
    const v = line.trim().split(/[,;\t ]+/).map(Number); if (v.length < 3) continue;
    // A leading point number is skipped.
    const [a, b, c] = v.length > 3 && isFinite(v[3]) && Number.isInteger(v[0]) && Math.abs(v[2]) > 1000 ? v.slice(1) : v; if (![a, b, c].every(isFinite)) continue;
    if (Math.abs(a) <= 180 && Math.abs(b) <= 90) { const q = P.to(a, b); pts.push([q[0], q[1], c]); } else pts.push([a - P.e0, b - P.n0, c]);
  }
  if (pts.length < 10) throw new Error('A survey needs at least ten lines of easting, northing and level.');
  return pts;
}
export function surveyGrid(pts, base, rings, pad = 150) {
  const b = box(rings), c = 5, x0 = Math.floor((b[0] - pad) / c) * c, y0 = Math.floor((b[1] - pad) / c) * c, W = Math.ceil((b[2] - b[0] + 2 * pad) / c) + 1, H = Math.ceil((b[3] - b[1] + 2 * pad) / c) + 1, z = new Float32Array(W * H);
  const ex = box([pts]), gap = Math.max(5, Math.sqrt(Math.max(1, (ex[2] - ex[0]) * (ex[3] - ex[1])) / pts.length)), bin = gap * 2, bins = new Map(), key = (i, j) => i * 100003 + j;
  pts.forEach(p => { const k = key(Math.floor(p[0] / bin), Math.floor(p[1] / bin)); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(p); });
  // Outside the survey the open map takes over, shifted to meet it.
  let off = 0, m = 0; if (base) for (let i = 0; i < pts.length; i += Math.max(1, pts.length / 500 | 0)) { off += pts[i][2] - heightAt(base, pts[i][0], pts[i][1]); m++; }
  if (m) off /= m;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = x0 + i * c, y = y0 + j * c, bi = Math.floor(x / bin), bj = Math.floor(y / bin), near = [];
    for (let a = -1; a <= 1; a++) for (let d = -1; d <= 1; d++) for (const p of bins.get(key(bi + a, bj + d)) || []) near.push([(p[0] - x) ** 2 + (p[1] - y) ** 2, p[2]]);
    if (!near.length) { z[j * W + i] = base ? heightAt(base, x, y) + off : NaN; continue; }
    near.sort((p, q) => p[0] - q[0]); let s = 0, w = 0; for (const [d, h] of near.slice(0, 12)) { const k = 1 / (d + 0.01); s += h * k; w += k; } z[j * W + i] = s / w;
  }
  if (!base) { let last = pts[0][2]; for (let i = 0; i < z.length; i++) if (z[i] === z[i]) last = z[i]; else z[i] = last; }
  return { x0, y0, cell: c, W, H, z, source: { ...SOURCES.survey, step: gap, native: Math.max(1, Math.round(gap)), points: pts.length, shift: off } };
}

/* ── Contours ── every line at a multiple of `every`, over a window of the grid, as
   { level, lines: [[x, y], …][] }. z defaults to the grid's own heights. */
export function contours(g, every, z = g.z, win, skip = 1) {
  const i0 = win ? Math.max(0, Math.floor((win[0] - g.x0) / g.cell)) : 0, j0 = win ? Math.max(0, Math.floor((win[1] - g.y0) / g.cell)) : 0, i1 = win ? Math.min(g.W - 1, Math.ceil((win[2] - g.x0) / g.cell)) : g.W - 1, j1 = win ? Math.min(g.H - 1, Math.ceil((win[3] - g.y0) / g.cell)) : g.H - 1;
  const segs = new Map(), W = g.W, at = (i, j) => z[j * W + i], S = skip;
  for (let j = j0; j + S <= j1; j += S) for (let i = i0; i + S <= i1; i += S) {
    const a = at(i, j), b = at(i + S, j), c = at(i + S, j + S), d = at(i, j + S), lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d); if (!(hi > lo)) continue;
    for (let k = Math.ceil(lo / every); k * every <= hi; k++) {
      const h = k * every + 1e-6, e = [];
      const cut = (p, q, x, y, u, v, id) => { if ((p > h) !== (q > h)) { const t = (h - p) / (q - p); e.push([g.x0 + (x + (u - x) * t) * g.cell, g.y0 + (y + (v - y) * t) * g.cell, id]); } };
      cut(a, b, i, j, i + S, j, 'h' + i + ',' + j); cut(b, c, i + S, j, i + S, j + S, 'v' + (i + S) + ',' + j); cut(d, c, i, j + S, i + S, j + S, 'h' + i + ',' + (j + S)); cut(a, d, i, j, i, j + S, 'v' + i + ',' + j);
      if (!segs.has(k)) segs.set(k, []); const s = segs.get(k); if (e.length === 2) s.push(e); else if (e.length === 4) s.push([e[0], e[1]], [e[2], e[3]]);
    }
  }
  const out = [];
  for (const [k, list] of segs) {
    const by = new Map(); list.forEach((s, n) => s.forEach(p => { if (!by.has(p[2])) by.set(p[2], []); by.get(p[2]).push(n); })); const used = new Uint8Array(list.length), lines = [];
    for (let n = 0; n < list.length; n++) {
      if (used[n]) continue; used[n] = 1; const line = [list[n][0], list[n][1]];
      for (const end of [1, 0]) for (;;) { const p = end ? line[line.length - 1] : line[0], m = (by.get(p[2]) || []).find(q => !used[q]); if (m == null) break; used[m] = 1; const o = list[m][0][2] === p[2] ? list[m][1] : list[m][0]; if (end) line.push(o); else line.unshift(o); }
      lines.push(line.map(p => [p[0], p[1]]));
    }
    out.push({ level: +(k * every).toFixed(3), lines });
  }
  return out.sort((a, b) => a.level - b.level);
}
