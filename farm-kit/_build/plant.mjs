/* The electrical plant in the wind and solar farms' 3D views is the Substation Designer's own: this script
   composes small designs with its model, lays them out with its layout engine, and writes what they are drawn
   from (its primitives, geo.js) to farm-kit/plant/pieces.js, with every sign and rating plate on them in one
   picture, farm-kit/plant/signs.webp. farm-kit/plant.js turns them into meshes. The farms load the result, not
   the hundred modules behind it.

     node farm-kit/_build/plant.mjs            write both (the picture needs Playwright)
     node farm-kit/_build/plant.mjs --check    say whether they still match the Substation Designer

   Run it after a change to a part that is drawn here: power transformers, the switchgear of a line bay, the
   control building, fences, gates, yard lights, pad mounted transformers, kiosks. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.join(HERE, '../..'), OUT = path.join(HERE, '../plant');
const SD = '../../substation-designer/builder/js/';
const M = await import(SD + 'model.js'), { layout } = await import(SD + 'layout.js'), { gap } = await import(SD + 'generator.js');
const { placeAtEnd } = await import(SD + 'edit.js'), { DEFS, resolveParams } = await import(SD + 'library.js');
const { plateCtx, picSpec, picPixels } = await import(SD + 'plates.js');
const check = process.argv.includes('--check');

/* ── What is drawn ── */
/* One line bay straight into one transformer, no busbar: how a wind or solar farm usually meets the grid. From
   the line: gantry, voltage transformer, disconnector with its earth switch, breaker, current transformer, arrester. */
function feeder(kv, mva) {
  const d = M.bareDesign(), W = 80, D = 50; Object.assign(d.site, { W, D, gateSide: 'w' }); d.meta.date = '2026-01-01';
  const y = M.newYard(d, kv, { x: W - 20, y: 0, rot: 90, name: kv + ' kV yard' }), c = M.figs(y), bay = { id: M.nextId(d, 'b'), name: 'Line 1', kind: 'tx', col: 0, side: 1, eq: [] };
  d.yards.push(y); y.bays = [bay]; y.y = D / 2 - M.colGrid(y, c).mid(0);
  let x = 0, last = null;
  for (const [type, P, rot] of [['gantry', {}, 180], ['cvt', {}], ['ds', { es: 'a' }], ['cb', {}], ['ct', {}], ['sa', {}]]) {
    const e = M.newEl(d, type, 0, { P });
    if (rot) e.rot = rot;
    if (last) x = last.x + gap(c, last, e);
    e.x = Math.round(x * 100) / 100; bay.eq.push(e); last = e;
  }
  const tx = { id: 'tr1', type: 'tx', x: 0, y: 0, rot: 0, desig: 'TR1', P: { mva, hv: kv, lv: 33, vector: 'YNyn0' }, yard: y.id };
  d.items.push(tx); bay.feeds = { item: 'tr1', w: 'hv' }; placeAtEnd(d, y, bay, tx);
  const S = layout(d, { includeSite: false });
  if (S.items.tr1.item.y !== tx.y || !S.prims.some(q => q.L === 'cond')) throw new Error(kv + ' kV: the bay is not joined to its transformer');
  return { prims: S.prims.filter(q => !q.stub), X: plateCtx({ d, S }) };
}
// One part of the library on its own, about its own origin
function part(type, P = {}, kv = 132, only) {
  const d = M.bareDesign(), y = M.newYard(d, kv, { x: 0, y: 0 }), c = M.figs(y), R = resolveParams(DEFS[type], P, c), o = DEFS[type].build(R, { c });
  d.yards.push(y); d.meta.date = '2026-01-01';
  const item = { id: 'one', type, x: 0, y: 0, rot: 0, desig: DEFS[type].desig, P, yard: y.id };
  const own = { item, type, P: R, c, prims: o.prims, term: o.term };
  o.prims.forEach(q => { q.o = 'one'; });
  return { prims: only ? o.prims.filter(only) : o.prims, X: plateCtx({ d, S: { items: { one: own }, els: {} } }) };
}
// Nothing of a closed building's rooms: only what shows with its roof on
function shell({ prims, X }, L, W) {
  const inside = q => { const p = q.c || (q.k === 'tube' ? q.pts[0] : q.p); return q.k !== 'ext' && p && Math.abs(p[0]) < L / 2 - 0.32 && Math.abs(p[1]) < W / 2 - 0.32 && p[2] < 4.3 && !(q.s && Math.max(q.s[0], q.s[1]) > Math.min(L, W) * 0.7); };
  return { prims: prims.filter(q => !inside(q)), X };
}
// A fence is drawn a bay at a time: each bay brings its left post, the next one its right
const bayOf = o => ({ ...o, prims: o.prims.filter(q => { const x = (q.c || q.p || [0])[0]; return !(x > 1.3 && q.k !== 'tube'); }) });

