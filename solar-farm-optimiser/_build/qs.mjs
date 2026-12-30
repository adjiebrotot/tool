/* Bakes the three Quick Starts, so each opens with its weather, heights and map stored:
 *
 *   node solar-farm-optimiser/_build/qs.mjs [key…]          (behind a proxy: node --use-env-proxy)
 *
 * What it downloads is kept in _build/cache/ (not in git), so a second run changes only what
 * the settings below changed. Writes qs/<key>.json: { key, name, place, lat, lon, yr, zone, box,
 * wx, map, source, found, set (field values), doc (areas, revenue lines and the design) }. */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import * as L from '../../farm-kit/land.js';
import * as H from '../../farm-kit/heights.js';
import '../../re-weather.js';

const HERE = dirname(fileURLToPath(import.meta.url)), CACHE = join(HERE, 'cache'), OUT = join(HERE, '..', 'qs'), REW = globalThis.REW; mkdirSync(CACHE, { recursive: true });
const site = JSON.parse(readFileSync(join(HERE, 'merredin-land.json'), 'utf8'));
export const QS = [
  { key: 'merredin', name: 'Merredin', place: 'Western Australia', lon: 118.23, lat: -31.54, yr: 2023, zone: 'Australia/Perth', osm: [-31.565, 118.205, -31.515, 118.265],
    utm: site, grid: site.grid,
    set: { gridMW: 100, gridKV: 132, panelMW: 120, panel: 'one', mount: 'track', inv: 'central', cover: 28, dig: true, priceDay: 60, priceEve: 60, sheetTitle: 'Solar farm layout', project: 'Example solar farm', siteName: 'Merredin, WA' },
    pick: { mount: 'track', panel: 'one', inv: 'central', tilt: 0, cover: 28, pac: 100, pdc: 120, battery: null } },
  { key: 'nyngan', name: 'Nyngan', place: 'New South Wales', lon: 147.087, lat: -31.555, yr: 2023, zone: 'Australia/Sydney', osm: [-31.58, 147.055, -31.535, 147.115],
    ring: [[147.07286, -31.55245], [147.07268, -31.55245], [147.07297, -31.55048], [147.10152, -31.54514], [147.10163, -31.54546], [147.09929, -31.56052], [147.07078, -31.56584]], gridAt: [147.07563, -31.56472], skip: 392445480,
    set: { gridMW: 102, gridKV: 132, panelMW: 135, panel: 'thin', mount: 'fixed', inv: 'central', cover: 38, tilt: 25, dig: false, priceDay: 60, priceEve: 60, sheetTitle: 'Solar farm layout', project: 'Example solar farm', siteName: 'Nyngan, NSW' },
    pick: { mount: 'fixed', panel: 'thin', inv: 'central', tilt: 25, cover: 38, pac: 102, pdc: 135, battery: null } },
  { key: 'java', name: 'A site in Java', place: 'Indonesia', lon: 108.075, lat: -6.57, yr: 2023, zone: 'Asia/Jakarta', osm: [-6.60, 108.04, -6.54, 108.11],
    plane: [[-1225, 830], [-385, 790], [-345, 2195], [-1205, 2250]], gridPlane: [-1290, 960],
    set: { gridMW: 50, gridKV: 150, panelMW: 57.5, panel: 'two', mount: 'track', inv: 'central', cover: 28, dig: false, priceDay: 0, priceEve: 0, sheetTitle: 'Solar farm layout', project: 'Example solar farm', siteName: 'West Java' },
    pick: { mount: 'track', panel: 'two', inv: 'central', tilt: 0, cover: 28, pac: 50, pdc: 57.5, battery: null }, schemes: ['id-10', 'id-30'] }
];

