/* The three Quick Starts: their stored data, then the design the page itself finds on it.
     node wind-farm-optimiser/_build/quick.mjs data <folder of downloads>   writes quick/<key>.json and .bin
     node wind-farm-optimiser/_build/quick.mjs solve [key]                  opens the builder, presses Optimise, stores the answer
     node wind-farm-optimiser/_build/quick.mjs pictures             draws quick/<key>.svg from them
   The folder holds power/{c_all,warradarge}.csv (NASA POWER, hourly, 2012 to 2024) and osm2/{collgar,warradarge}.json
   (Overpass, FarmLand.query). Height tiles are read from Mapterhorn and kept in mh/. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), here = dirname(fileURLToPath(import.meta.url)), Q = join(here, '../quick/'), ROOT = join(here, '../..');
const WF = require('../wf-core.js'), FL = require('../../farm-kit/land.js'), FH = require('../../farm-kit/heights.js'), { chromium } = require('playwright');
const [, , what, arg] = process.argv, r1 = v => Math.round(v * 10) / 10;
const RING = [[637120.7, 6506597.5], [637854.4, 6510982.2], [638748.8, 6513040.1], [638793.3, 6513090.2], [639809.7, 6513800.6], [639898.1, 6513793.7], [640702.0, 6513473.6], [641808.1, 6512467.3], [643145.2, 6510531.9], [643335.8, 6510003.2], [643905.6, 6501154.4], [643867.4, 6501044.5], [643806.0, 6501003.5], [643747.3, 6500995.1], [642558.6, 6501063.5], [642472.1, 6501097.3], [637162.0, 6506467.4], [637125.6, 6506527.5]];
const HOMES = [[637105, 6508101], [638113, 6508300], [638456, 6508414], [638980, 6502042], [643203, 6500999], [644342, 6503346]];

function sites() {
  const farms = JSON.parse(readFileSync(join(here, '../_audit/data/farms.json'), 'utf8')), iea = JSON.parse(readFileSync(join(here, '../_audit/data/iea37.json'), 'utf8')), W = farms.warradarge, wp = FL.proj(W.lat, W.lon), wc = wp.fwd(W.lat, W.lon), wt = W.farm.xy.map(p => [r1(wc[0] + p[0]), r1(wc[1] + p[1])]);
  const op = FL.proj(0, 0), o = op.fwd(0, 0).map(Math.round), circle = Array.from({ length: 72 }, (_, i) => [r1(o[0] + 2065 * Math.sin(i * Math.PI / 36)), r1(o[1] + 2065 * Math.cos(i * Math.PI / 36))]), vs = Array.from({ length: 53 }, (_, i) => i / 2);
  return {
    collgar: { name: 'Collgar', wind: 'c_all', box: [-31.66, 118.40, -31.48, 118.56], design: { name: 'Collgar', place: 'Merredin, Western Australia', at: [-31.55, 118.45], rings: [RING], hub: { x: 638262.1, y: 6509349.7 }, grid: { mw: 200, kv: 220 }, land: { home: 1000 }, wind: { v: 7.6, h: 80 }, hubs: { opt: true, lo: 100 }, earth: { on: true }, money: { price: 60 }, items: HOMES.map((p, i) => ({ k: 'home', x: p[0], y: p[1], id: i + 1 })), sheet: { project: 'Collgar', site: 'Merredin, Western Australia' } } },
    warradarge: { name: 'Warradarge', wind: 'warradarge', box: [-30.10, 115.38, -29.86, 115.62], solve: false, design: { name: 'Warradarge', place: 'Warradarge, Western Australia', at: [r1(W.lat * 100) / 100, W.lon], rings: [around(wt, 600)], hub: null, grid: { mw: 183.6, kv: 330 }, land: { home: 1000 }, tip: 160, wind: {}, hubs: { opt: false, at: 84 }, money: { price: 60 },
      tech: { type: 'v136-3.6', own: [{ id: 'v136-3.6', name: 'V136, 3.6 MW', mw: 3.6, rotor: 136, v: W.farm.v, kw: W.farm.kw, ct: W.farm.ct, mine: true, maker: 'Scaled from the V126 curve' }] }, items: wt.map((p, i) => ({ k: 'wt', x: p[0], y: p[1], id: i + 1, auto: true })), sheet: { project: 'Warradarge', site: 'Western Australia' } } },
    iea36: { name: 'IEA case', law: { mw: 3.35, ci: 4, vr: 9.8, co: 25 }, states: iea.rose.f.map((f, i) => ({ dir: i * 22.5, f, v: [9.8], p: [1] })), flat: true, design: { name: 'IEA case', place: 'Made-up site', at: [0, 0], rings: [circle], hub: { x: o[0], y: o[1] - 2600 }, grid: { mw: 120.6, kv: 132 }, land: { home: 0 }, near: 2, hubs: { opt: false, at: 110 }, loss: { run: 0, elec: 0, blade: 0, curve: 0, stop: 0 }, money: { price: 60, road: 0, cable: 0 },
      tech: { type: 'iea-3.35-130', own: [{ id: 'iea-3.35-130', name: 'IEA 3.35 MW', mw: 3.35, rotor: 130, v: vs, kw: vs.map(v => Math.round(v < 4 || v >= 25 ? 0 : v >= 9.8 ? 3350 : 3350 * ((v - 4) / 5.8) ** 3)), ct: vs.map(v => (v < 4 || v >= 25 ? 0 : 0.889)), mine: true, maker: 'IEA Wind Task 37' }] }, items: [], sheet: { project: 'IEA case', site: 'Made-up site' } } },
  };
}
/* A line round the turbines, m metres out from the outermost */
function around(P, m) {
  const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = l => { const h = []; l.forEach(q => { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); }); h.pop(); return h; }, hull = half(p).concat(half(p.reverse())), n = hull.length;
  return hull.map((q, i) => { const a = hull[(i + n - 1) % n], b = hull[(i + 1) % n], u = [q[0] - a[0], q[1] - a[1]], v = [b[0] - q[0], b[1] - q[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), nx = u[1] / lu + v[1] / lv, ny = -u[0] / lu - v[0] / lv, k = m * 2 / (nx * nx + ny * ny); return [r1(q[0] + nx * Math.min(k, 2 * m)), r1(q[1] + ny * Math.min(k, 2 * m))]; });
}
async function heights(page, dir, proj, box, cell, z) {
  const c = [[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]].map(p => proj.inv(...p)), b = [Math.min(...c.map(p => p[0])), Math.min(...c.map(p => p[1])), Math.max(...c.map(p => p[0])), Math.max(...c.map(p => p[1]))], T = {}, src = FH.SOURCES[0]; mkdirSync(dir, { recursive: true });
  for (const t of FH.tiles(b, z)) {
    const f = join(dir, `${z}_${t[0]}_${t[1]}.webp`); if (!existsSync(f)) execFileSync('curl', ['-sS', '-f', '-o', f, FH.url(src, z, t)]);
    const px = await page.evaluate(async s => { const im = await createImageBitmap(await (await fetch(s)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, im.width, im.height).data; let o = ''; for (let i = 0; i < d.length; i += 32768) o += String.fromCharCode.apply(null, d.subarray(i, i + 32768)); return btoa(o); }, 'data:image/webp;base64,' + readFileSync(f).toString('base64'));
    T[t[0] + '/' + t[1]] = FH.decode(new Uint8Array(Buffer.from(px, 'base64')));
  }
  const G = FH.grid(T, z, src.px, proj, box, cell); G.src = src.name; return G;
}
async function data(D) {
  const B = await chromium.launch(), page = await B.newPage(); await page.goto('about:blank');
  for (const [key, s] of Object.entries(sites())) {
    const d = s.design, proj = FL.proj(...d.at), out = { name: s.name, design: { v: 1, ...d, zone: FL.zone(d.at[1]) }, feats: [], states: s.states, law: s.law }, bx = FL.box(d.rings.concat(d.hub ? [[[d.hub.x, d.hub.y]]] : [])), hold = m => ({ x0: Math.floor((bx.x0 - m) / 100) * 100, y0: Math.floor((bx.y0 - m) / 100) * 100, x1: Math.ceil((bx.x1 + m) / 100) * 100, y1: Math.ceil((bx.y1 + m) / 100) * 100 });
    if (s.wind) { const p = WF.pack(WF.powerRead(readFileSync(join(D, 'power', s.wind + '.csv'), 'utf8'))), { bytes, ...meta } = p; writeFileSync(Q + key + '-wind.bin', gzipSync(bytes, { level: 9 })); out.wind = meta; }
    if (s.box) { const f = join(D, 'osm2', key + '.json'), j = JSON.parse(readFileSync(f, 'utf8')); out.osmDate = (j.osm3s && j.osm3s.timestamp_osm_base || '').slice(0, 10); out.feats = FL.features(j).map(q => ({ ...q, g: q.g.map(l => l.map(p => [+p[0].toFixed(6), +p[1].toFixed(6)])) })); }
    let G; if (s.flat) { const h = hold(800), cell = 100, nx = (h.x1 - h.x0) / cell + 1, ny = (h.y1 - h.y0) / cell + 1; G = { x0: h.x0, y0: h.y0, nx, ny, cell, z: new Float32Array(nx * ny).fill(10), src: 'flat' }; } else G = await heights(page, join(D, 'mh'), proj, hold(600), 30, 12);
    const { q, ...gm } = FH.pack(G); writeFileSync(Q + key + '-ground.bin', gzipSync(Buffer.from(q.buffer), { level: 9 })); out.ground = gm;
    if (!s.flat) { const R = FH.pack(await heights(page, join(D, 'mh'), proj, hold(10000), 120, 9)), { q: rq, ...rm } = R; writeFileSync(Q + key + '-round.bin', gzipSync(Buffer.from(rq.buffer), { level: 9 })); out.round = rm; const x = Math.round((bx.x0 + bx.x1) / 2), y = Math.round((bx.y0 + bx.y1) / 2), w = await heights(page, join(D, 'mh'), proj, { x0: x - 25000, y0: y - 25000, x1: x + 25000, y1: y + 25000 }, 1000, 7); out.wide = { x0: w.x0, y0: w.y0, nx: w.nx, ny: w.ny, cell: w.cell, z: Array.from(w.z, v => Math.round(v)) }; console.log(key, 'rough', JSON.stringify(FH.rough(G, w, bx))); }
    writeFileSync(Q + key + '.json', JSON.stringify(out)); console.log(key, 'written,', out.feats.length, 'things on the map,', gm.nx + ' × ' + gm.ny, 'heights');
  }
  await B.close();
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
function serve() { const srv = createServer((q, r) => { let f = join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; if (!f.startsWith(ROOT) || !existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); }).listen(0); srv.base = `http://localhost:${srv.address().port}/wind-farm-optimiser/builder/?demo`; return srv; }
async function solve(only) {
  const srv = serve(), base = srv.base;
  const B = await chromium.launch();
  for (const [key, s] of Object.entries(sites())) {
    if (s.solve === false || (only && only !== key)) continue; const page = await (await B.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); page.on('pageerror', e => console.log('page:', e.message)); await page.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
    await page.goto(base); await page.waitForFunction(() => window.WindFarm && WindFarm.started); const t = Date.now();
    const o = await page.evaluate(async k => { const a = window.WindFarm; await a.openQuick(k, true); await a.windows.optimise(); await new Promise(ok => { const go = () => (a.E.busy || a.baseNext ? setTimeout(go, 100) : ok()); go(); }); const d = a.snapshot().d, R = a.E.R; delete d.src; return { d, found: a.found, says: `${R.n} turbines at ${a.E.farmHub()} m, ${(R.sold / 1000).toFixed(1)} GWh, wakes ${(R.wake * 100).toFixed(2)}%, ${(R.npc / 1e6).toFixed(2)} US$M` }; }, key);
    const f = Q + key + '.json', j = JSON.parse(readFileSync(f, 'utf8')); j.design = o.d; j.found = o.found; writeFileSync(f, JSON.stringify(j)); console.log(key, o.says, ((Date.now() - t) / 1000).toFixed(1) + ' s'); await page.close();
  }
  await B.close(); srv.close();
}
/* The picture on each card: the land, its contours, the roads by circuit and the turbines */
const LINE = ['#C2185B', '#1D74D4', '#A8620A', '#7B2FCB', '#2E8B1E', '#0086B3', '#D4480B'];
async function pictures() {
  const srv = serve(), B = await chromium.launch(), page = await (await B.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); await page.route(u => !u.href.startsWith('http://localhost'), r => r.abort()); await page.goto(srv.base); await page.waitForFunction(() => window.WindFarm && WindFarm.started);
  for (const key of ['collgar', 'warradarge', 'iea36']) {
    const o = await page.evaluate(async k => { const a = WindFarm; await a.openQuick(k, true); await new Promise(ok => { const go = () => (a.E.busy || !a.E.R ? setTimeout(go, 60) : ok()); go(); }); const G = a.data.ground(), R = a.E.R; let lo = 1e9, hi = -1e9; G.z.forEach(v => { if (v < lo) lo = v; if (v > hi) hi = v; }); return { rings: a.d.rings, hub: a.d.hub, turbs: a.d.items.filter(q => q.k === 'wt').map(q => [q.x, q.y]), roads: R.roads.map(r => ({ p: r.path, c: r.circuit })), lines: hi - lo < 5 ? [] : FarmHeights.contours(G, FarmHeights.levels(lo, hi, k === 'collgar' ? 10 : 20)).filter(c => c.line.length > 24).map(c => c.line.filter((q, i) => i % 6 === 0 || i === c.line.length - 1)) }; }, key);
    const b = FL.box(o.rings.concat(o.hub ? [[[o.hub.x, o.hub.y]]] : [])), W = 260, H = 162, s = Math.min((W - 20) / (b.x1 - b.x0), (H - 16) / (b.y1 - b.y0)), X = x => +(W / 2 + (x - (b.x0 + b.x1) / 2) * s).toFixed(1), Y = y => +(H / 2 - (y - (b.y0 + b.y1) / 2) * s).toFixed(1), P = (l, z) => 'M' + l.map(p => X(p[0]) + ' ' + Y(p[1])).join('L') + (z ? 'Z' : '');
    writeFileSync(Q + key + '.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" fill="none" stroke-linejoin="round" stroke-linecap="round">${o.lines.length ? `<path d="${o.lines.map(l => P(l)).join('')}" stroke="#8291AD" stroke-opacity=".4" stroke-width=".6"/>` : ''}<path d="${o.rings.map(r => P(r, true)).join('')}" fill="#3A71C8" fill-opacity=".13" stroke="#3A71C8" stroke-width="1.4"/>${o.roads.map(r => `<path d="${P(r.p)}" stroke="${LINE[(r.c < 0 ? 0 : r.c) % 7]}" stroke-width="1.5"/>`).join('')}<g fill="#FFF" stroke="#1B4C93" stroke-width="1.2">${o.turbs.map(t => `<circle cx="${X(t[0])}" cy="${Y(t[1])}" r="2.3"/>`).join('')}</g>${o.hub ? `<rect x="${X(o.hub.x) - 3.5}" y="${Y(o.hub.y) - 3.5}" width="7" height="7" rx="1.5" fill="#C2392B" stroke="#FFF" stroke-width="1"/>` : ''}</svg>\n`); console.log(key + '.svg');
  }
  await B.close(); srv.close();
}
if (what === 'pictures') await pictures(); else if (what === 'data') await data(arg); else if (what === 'solve') await solve(arg); else console.log('data <folder>, solve [key] or pictures');