const PIECES = {
  'feeder-66': () => feeder(66, 40), 'feeder-132': () => feeder(132, 100), 'feeder-220': () => feeder(220, 160),
  building: () => shell(part('bld', { L: 24, W: 10, H: 4.5 }), 24, 10),
  switchroom: () => shell(part('bld', { L: 16, W: 7, H: 3.8 }), 16, 7),
  fence: () => bayOf(part('fence', { L: 3, H: 2.4, fill: 'chain' })),
  'fence-plain': () => { const o = bayOf(part('fence', { L: 3, H: 2, fill: 'chain', top: 'none', plinth: 'no', signs: 'no' })); return o; },
  gate: () => part('gate', { W: 6, H: 2.4, kind: 'swing2', board: 'none' }),
  light: () => part('light', {}),
  tx2: () => part('aux', { kva: 2500, hv: 33, lvTerm: 'cab' }, 33), tx5: () => part('aux', { kva: 5000, hv: 33, lvTerm: 'cab' }, 33),
  // (their conductors are strung between them by farm-kit/landscape.js)
  pylon: () => part('tower', { form: 'dc', duty: 'susp', circ: '2' }, 132, q => q.k !== 'tube' || q.m !== 'cond'), pole: () => part('tower', { form: 'pole', duty: 'susp' }, 33, q => q.k !== 'tube' || q.m !== 'cond'),
  kiosk: () => part('kiosk', { L: 1.5, W: 1.2, H: 2.1 }),
};

/* ── Written small ── */
const KEYS = ['m', 'a', 'u', 's', 'r', 'r2', 'rc', 'rh', 'R', 'n', 'len', 'w', 'h', 'w2', 'h2', 'ph', 'yaw', 'bores', 'bore', 'hex', 'sh', 'tp', 'disc', 'pg', 'pgt', 'holes', 's2', 'flat', 'prof', 'sg', 'z0', 'st', 'trim', 'bar', 'plain', 'plate', 'fine', 'br', 'brs', 'pan', 'hz', 'at', 'leg', 'bl', 'e', 'open', 'red', 'dia', 'plumb', 'only3d'];
const round = (v, k) => (typeof v === 'number' ? +v.toFixed(k) : Array.isArray(v) ? v.map(q => round(q, k)) : v);
// The least and most a primitive reaches along x, y and z
export function reach(q) {
  const P = [], r = Math.max(q.r || 0, q.r2 || 0, q.w || 0), prof = q.prof ? Math.max(...q.prof.map(v => v[1])) : 0;
  if (q.k === 'box') { const c = Math.abs(Math.cos(q.yaw || 0)), s = Math.abs(Math.sin(q.yaw || 0)), h = [(q.s[0] * c + q.s[1] * s) / 2, (q.s[0] * s + q.s[1] * c) / 2, q.s[2] / 2]; return [q.c.map((v, i) => v - h[i]), q.c.map((v, i) => v + h[i])]; }
  if (q.k === 'slab') return [[Math.min(...q.pg.map(v => v[0])), Math.min(...q.pg.map(v => v[1])), q.z0], [Math.max(...q.pg.map(v => v[0])), Math.max(...q.pg.map(v => v[1])), q.z0 + q.h]];
  let pad = [0, 1, 2].map(() => r);
  if (q.k === 'ext') { P.push(q.p, q.p.map((v, i) => v + q.a[i] * q.len)); const k = Math.max(...q.pg.map(v => Math.hypot(...v))) * Math.max(1, ...(q.s2 || [1])); pad = q.a.map(v => k * Math.sqrt(Math.max(0, 1 - v * v))); }
  else if (q.k === 'rev') { for (const v of [q.prof[0], q.prof[q.prof.length - 1]]) P.push(q.p.map((x, i) => x + q.a[i] * v[0])); pad = q.a.map(v => prof * Math.sqrt(Math.max(0, 1 - v * v))); }
  else if (q.k === 'lat') P.push(q.p, q.q); else if (q.pts) P.push(...q.pts);
  else if (q.k === 'ring' || q.k === 'sph' || q.k === 'rotor') { P.push(q.c); pad = [0, 1, 2].map(() => (q.R || 0) + q.r); }
  else { P.push(q.p, q.p.map((v, i) => v + q.a[i] * q.len)); pad = q.a.map(v => r * Math.sqrt(Math.max(0, 1 - v * v))); }
  return [[0, 1, 2].map(i => Math.min(...P.map(p => p[i])) - pad[i]), [0, 1, 2].map(i => Math.max(...P.map(p => p[i])) + pad[i])];
}
// The plain warning signs, for the pieces farm-kit/skids.js draws itself
const signs = [], bySign = new Map(), file = {}, kinds = {}, plain = plateCtx({ d: M.bareDesign(), S: {} });
for (const [kind, w, h] of [['hv', 0.45, 0.3], ['keepout', 0.6, 0.4], ['climb', 0.3, 0.45], ['ear', 0.3, 0.3]]) { kinds[kind] = signs.length + 1; signs.push(picSpec({ pic: kind, s: [w, 0.001, h] }, plain)); }
for (const [name, make] of Object.entries(PIECES)) {
  const { prims, X } = make(), list = prims.filter(q => !q.only2d && !q.planOnly && !q.earthTail && reach(q)[1][2] > 0.02), lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9];
  for (const q of list) { const [a, b] = reach(q); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], a[i]); hi[i] = Math.max(hi[i], b[i]); } }
  // A station's bay goes about its middle; a part keeps its own origin
  const o = name.startsWith('feeder') ? [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2] : [0, 0], move = p => [p[0] - o[0], p[1] - o[1], p[2]];
  // The same primitive in another place (the next phase, the next bolt circle) is written once, with every place it goes to
  const by = new Map();
  for (const q of list) {
    const at = move(q.k === 'slab' ? [...q.pg[0], 0] : q.c || q.p || q.pts[0]), off = p => p.map((v, i) => v - at[i]), v = { k: q.k };
    for (const k of ['c', 'p', 'q', 'pts']) if (q[k]) v[k] = round(k === 'pts' ? q[k].map(p => off(move(p))) : off(move(q[k])), 3);
    for (const k of KEYS) {
      if (q[k] === undefined || q[k] === false || (k === 'yaw' && !q[k]) || (k === 'r2' && q.r2 === q.r)) continue;
      v[k] = q.k === 'slab' && (k === 'pg' || k === 'pgt') ? round(q[k].map(p => off(move([...p, 0])).slice(0, 2)), 3) : round(q[k], 4);
    }
    if (q.pic) { const s = JSON.stringify(picSpec(q, X)); if (!bySign.has(s)) { bySign.set(s, signs.length); signs.push(JSON.parse(s)); } v.pic = bySign.get(s) + 1; }
    const key = JSON.stringify(v);
    if (!by.has(key)) by.set(key, [v]);
    by.get(key).push(round(at, 3));
  }
  file[name] = { n: list.length, box: round([lo[0] - o[0], lo[1] - o[1], hi[0] - o[0], hi[1] - o[1], hi[2]], 2), prims: [...by.values()] };
}