/* One browser page decodes the height tiles exactly, as the builder does. */
let page = null, browser = null;
async function tile(url) {
  const f = join(CACHE, url.replace(/[^a-z0-9]/gi, '_')); let b;
  if (existsSync(f)) b = readFileSync(f); else { const r = await fetch(url); if (!r.ok) throw new Error('Heights: ' + r.status); b = Buffer.from(await r.arrayBuffer()); writeFileSync(f, b); }
  if (!page) { const { chromium } = createRequire(import.meta.url)('playwright'); browser = await chromium.launch(); page = await browser.newPage(); }
  const s = await page.evaluate(async q => { const bin = Uint8Array.from(atob(q), c => c.charCodeAt(0)), m = await createImageBitmap(new Blob([bin]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), v = new OffscreenCanvas(m.width, m.height), x = v.getContext('2d'); x.drawImage(m, 0, 0); const d = x.getImageData(0, 0, m.width, m.height).data; let o = ''; for (let i = 0; i < d.length; i += 8192) o += String.fromCharCode(...d.subarray(i, i + 8192)); return [m.width, btoa(o)]; }, b.toString('base64'));
  return { size: s[0], data: new Uint8Array(Buffer.from(s[1], 'base64')) };
}
const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
/* Whole numbers, each the step from the one before it: small, and it packs well. */
const deltas = (v, W) => { const o = new Int16Array(v.length); for (let i = 0; i < v.length; i++) o[i] = v[i] - (i % W ? v[i - 1] : i ? v[i - W] : 0); return o; };
/* A finer map than the drawings use is halved, pixel pairs averaged. */
function halve(m) {
  const x0 = Math.ceil(m.x0 / 2), y0 = Math.ceil(m.y0 / 2), W = Math.floor((m.x0 + m.W) / 2) - x0, HH = Math.floor((m.y0 + m.H) / 2) - y0, a = new Float32Array(W * HH), at = (i, j) => m.a[(j - m.y0) * m.W + i - m.x0];
  for (let j = 0; j < HH; j++) for (let i = 0; i < W; i++) { const u = 2 * (x0 + i), v = 2 * (y0 + j); a[j * W + i] = (at(u, v) + at(u + 1, v) + at(u, v + 1) + at(u + 1, v + 1)) / 4; } return { z: m.z - 1, s: m.s, x0, y0, W, H: HH, a };
}
async function osm(q) {
  const f = join(CACHE, `osm-${q.key}.json`); if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  for (const host of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) { try { const r = await fetch(host, { method: 'POST', body: 'data=' + encodeURIComponent(L.overpassQuery(q.osm)), headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'quick-start-bake/1.0' } }); if (r.ok) { const t = await r.text(); writeFileSync(f, t); return JSON.parse(t); } } catch (e) { /* the next one */ } }
  throw new Error('No map server answered');
}
async function bake(q) {
  const P = L.plane(q.lon, q.lat), r2 = p => [+p[0].toFixed(2), +p[1].toFixed(2)], rel = r => r.map(p => r2([p[0] - P.e0, p[1] - P.n0]));
  const ring = q.utm ? rel(q.utm.boundary) : q.ring ? q.ring.map(p => r2(P.to(...p))) : q.plane, grid = q.utm ? rel([q.grid])[0] : q.gridAt ? r2(P.to(...q.gridAt)) : q.gridPlane, keep = q.utm ? q.utm.keep.map(rel) : [];
  const b = L.box([ring, [grid]]), a = P.back(b[0] - 420, b[1] - 420), c = P.back(b[2] + 420, b[3] + 420), box = [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1])].map(v => +v.toFixed(5));
  // Weather, for the place the builder asks for: the middle of the land.
  const m = L.centroid(ring), at = P.back(m[0], m[1]), lon = +at[0].toFixed(2), lat = +at[1].toFixed(2), wf = join(CACHE, `wx-${q.key}.json`); let raw;
  if (existsSync(wf)) raw = JSON.parse(readFileSync(wf, 'utf8')); else { const r = await fetch(REW.url({ lat, lon, yr: q.yr })); if (!r.ok) throw new Error('NASA POWER ' + r.status); raw = await r.json(); writeFileSync(wf, JSON.stringify(raw)); }
  const w = REW.pack(REW.unpack(raw)), wx = { t0: w.t0, n: w.n, elev: w.elev, k: { G: 10, F: 10, T: 10, W10: 100, W50: 100, P: 100 } }; for (const k of Object.keys(wx.k)) wx[k] = b64(Int16Array.from(w[k], v => v == null ? -32768 : Math.round(v * wx.k[k])));
  // Heights, in centimetres.
  const h = await H.fetchHeights(box, tile); let M = h.mosaic; while (M.W * M.H > 260000) M = halve(M); const z = Array.from(M.a, v => Math.round(v * 100));
  const src = { ...h.source, step: +(40075016.686 * Math.cos(lat * Math.PI / 180) / (M.s * 2 ** M.z)).toFixed(1) }, map = { z: M.z, s: M.s, x0: M.x0, y0: M.y0, W: M.W, H: M.H, z0: z[0], d: b64(deltas(z.map(v => v - z[0]), M.W)) };
  // The map's features near the land, on its plane.
  const near = 500, far = [b[0] - near, b[1] - near, b[2] + near, b[3] + near], hit = r => { const k = L.box([r]); return k[0] < far[2] && k[2] > far[0] && k[1] < far[3] && k[3] > far[1]; }, touch = p => p[0] > far[0] - 400 && p[0] < far[2] + 400 && p[1] > far[1] - 400 && p[1] < far[3] + 400;
  const plant = q.skip ? ring : null, found = L.parseOverpass(await osm(q)).map(f => ({ ...f, r: f.r.map(g => g.map(p => P.to(...p).map(v => +v.toFixed(1)))) })).filter(f => f.id !== q.skip && !(typeof f.id === 'string' && q.skip && f.id.includes(String(q.skip))) && f.r.some(hit) && !(plant && f.k === 'building' && L.inside(plant, ...f.r[0][0])))
    .map(f => f.line ? { ...f, r: f.r.map(g => { let i = g.findIndex(touch), j = g.length - 1; while (j > 0 && !touch(g[j])) j--; return i < 0 ? g.slice(0, 2) : g.slice(Math.max(0, i - 1), j + 2); }) } : f);
  const { SCHEMES } = await import('../../farm-kit/money.js'), lines = (q.schemes || []).map((id, i) => { const s = SCHEMES.find(v => v.id === id); return { id: i + 1, name: s.name.replace(/ \([^)]*\)$/, ''), scheme: id, ...structuredClone(s.line) }; });
  const doc = { site: { lon: q.lon, lat: q.lat }, rings: [ring], keep: keep.map((r, i) => ({ id: 'K' + (i + 1), r })), grid: { x: grid[0], y: grid[1] }, lines, pick: q.pick };
  const file = { v: 1, key: q.key, name: q.name, place: q.place, lat, lon, yr: q.yr, zone: q.zone, box, wx, map, source: src, found, set: q.set, doc };
  const s = JSON.stringify(file); writeFileSync(join(OUT, q.key + '.json'), s); console.log(q.key, (s.length / 1024).toFixed(0) + ' KB', 'map', M.W + '×' + M.H, 'zoom', M.z, src.name, 'land', (Math.abs(L.area(ring)) / 1e4).toFixed(1) + ' ha', 'found', found.length, lat, lon, box.join());
}
const only = process.argv.slice(2); for (const q of QS) if (!only.length || only.includes(q.key)) await bake(q); if (browser) await browser.close();
