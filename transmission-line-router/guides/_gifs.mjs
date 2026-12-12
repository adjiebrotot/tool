// The guide's animations: four looping GIFs in "How the numbers work" and one in the worked
// example, drawn from the tool's own engine, each in the light and the dark theme, with its last frame alone for a reader who
// turns motion off (prefers-reduced-motion).
//   node transmission-line-router/guides/_gifs.mjs              # all four
//   node transmission-line-router/guides/_gifs.mjs search bends # some
// Writes guides/img/<name>-<light|dark>.gif and its last frame, <name>-<light|dark>-still.gif.
// The engine runs here; the frames are drawn on a canvas in headless Chromium (_gifs-draw.js, in
// the site's own font) and encoded there with gifenc (loadflow-simulator/vendor/gifenc.js).
//   grid    the Bunbury corridor's land use, turned into the cost of a metre
//   moves   the 8, 16 and 32 moves from a cell, what one step costs, a step refused
//   search  the A* search spreading from A to B over the Bunbury corridor, then the grid path
//   bends   a grid path's corners, and the line straightened at three costs of an angle point
//   worked  the Bunbury worked example: the straight line through avoided land, the grid path, the route
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..', '..');
const require = createRequire(import.meta.url);
const T = require(path.join(here, '..', 'tlr-core.js'));

const W = 960;
const OUT = path.join(here, 'img');
const want = process.argv.slice(2);
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
const KEYS = T.LAND.map((t) => t.key);
const TABLE = T.landTable({}, 1000, 40);
const PERM = TABLE.map((t) => (t.avoid ? -1 : Math.round(t.perM)));

/* ── Bunbury: the strip the grid and search animations draw ──────────────────
   The Quick Start as it loads (script.js QUICK.bunbury over its defaults), the corridor turned
   so A (Picton) is on the left and B (Kemerton) on the right, one strip pixel about three 10 m cells. */
const QS = { start: [-33.35077, 115.70126], finish: [-33.15301, 115.76628], buffer: 3000, cell: 0, k: 2,
  buildCost: 1000, row: 40, bendCost: 100000, clearance: 15, approach: 300, land: {} };