// Every sign on one sheet, in rows; a plate that is only read from arm's length is drawn at half its own scale
const SIDE = 2048, sizes = signs.map(s => picPixels(s).map(v => Math.max(8, Math.round(v * (s.k === 'np' ? 0.62 : 0.5))))), order = sizes.map((s, i) => i).sort((a, b) => sizes[b][1] - sizes[a][1]), rects = [];
let sx = 2, sy = 2, row = 0;
for (const i of order) { const [w, h] = sizes[i]; if (sx + w + 2 > SIDE) { sx = 2; sy += row + 4; row = 0; } rects[i] = [sx, sy, w, h]; sx += w + 4; row = Math.max(row, h); }
const tall = 2 ** Math.ceil(Math.log2(sy + row + 2));
const text = `/* Written by farm-kit/_build/plant.mjs from the Substation Designer's library: change it there. */
export const SIGNS = ${JSON.stringify({ w: SIDE, h: tall, kinds, at: rects })};
export const PIECES = JSON.parse(${JSON.stringify(JSON.stringify(file)).replace(/\\"/g, '"').replace(/^"|"$/g, "'")});
`;
const at = path.join(OUT, 'pieces.js'), same = fs.existsSync(at) && fs.readFileSync(at, 'utf8') === text;
if (check) { console.log(same ? 'farm-kit/plant matches the Substation Designer.' : 'farm-kit/plant is out of date: run node farm-kit/_build/plant.mjs'); process.exit(same ? 0 : 1); }
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(at, text);
for (const [k, v] of Object.entries(file)) console.log(k.padEnd(14), String(v.n).padStart(5), 'primitives,', String(v.prims.length).padStart(4), 'different', JSON.stringify(v.box));
console.log(`${signs.length} signs on ${SIDE} x ${tall}, pieces.js ${(text.length / 1024).toFixed(0)} KB`);

/* ── The signs' picture, drawn by the Substation Designer in a browser ── */
const { chromium } = createRequire(import.meta.url)('playwright');
const server = http.createServer((q, r) => { const f = path.join(REPO, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><title>signs</title>'); return; } if (!f.startsWith(REPO) || !fs.existsSync(f)) { r.statusCode = 404; r.end(); return; } r.setHeader('content-type', 'text/javascript'); r.end(fs.readFileSync(f)); });
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch(), page = await browser.newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/`);
const url = await page.evaluate(async ([signs, rects, w, h]) => {
  const { drawPic, picPixels } = await import('/substation-designer/builder/js/plates.js'), sheet = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = sheet.getContext('2d');
  x.fillStyle = '#e8e8e4'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high';
  signs.forEach((s, i) => { const [W, H] = picPixels(s), c = Object.assign(document.createElement('canvas'), { width: W, height: H }), r = rects[i]; drawPic(c.getContext('2d'), s, W, H); x.drawImage(c, r[0] - 1, r[1] - 1, r[2] + 2, r[3] + 2); x.drawImage(c, ...r); });
  return sheet.toDataURL('image/webp', 0.86);
}, [signs, rects, SIDE, tall]);
await browser.close(); server.close();
fs.writeFileSync(path.join(OUT, 'signs.webp'), Buffer.from(url.split(',')[1], 'base64'));