function quickStart() {
  const data = T.decode(JSON.parse(fs.readFileSync(path.join(here, '..', 'qs', 'bunbury.json'), 'utf8')));
  const g0 = T.plan(QS);
  // The search's settled cells, kept as the snapshot in which each cell was first settled.
  const order = new Uint8Array(g0.N).fill(255);
  let snap = 0;
  const hooks = {
    every: 16000,
    search(explored, reach, done) {
      for (let i = 0; i < done.length; i++) if (done[i] && order[i] === 255) order[i] = snap;
      snap++;
    },
  };
  const r = T.route(QS, data, hooks);
  const g = r.g, o = r.out;
  for (let i = 0; i < g.N; i++) if (r.res.done[i] && order[i] === 255) order[i] = snap;
  const frames = snap + 1;
  const a = g.cor.a, b = g.cor.b, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, vx = -uy, vy = ux;
  const pad = 150, x0 = -QS.buffer - pad, s = (L + 2 * QS.buffer + 2 * pad) / W;
  const hh = Math.round((2 * QS.buffer + 2 * pad) / s);
  const type = new Uint8Array(W * hh).fill(255), when = new Uint8Array(W * hh).fill(255), open = new Uint8Array(W * hh);
  for (let py = 0; py < hh; py++) for (let px = 0; px < W; px++) {
    const along = x0 + (px + 0.5) * s, across = (hh / 2 - py - 0.5) * s;
    // Inside the corridor: within the buffer of the segment A to B.
    const t = Math.max(0, Math.min(L, along));
    if (Math.hypot(along - t, across) > QS.buffer) continue;
    const x = a[0] + ux * along + vx * across, y = a[1] + uy * along + vy * across;
    const c = Math.floor((x - g.x0) / g.cell), rr = Math.floor((y - g.y0) / g.cell);
    if (c < 0 || rr < 0 || c >= g.W || rr >= g.H) continue;
    const i = rr * g.W + c, k = py * W + px;
    type[k] = r.cst.type[i];
    when[k] = order[i];
    open[k] = isFinite(r.cst.cost[i]) ? 1 : 0;     // the approach zones open some avoided land
  }
  const toPx = (p) => {
    const dx = p[0] - a[0], dy = p[1] - a[1];
    return [+((dx * ux + dy * uy - x0) / s).toFixed(2), +(hh / 2 - (dx * vx + dy * vy) / s).toFixed(2)];
  };
  // A patch of cells to show close up: the place along the route where the cost of a metre
  // varies most (every class of cost but the commonest counts, up to 150 cells each).
  const PN = 130, np = r.res.path.length;
  let best = null;
  for (let q = Math.floor(np * 0.1); q < np * 0.9; q += 10) {
    const ci = r.res.path[q], cc = ci % g.W, cr = (ci - cc) / g.W, n = new Map();
    for (let y = cr - 12; y <= cr + 12; y++) for (let x = cc - 30; x <= cc + 30; x++) {
      if (x < 0 || y < 0 || x >= g.W || y >= g.H) continue;
      const c = r.cst.cost[y * g.W + x];
      n.set(c, (n.get(c) || 0) + 1);
    }
    const v = [...n.values()].sort((p, q2) => q2 - p).slice(1).reduce((t, k) => t + Math.min(k, 150), 0);
    if (!best || v > best.n) best = { n: v, c: cc, r: cr };
  }
  const c0 = Math.max(0, best.c - PN / 2), r0 = Math.max(0, best.r - PN / 2), ptype = new Uint8Array(PN * PN), popen = new Uint8Array(PN * PN);
  for (let y = 0; y < PN; y++) for (let x = 0; x < PN; x++) {
    const i = (r0 + y) * g.W + (c0 + x);
    ptype[y * PN + x] = r.cst.type[i]; popen[y * PN + x] = isFinite(r.cst.cost[i]) ? 1 : 0;
  }
  const patch = { n: PN, type: b64(ptype), open: b64(popen), x: g.x0 + c0 * g.cell - a[0], y: g.y0 + r0 * g.cell - a[1] };
  // The worked example: where the straight line A to B crosses avoided land, as runs of strip pixels.
  const avoid = [];
  let run = null;
  for (let px = 0; px < W; px++) {
    const along = x0 + (px + 0.5) * s;
    let hit = false;
    if (along >= 0 && along <= L) {
      const c = Math.floor((a[0] + ux * along - g.x0) / g.cell), rr = Math.floor((a[1] + uy * along - g.y0) / g.cell);
      hit = c >= 0 && rr >= 0 && c < g.W && rr < g.H && (r.cst.pen[rr * g.W + c] === 1 || !isFinite(r.cst.cost[rr * g.W + c]));
    }
    if (hit && !run) run = [px, px + 1];
    else if (hit) run[1] = px + 1;
    else if (run) { avoid.push(run); run = null; }
  }
  if (run) avoid.push(run);
  const worked = {
    avoid, straight: L, blocked: o.straight.avoided + o.straight.blocked, gridLength: o.gridLength, gridCost: o.gridCost,
    length: o.length, lineCost: o.lineCost, angles: o.angles.count, bendCost: o.bendCost, bend: QS.bendCost, cost: o.cost, k: QS.k,
    corners: o.line.slice(1, -1).map((ll) => toPx(g.cor.P.fwd(ll[0], ll[1]))),
  };
  const si = r.res.path[0], fi = r.res.path[r.res.path.length - 1];
  const dij = T.search(g, r.cst.cost, 0, si, fi, QS.k);
  return {
    h: hh, type: b64(type), when: b64(when), open: b64(open), frames,
    path: r.res.path.map((i) => toPx(T.centre(g, i))),
    line: o.line.map((ll) => toPx(g.cor.P.fwd(ll[0], ll[1]))),
    patch, worked, ux, uy, s, x0, a: toPx(a), b: toPx(b), every: hooks.every, explored: o.explored, dijkstra: dij.explored, inside: o.grid.inside, cell: g.cell,
  };
}

/* ── Bends: a small grid with big cells, so each corner shows ─────────────────
   48 by 22 cells of 50 m: open land, a village (avoided), two woods, a road and an old line
   that winds, cheaper to follow than open land. The search uses 16 moves; the line is
   straightened at three costs of an angle point. */
const BENDS = (process.env.BENDS || "0,15000,100000").split(",").map(Number);
function bendsCase() {
  const CW = 48, CH = 22, cell = 50;
  const g = { W: CW, H: CH, N: CW * CH, cell, x0: 0, y0: 0 };
  const id = (k) => KEYS.indexOf(k);
  const type = new Uint8Array(g.N).fill(id('open'));
  const inE = (c, r, cx, cy, rx, ry) => ((c - cx) / rx) ** 2 + ((r - cy) / ry) ** 2 <= 1;
  for (let r = 0; r < CH; r++) for (let c = 0; c < CW; c++) {
    const i = r * CW + c;
    if (inE(c, r, 24, 13, 5, 5)) type[i] = id('residential');
    else if (inE(c, r, 36, 5, 6, 3.5) || inE(c, r, 10, 17, 6, 3.5)) type[i] = id('forest');
  }
  const lineRow = (c) => Math.round(5 + c * 0.2 + 2.5 * Math.sin(c / 4.5));
  for (let c = 0; c < CW; c++) {
    // Each column from the row it left the last one at, so the line has no gaps.
    const r1 = lineRow(c), r0 = c ? lineRow(c - 1) : r1;
    for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) {
      const i = r * CW + c;
      if (r >= 0 && r < CH && type[i] !== id('residential')) type[i] = id('powerline');
    }
  }
  for (let r = 0; r < CH; r++) { const i = r * CW + 15; if (type[i] !== id('residential')) type[i] = id('minorroad'); }
  const cost = new Float32Array(g.N);
  let min = Infinity;
  for (let i = 0; i < g.N; i++) { cost[i] = TABLE[type[i]].perM; if (cost[i] < min) min = cost[i]; }
  const s = 6 * CW + 1, t = 16 * CW + 46;
  const res = T.search(g, cost, min, s, t, 2);
  const corners = [];
  for (let i = 1; i < res.path.length - 1; i++)
    if (res.path[i] - res.path[i - 1] !== res.path[i + 1] - res.path[i]) corners.push(i);
  const cst = { cost, type };
  const lines = BENDS.map((bc) => {
    const pts = T.straighten(g, cost, res.path, bc);
    const m = T.measure(g, cst, pts), n = T.anglePoints(pts).count;
    return { bend: bc, pts: pts.map((p) => [p[0] / cell, p[1] / cell]), bends: n, line: m.cost, total: m.cost + bc * n, length: m.length };
  });
  return {
    W: CW, H: CH, cell, type: Array.from(type),
    path: res.path.map((i) => [(i % CW) + 0.5, Math.floor(i / CW) + 0.5]), corners,
    gridCost: res.cost, lines,
  };
}

/* ── Render ─────────────────────────────────────────────────────────────────── */
const NAMES = ['grid', 'moves', 'search', 'bends', 'worked'];
const todo = want.length ? NAMES.filter((n) => want.includes(n)) : NAMES;
if (!todo.length) { console.error('Unknown animation: ' + want.join(' ')); process.exit(1); }

const payload = { land: T.LAND.map((t, i) => ({ key: t.key, name: t.name, perM: PERM[i] })) };
if (todo.includes('grid') || todo.includes('search') || todo.includes('worked')) { console.log('Solving Bunbury…'); payload.qs = quickStart(); }
if (todo.includes('bends')) payload.bends = bendsCase();
if (todo.includes('moves')) payload.moves = [1, 2, 3].map((k) => T.moves(k).map((m) => ({ dx: m.dx, dy: m.dy, mid: m.mid })));
if (process.env.DRY) {
  const p = payload;
  if (p.qs) console.log('Worked: straight', Math.round(p.qs.worked.straight), 'm, avoided', Math.round(p.qs.worked.blocked), 'm in', p.qs.worked.avoid.length, 'runs | grid', Math.round(p.qs.worked.gridLength), Math.round(p.qs.worked.gridCost), '| line', Math.round(p.qs.worked.length), Math.round(p.qs.worked.lineCost), '|', p.qs.worked.angles, 'angle points, route', Math.round(p.qs.worked.cost));
  if (p.qs) console.log('Bunbury', p.qs.frames, 'frames,', p.qs.explored, 'settled, Dijkstra', p.qs.dijkstra, 'of', p.qs.inside, '| strip', W + '×' + p.qs.h);
  if (p.bends) console.log('Bends', p.bends.path.length, 'cells,', p.bends.corners.length, 'corners, grid', Math.round(p.bends.gridCost), p.bends.lines.map((l) => `${l.bend}: ${l.bends} bends, line ${Math.round(l.line)} total ${Math.round(l.total)}`).join(' | '));
  process.exit(0);
}

const { chromium } = require('playwright');
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
const TYPES = { '.js': 'text/javascript', '.woff2': 'font/woff2' };
await page.route('http://gif.local/**', (route) => {
  const u = new URL(route.request().url());
  if (u.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><meta charset="utf-8"><body></body>' });
  const f = path.join(ROOT, decodeURIComponent(u.pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
  route.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
});
page.on('console', (m) => { if (m.type() === 'error') console.error('page:', m.text()); });
page.on('pageerror', (e) => console.error('page:', e.message));
await page.goto('http://gif.local/');
await page.addScriptTag({ url: 'http://gif.local/transmission-line-router/guides/_gifs-draw.js', type: 'module' });
await page.waitForFunction(() => window.GIFS && window.GIFS.ready, null, { timeout: 15000 });
await page.evaluate((p) => window.GIFS.setData(p), payload);
for (const name of todo) for (const theme of ['light', 'dark']) {
  const t0 = Date.now();
  const r = await page.evaluate(([n, th]) => window.GIFS.render(n, th), [name, theme]);
  fs.writeFileSync(path.join(OUT, `${name}-${theme}.gif`), Buffer.from(r.gif, 'base64'));
  fs.writeFileSync(path.join(OUT, `${name}-${theme}-still.gif`), Buffer.from(r.still, 'base64'));
  console.log(`${name}-${theme}: ${r.frames} frames, ${(r.gif.length * 0.75 / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
await browser.close();
