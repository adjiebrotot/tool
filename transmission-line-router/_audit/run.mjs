// Audit of the routing engine (tlr-core.js) by independent replay.
//   node transmission-line-router/_audit/run.mjs
// Each section rebuilds what the engine computes by a separate, plainer route and compares:
//   moves      the neighbourhood: 8, 16, 32 moves, each a primitive vector on its ring
//   cells      the cells a move passes through, against a fine walk along the segment
//   cost       a metre on each land: building × factor + price × easement, avoided adds 10^15
//   search     A* against a textbook Dijkstra on random grids with walls: the same least cost
//   measure    a polyline's length and cost on a uniform grid
//   straight   straightening on open ground: one span, no angle points; never dearer than the grid path
//   quickstart the three Quick Starts solve, and the route never crosses avoided land outside the approach zones
//   ground     bare rock, scree and sand: read from OpenStreetMap, under every other area, open land's cost when priced so
//   slope      the ground's slope: Terrarium decoding, a tilted plane's slope, the cost model, the baked files, the Quick Starts
//   mask       the baked land and sea file: known land, sea and lake points read right
//   first      the first pass: Perth to Sydney goes round the Bight, its sections join end to end
//   avoid      avoided land closing the corridor is crossed at its narrowest; the cost is as built, the stretch marked
//   learn      the first pass learns a reserve it did not know from a section that crossed it
//   custom     the reader's own land types: drawn areas take the place of the map's land, lines and
//              buildings, at their own cost; avoided ones are gone round; none changes nothing
//   clearance  each avoided land type's clearance against a brute-force distance: the zone reaches as
//              far as it should, over cheaper land only, and is gone round; land not avoided keeps none
//   towers     the towers (tlr-towers.js): the conductor's tension, the programme against every
//              possible placement on small random profiles, and what is broken when nothing fits
//   lines      the three Quick Starts with towers: every limit worked out again from the towers alone,
//              on a true catenary with the ground every 5 m, and where each tower stands
//              (lines-bunbury, lines-hunter and lines-java run one each)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const T = require(path.join(here, '..', 'tlr-core.js'));
const W = require(path.join(here, '..', 'tlr-towers.js'));
let pass = 0, fail = 0;
const check = (name, ok, info) => { if (ok) pass++; else fail++; console.log(`${ok ? '  PASS' : '✗ FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
const close = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
const only = process.argv.slice(2);
const run = (s) => !only.length || only.includes(s);

// A small seeded random source, so a failure repeats.
let seed = 12345;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

/* ── moves ── */
if (run('moves')) {
  const gcd = (a, b) => b ? gcd(b, a % b) : Math.abs(a);
  for (const [k, n] of [[1, 8], [2, 16], [3, 32]]) {
    const mv = T.moves(k);
    check(`moves k=${k}: ${n} moves`, mv.length === n, String(mv.length));
    const want = new Set();
    for (let x = -k; x <= k; x++) for (let y = -k; y <= k; y++) {
      if (!x && !y) continue;
      if (gcd(x, y) !== 1) continue;
      want.add(x + ',' + y);
    }
    const got = new Set(mv.map((m) => m.dx + ',' + m.dy));
    check(`moves k=${k}: every primitive vector within ${k} cells, no other`, want.size === got.size && [...want].every((v) => got.has(v)));
    check(`moves k=${k}: lengths`, mv.every((m) => close(m.len, Math.hypot(m.dx, m.dy))));
  }
}

/* ── cells ── */
if (run('cells')) {
  // The cells whose interior the segment from (0,0) to (dx,dy) enters, by a fine walk that skips
  // points within a hair of a cell edge in both axes (a corner touch has no length).
  const walk = (dx, dy) => {
    const set = new Map(), N = 20000;
    for (let s = 1; s < N; s++) {
      const t = s / N, x = t * dx, y = t * dy;
      const fx = Math.abs(x - Math.round(x)), fy = Math.abs(y - Math.round(y));
      if (Math.abs(fx - 0.5) < 1e-3 && Math.abs(fy - 0.5) < 1e-3) continue;
      const c = [Math.round(x), Math.round(y)];
      if ((c[0] === 0 && c[1] === 0) || (c[0] === dx && c[1] === dy)) continue;
      set.set(c.join(','), true);
    }
    return [...set.keys()].sort();
  };
  for (const m of T.moves(3)) {
    const got = m.mid.map((p) => p.join(',')).sort(), want = walk(m.dx, m.dy);
    check(`cells of move (${m.dx}, ${m.dy})`, JSON.stringify(got) === JSON.stringify(want), got.join(' ') + ' vs ' + want.join(' '));
  }
  // Symmetry: the mirror of a move passes the mirrored cells.
  const mv = T.moves(3), key = (m) => m.dx + ',' + m.dy;
  const by = new Map(mv.map((m) => [key(m), m]));
  const sym = mv.every((m) => {
    const o = by.get(-m.dx + ',' + m.dy);
    const a = m.mid.map((p) => (-p[0]) + ',' + p[1]).sort().join(' '), b = o.mid.map((p) => p.join(',')).sort().join(' ');
    return a === b;
  });
  check('cells mirror with their move (left-right)', sym);
}

/* ── cost ── */
if (run('cost')) {
  const tab = T.landTable({ forest: { factor: 2, price: 7 }, crop: { avoid: true } }, 1000, 40);
  const f = tab.find((t) => t.key === 'forest'), c = tab.find((t) => t.key === 'crop'), o = tab.find((t) => t.key === 'open');
  check('forest with its own factor and price', f.perM === 1000 * 2 + 7 * 40, String(f.perM));
  check('crop avoided adds the penalty, keeps its open price', c.pen === T.AVOID_PENALTY && c.perM === c.open + T.AVOID_PENALTY && c.open === 1000 * 1.1 + 6 * 40, String(c.open));
  check('the penalty is at least 10^15, more than any detour in rials', T.AVOID_PENALTY >= 1e15 && f.pen === 0);
  check('open land at the defaults', o.perM === 1120, String(o.perM));
  const def = T.landTable({}, 1000, 40);
  check('residential, special, protected and building avoided by default',
    ['residential', 'special', 'protected', 'building'].every((k) => def.find((t) => t.key === k).avoid) &&
    def.filter((t) => t.avoid).length === 4);
}

/* ── search ── */
// A grid object as the engine reads it (W, H, N, cell), with costs set by hand.
const grid = (W, H, cell) => ({ W, H, N: W * H, cell, x0: 0, y0: 0 });
// Textbook Dijkstra with the same edge weights, written apart from the engine.
function dijkstra(g, cost, s, t, k) {
  const mv = T.moves(k), dist = new Float64Array(g.N).fill(Infinity), done = new Uint8Array(g.N);
  dist[s] = 0;
  for (;;) {
    let u = -1, best = Infinity;
    for (let i = 0; i < g.N; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u < 0 || u === t) break;
    done[u] = 1;
    const uc = u % g.W, ur = (u - uc) / g.W;
    for (const m of mv) {
      const vc = uc + m.dx, vr = ur + m.dy;
      if (vc < 0 || vr < 0 || vc >= g.W || vr >= g.H) continue;
      const v = vr * g.W + vc;
      if (cost[v] === Infinity || cost[u] === Infinity) continue;
      let sum = 0.5 * (cost[u] + cost[v]), n = 1, blocked = false;
      for (const p of m.mid) { const c = cost[(ur + p[1]) * g.W + uc + p[0]]; if (c === Infinity) { blocked = true; break; } sum += c; n++; }
      if (blocked) continue;
      const nd = dist[u] + m.len * g.cell * sum / n;
      if (nd < dist[v]) dist[v] = nd;
    }
  }
  return dist[t];
}
if (run('search')) {
  let same = 0, trials = 0, worst = 0;
  for (let trial = 0; trial < 60; trial++) {
    const W = 14 + Math.floor(rnd() * 10), H = 10 + Math.floor(rnd() * 10), g = grid(W, H, 10);
    const cost = new Float32Array(g.N);
    let min = Infinity;
    for (let i = 0; i < g.N; i++) { cost[i] = rnd() < 0.18 ? Infinity : Math.fround(900 + Math.floor(rnd() * 2000)); if (cost[i] < min) min = cost[i]; }
    const s = 0, t = g.N - 1; cost[s] = 1000; cost[t] = 1000;
    const k = 1 + (trial % 3);
    const a = T.search(g, cost, Math.min(min, 1000), s, t, k);
    const d = dijkstra(g, cost, s, t, k);
    trials++;
    if ((!a.found && d === Infinity) || (a.found && close(a.cost, d, 1e-9))) same++;
    else worst = Math.max(worst, Math.abs((a.cost || Infinity) - d));
  }
  check(`A* equals Dijkstra on ${trials} random grids with walls (8, 16 and 32 moves)`, same === trials, `${same}/${trials}, worst ${worst}`);
  // A wall with one gap: the path goes through the gap.
  const g = grid(30, 20, 5), cost = new Float32Array(g.N).fill(1000);
  for (let r = 0; r < 20; r++) if (r !== 3) cost[r * 30 + 15] = Infinity;
  const res = T.search(g, cost, 1000, 10 * 30 + 2, 10 * 30 + 27, 2);
  check('a wall with one gap: the path uses the gap', res.found && res.path.some((i) => i === 3 * 30 + 15));
  // A diagonal never slips between two walls that meet at a corner (a 4-connected line).
  const g2 = grid(10, 10, 5), c2 = new Float32Array(g2.N).fill(1000);
  for (let i = 0; i < 10; i++) { c2[i * 10 + i] = Infinity; if (i < 9) c2[i * 10 + i + 1] = Infinity; }
  const r2 = T.search(g2, c2, 1000, 9 * 10 + 0, 0 * 10 + 9, 3);
  check('no route through a 4-connected staircase wall', !r2.found);
}

/* ── measure ── */
if (run('measure')) {
  const g = grid(100, 100, 10), cost = new Float32Array(g.N).fill(1500), type = new Uint8Array(g.N);
  const m = T.measure(g, { cost, type }, [[55, 55], [555, 255], [855, 755]]);
  const L = Math.hypot(500, 200) + Math.hypot(300, 500);
  check('measure: length of a two-span line', close(m.length, L, 1e-9), m.length.toFixed(3));
  check('measure: cost on uniform land is length × cost', close(m.cost, L * 1500, 1e-6), m.cost.toFixed(1));
  check('measure: nothing blocked', m.blocked === 0);
}

/* ── straight ── */
if (run('straight')) {
  const g = grid(200, 120, 10), cost = new Float32Array(g.N).fill(1000);
  const s = 20 * 200 + 5, t = 100 * 200 + 190;
  const res = T.search(g, cost, 1000, s, t, 2);
  const pts = T.straighten(g, cost, res.path, 50000);
  check('open ground: one straight span', pts.length === 2 && T.anglePoints(pts).count === 0, pts.length + ' points');
  // Land that costs nothing and bends that cost nothing: every path ties, and the shortest wins.
  const c0 = new Float32Array(g.N).fill(0), r0 = T.search(g, c0, 0, s, t, 2), p0 = T.straighten(g, c0, r0.path, 0);
  const straight = Math.hypot(185, 80) * 10, gl = T.measure(g, { cost: c0, type: new Uint8Array(g.N) }, r0.path.map((i) => [(i % 200 + 0.5) * 10, (Math.floor(i / 200) + 0.5) * 10])).length;
  check('every cost 0: the grid path is as short as the moves allow, then one straight span', r0.found && gl < straight * 1.03 && p0.length === 2, `${gl.toFixed(0)} m against ${straight.toFixed(0)} m, ${p0.length} points`);
  // With an obstacle, the straightened line with its bends is never dearer than the grid path with its own.
  const c2 = new Float32Array(g.N).fill(1000);
  for (let r = 0; r < 100; r++) for (let c = 90; c < 100; c++) c2[r * 200 + c] = Infinity;
  const r2 = T.search(g, c2, 1000, s, t, 2);
  for (const bend of [0, 20000, 200000]) {
    const p2 = T.straighten(g, c2, r2.path, bend);
    const line = T.measure(g, { cost: c2, type: new Uint8Array(g.N) }, p2);
    const gp = r2.path.map((i) => [(i % 200 + 0.5) * 10, (Math.floor(i / 200) + 0.5) * 10]);
    const gm = T.measure(g, { cost: c2, type: new Uint8Array(g.N) }, gp);
    const lineTotal = line.cost + bend * T.anglePoints(p2).count, gridTotal = gm.cost + bend * T.anglePoints(gp).count;
    check(`round an obstacle at ${bend} a bend: not blocked, not dearer than the grid path`,
      line.blocked === 0 && lineTotal <= gridTotal + 1e-6, `${(lineTotal / 1e3).toFixed(1)}k vs ${(gridTotal / 1e3).toFixed(1)}k, ${T.anglePoints(p2).count} bends`);
  }
}

/* ── quickstart ── */
if (run('quickstart')) {
  const QS = {
    bunbury: { start: [-33.35077, 115.70126], finish: [-33.15301, 115.76628], buffer: 3000, approach: 300, clearance: 15 },
    hunter: { start: [-32.39912, 150.94525], finish: [-32.53131, 151.07635], buffer: 4000, approach: 300, clearance: 30 },
    java: { start: [-6.86437, 107.35376], finish: [-6.83953, 107.48860], buffer: 3000, approach: 300, clearance: 15 },
  };
  for (const [k, q] of Object.entries(QS)) {
    const data = T.decode(JSON.parse(fs.readFileSync(path.join(here, '..', 'qs', k + '.json'), 'utf8')));
    const p = Object.assign({ cell: 0, k: 2, buildCost: 1000, row: 40, bendCost: 100000, land: {} }, q);
    const r = T.route(p, data, {});
    const o = r.out;
    check(`${k}: a route is found`, o.found, o.reason || '');
    if (!o.found) continue;
    const parts = o.buildPart + o.landPart + o.bendCost;
    check(`${k}: construction + land + bends = the total`, close(parts, o.cost, 1e-9), `${parts} vs ${o.cost}`);
    check(`${k}: the line is no dearer than the grid path plus its bends`, o.lineCost <= o.gridCost + o.bendCost + 1e-6);
    check(`${k}: length by land adds up to the length`, close(o.byType.reduce((a, b) => a + b, 0), o.length, 1e-6));
    // Avoided land on the route lies inside the approach zones only.
    const P = T.makeProj((q.start[0] + q.finish[0]) / 2, (q.start[1] + q.finish[1]) / 2);
    const A = P.fwd(q.start[0], q.start[1]), B = P.fwd(q.finish[0], q.finish[1]);
    let outside = 0;
    const pts = o.line.map(([la, lo]) => P.fwd(la, lo));
    const avoided = new Set(o.table.map((t, i) => t.avoid ? i : -1).filter((i) => i >= 0));
    const g = r.g, step = g.cell / 4;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / step));
      for (let s = 0; s < n; s++) {
        const f = (s + 0.5) / n, x = ax + f * (bx - ax), y = ay + f * (by - ay);
        const [c, rr] = T.cellOf(g, ...gridXY(g, r, x, y, q));
        const ty = r.cst.type[rr * g.W + c];
        if (avoided.has(ty) && Math.min(Math.hypot(x - A[0], y - A[1]), Math.hypot(x - B[0], y - B[1])) > q.approach + 2 * g.cell) outside += L / n;
      }
    }
    check(`${k}: the engine's own measure finds no avoided cell on the line`, o.blocked === 0 && o.avoided === 0 && o.penaltyPart === 0, o.avoided + ' m');
    const rows = o.byBuild.reduce((x, y) => x + y, 0) + o.bySlope.reduce((x, y) => x + y, 0) + o.byLand.reduce((x, y) => x + y, 0);
    check(`${k}: the cost breakdown's rows add up to the line's cost`, close(rows, o.lineCost, 1e-9), `${rows} vs ${o.lineCost}`);
    // Replayed from the exported coordinates (rounded), a span may graze a cell corner: allow one cell.
    check(`${k}: replayed, no avoided land crossed outside the approach zones`, outside < g.cell, outside.toFixed(1) + ' m');
  }
}

/* ── ground ── */
if (run('ground')) {
  const k = (tags) => (T.classify(tags) || [])[0];
  check('ground: natural=bare_rock, scree, sand read as rock, scree, sand', k({ natural: 'bare_rock' }) === 'rock' && k({ natural: 'scree' }) === 'scree' && k({ natural: 'sand' }) === 'sand');
  check('ground: the Overpass query asks for them', /bare_rock\|scree\|sand/.test(T.overpassQuery([0, 0, 1, 1], false)));
  // A square of rock half under a forest: the forest wins where they overlap, as it did when rock was open land.
  const cor = T.corridor([-33, 115], [-33, 115.02], 1000), g = T.makeGrid(cor, 20), P = cor.P;
  const sq = (x0, y0, x1, y1) => { const a = P.inv(x0, y0), b = P.inv(x1, y1); return [a[1], a[0], b[1], a[0], b[1], b[0], a[1], b[0], a[1], a[0]]; };
  const L = T.rasterise(g, { f: [['rock', 0, [sq(200, -300, 800, 300)]], ['forest', 0, [sq(500, -300, 1100, 300)]]], b: [] }, {});
  const at = (x, y) => { const c = T.cellOf(g, x, y); return T.LAND[L.area[c[1] * g.W + c[0]]].key; };
  check('ground: rock alone where only rock is mapped', at(300, 0) === 'rock', at(300, 0));
  check('ground: forest over rock where both are', at(650, 0) === 'forest', at(650, 0));
  // Rock priced as open land costs what open land costs: a save from before keeps its answer.
  const tab = T.landTable({ rock: { factor: 1, price: 3, avoid: false } }, 1000, 40);
  check('ground: rock at open land\'s figures costs open land\'s metre', tab[T.BY_KEY.rock.id].perM === tab[T.BY_KEY.open.id].perM);
  check('ground: rock, scree and sand are not avoided by default', ['rock', 'scree', 'sand'].every((x) => !T.landTable({}, 1000, 40)[T.BY_KEY[x].id].avoid));
}

/* ── slope ── */
if (run('slope')) {
  // Terrarium, by hand: (128, 0, 0) is 0 m, (128, 100, 128) is 100.5 m, (127, 255, 0) is -1 m.
  const px = new Uint8Array([128, 0, 0, 255, 128, 100, 128, 255, 127, 255, 0, 255]);
  const z = T.terrarium(px);
  check('slope: Terrarium pixels to metres', z[0] === 0 && z[1] === 100.5 && z[2] === -1, Array.from(z).join(', '));
  // Pixels: latPx and lonPx against the textbook Web Mercator.
  const lat = -32.45, lon = 151.0, Z = 12, n = 256 * 2 ** Z;
  const yWant = (1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * n;
  check('slope: latitude to Mercator pixel', close(T.latPx(lat, Z), yWant, 1e-12), T.latPx(lat, Z) + ' vs ' + yWant);
  check('slope: longitude to Mercator pixel', close(T.lonPx(lon, Z), (lon + 180) / 360 * n, 1e-12));
  // A tilted plane: 12 m up per 100 m east and 5 m up per 100 m north is a 13% slope everywhere.
  const cor = T.corridor([lat, lon], [lat - 0.02, lon + 0.03], 800), g = T.makeGrid(cor, 25);
  const x0 = Math.floor(T.lonPx(cor.bbox[1], Z)) - 4, y0 = Math.floor(T.latPx(cor.bbox[2], Z)) - 4;
  const w = Math.ceil(T.lonPx(cor.bbox[3], Z)) + 4 - x0, h = Math.ceil(T.latPx(cor.bbox[0], Z)) + 4 - y0;
  const data = new Float32Array(w * h), R = 6378137;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const lo = (x0 + c + 0.5) / n * 360 - 180, la = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y0 + r + 0.5) / n))) * 180 / Math.PI;
    const e = (lo - lon) * Math.PI / 180 * R * Math.cos(lat * Math.PI / 180), nn = (la - lat) * Math.PI / 180 * R;
    data[r * w + c] = 500 + 0.12 * e + 0.05 * nn;
  }
  const dem = { z: Z, x0, y0, w, h, data };
  const inside = new Uint8Array(g.N).fill(1), sl = T.cellSlopes(g, dem, inside);
  let worst = 0;
  for (let i = 0; i < g.N; i++) worst = Math.max(worst, Math.abs(sl[i] - 0.13));
  check('slope: a tilted plane reads 13% under every cell', worst < 0.0015, 'worst off by ' + (worst * 100).toFixed(3) + ' points');
  // Tiles assembled into a mosaic read the same as the mosaic itself.
  const tiles = {};
  for (const [tx, ty] of T.demTiles(cor.bbox, Z)) {
    const t = new Float32Array(65536).fill(NaN);
    for (let r = 0; r < 256; r++) for (let c = 0; c < 256; c++) { const gx = tx * 256 + c - x0, gy = ty * 256 + r - y0; if (gx >= 0 && gy >= 0 && gx < w && gy < h) t[r * 256 + c] = data[gy * w + gx]; }
    tiles[tx + '/' + ty] = t;
  }
  const m2 = T.demMosaic({ z: Z, tiles }, cor.bbox), probe = [lat - 0.01, lon + 0.015];
  check('slope: tiles and mosaic give the same elevation', close(T.elevation(m2, ...probe), T.elevation(dem, ...probe), 1e-6), T.elevation(m2, ...probe).toFixed(3));
  // The baked file keeps a decimetre.
  const back = T.decodeDem(T.encodeDem(dem));
  let err = 0; for (let i = 0; i < data.length; i++) err = Math.max(err, Math.abs(back.data[i] - data[i]));
  check('slope: the baked format round-trips to 5 cm', err <= 0.05 + 1e-6, err.toFixed(4) + ' m');
  // The cost model: construction times the terrain class's factor, land as it was, too steep
  // avoided, water flat.
  const to = T.terrainOpts({ slope: 'on', maxSlope: 40 });
  check('slope: the defaults are rolling 8%, hilly 15%, mountainous 25%', to.classes.map((x) => x.pct + ':' + x.factor).join(' ') === '8:1.2 15:1.35 25:1.5' && to.max === 0.4, to.classes.map((x) => x.pct + ':' + x.factor).join(' '));
  const lo = T.terrainOpts({ slopeRolling: '20', slopeHilly: '15', slopeMountain: '25' }).classes;
  check('slope: a row that starts below the one before starts there, so the one before has no width', lo.map((x) => x.pct).join() === '20,20,25', lo.map((x) => x.pct).join());
  const tie = T.costs({ area: new Uint8Array(1), line: new Uint8Array(1).fill(255), bld: new Uint8Array(1), inside: new Uint8Array(1).fill(1) }, T.landTable({}, 1000, 40), { slope: new Float32Array([0.2]), classes: lo, max: 0 });
  check('slope: on a tie the later row wins', tie.cost[0] === Math.fround(1350 + 120), String(tie.cost[0]));
  check('slope: Flat has no terrain', T.terrainOpts({ slope: 'off' }) === null);
  const N = 6, layers = { area: new Uint8Array([0, 0, 0, 0, 0, T.BY_KEY.water.id]), line: new Uint8Array(N).fill(255), bld: new Uint8Array(N), inside: new Uint8Array(N).fill(1) };
  const tab = T.landTable({}, 1000, 40), slope = new Float32Array([0.079, 0.08, 0.2, 0.3, 0.5, 0.9]);
  const c = T.costs(layers, tab, { slope, classes: to.classes, max: to.max });
  check('slope: just under rolling costs what flat ground did', c.cost[0] === Math.fround(1000 + 3 * 40), String(c.cost[0]));
  check('slope: 8% is rolling, ×1.2 on construction only', c.cost[1] === Math.fround(1200 + 120), String(c.cost[1]));
  check('slope: 20% is hilly and 30% mountainous', c.cost[2] === Math.fround(1350 + 120) && c.cost[3] === Math.fround(1500 + 120), c.cost[2] + ', ' + c.cost[3]);
  check('slope: 50% over a 40% limit adds the penalty', c.cost[4] === Math.fround(1500 + 120 + T.AVOID_PENALTY) && c.steep[4] === 1 && c.pen[4] === 2, String(c.cost[4]));
  check('slope: a lake keeps no slope', c.cost[5] === Math.fround(2500) && !c.steep[5], String(c.cost[5]));
  check('slope: no terrain is the flat cost table', T.costs(layers, tab).cost[1] === Math.fround(1120));
  // The Quick Starts over their baked ground.
  const QS = {
    bunbury: { start: [-33.35077, 115.70126], finish: [-33.15301, 115.76628], buffer: 3000, approach: 300, clearance: 15 },
    hunter: { start: [-32.39912, 150.94525], finish: [-32.53131, 151.07635], buffer: 4000, approach: 300, clearance: 30 },
    java: { start: [-6.86437, 107.35376], finish: [-6.83953, 107.48860], buffer: 3000, approach: 300, clearance: 15 },
  };
  for (const [k, q] of Object.entries(QS)) {
    const data = T.decode(JSON.parse(fs.readFileSync(path.join(here, '..', 'qs', k + '.json'), 'utf8')));
    const dm = T.decodeDem(new Uint8Array(fs.readFileSync(path.join(here, '..', 'qs', k + '-dem.bin'))));
    const base = Object.assign({ cell: 0, k: 2, buildCost: 1000, row: 40, bendCost: 100000, land: {} }, q);
    const covered = [q.start, q.finish].every((e) => isFinite(T.elevation(dm, e[0], e[1])));
    check(`${k}: the baked ground covers both ends`, covered);
    const off = T.route(Object.assign({ slope: 'off' }, base), data, { dem: dm }).out, flat = T.route(base, data, {}).out;
    check(`${k}: Slope Flat gives the flat answer`, off.cost === flat.cost && off.terrain.status === 'off');
    const r = T.route(Object.assign({ slope: 'on', maxSlope: 40 }, base), data, { dem: dm }), o = r.out;
    check(`${k}: a route over the ground is found`, o.found, o.reason || '');
    if (!o.found) continue;
    check(`${k}: construction (slope in it) + land + bends = the total`, close(o.buildPart + o.landPart + o.bendCost, o.cost, 1e-9) && o.penaltyPart === 0 && o.slopePart >= 0 && o.slopePart < o.buildPart);
    check(`${k}: the slope rows by ground add up to the slope part`, close(o.terrain.byClassSlope.reduce((x, y) => x + y, 0), o.slopePart, 1e-6));
    check(`${k}: the slope costs at least nothing, so the ground never makes the line cheaper`, o.cost >= flat.cost - 1e-6, Math.round(o.cost - flat.cost) + ' more');
    // Steep ground on the line lies inside the approach zones only.
    const P = T.makeProj((q.start[0] + q.finish[0]) / 2, (q.start[1] + q.finish[1]) / 2);
    const A = P.fwd(q.start[0], q.start[1]), B = P.fwd(q.finish[0], q.finish[1]), g = r.g, pts = o.line.map(([la, lo]) => P.fwd(la, lo));
    let steep = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay), nS = Math.max(1, Math.ceil(L / (g.cell / 4)));
      for (let s2 = 0; s2 < nS; s2++) {
        const f = (s2 + 0.5) / nS, x = ax + f * (bx - ax), y = ay + f * (by - ay), [cc, rr] = T.cellOf(g, ...gridXY(g, r, x, y, q));
        if (r.cst.steep[rr * g.W + cc] && Math.min(Math.hypot(x - A[0], y - A[1]), Math.hypot(x - B[0], y - B[1])) > q.approach + 2 * g.cell) steep += L / nS;
      }
    }
    check(`${k}: replayed, no ground over 40% crossed outside the approach zones`, steep < g.cell, steep.toFixed(1) + ' m');
    const cls = o.terrain.byClass, sum = cls.reduce((x, y) => x + y, 0);
    check(`${k}: the terrain classes add up to the route`, close(sum, o.length, 1e-6), cls.map((v) => (v / 1000).toFixed(2)).join(' / ') + ' km');
    check(`${k}: an elevation for every angle point`, o.lineZ.length === o.line.length && o.lineZ.every((v) => v != null));
  }
}

// The grid is in the corridor's own projection; a point from ours is mapped through lat, lon.
function gridXY(g, r, x, y, q) {
  const P = T.makeProj((q.start[0] + q.finish[0]) / 2, (q.start[1] + q.finish[1]) / 2);
  const [la, lo] = P.inv(x, y);
  return g.cor.P.fwd(la, lo);
}

/* ── long: a long diagonal corridor turns its grid, and its land use comes in parts ── */
if (run('long')) {
  const a = [-31.9559, 115.8606], b = [-30.7464, 121.4732];   // Perth to Kalgoorlie
  const cor = T.corridor(a, b, 3000), flat = T.corridor([-31.95, 115.86], [-31.80, 115.90], 3000);
  check('long: a long diagonal corridor turns its plane', Math.abs(cor.P.rot) > 0.1, cor.P.rot.toFixed(3) + ' rad');
  check('long: a short corridor keeps it north up', flat.P.rot === 0);
  const q = cor.P.inv(...cor.P.fwd(-31.1, 119.2));
  check('long: the turned plane maps back to the same place', close(q[0], -31.1, 1e-12) && close(q[1], 119.2, 1e-12));
  check('long: the ends lie on the plane\'s x axis', Math.abs(cor.a[1]) < 1e-6 && Math.abs(cor.b[1]) < 1e-6);
  const g = T.makeGrid(cor, T.autoCell(cor));
  check('long: the turned grid stays under the cell budget', g.N <= 2e6, g.W + ' × ' + g.H + ' of ' + g.cell + ' m');
  const t = T.tiles(cor, 3000, 25);
  check('long: the land use comes in parts of at most 3,000 km²', t && t.boxes.every((x) => T.boxKm2(x) <= 3000), t && t.boxes.length + ' parts, ' + Math.round(t.km2) + ' km²');
  let missed = 0;
  for (let i = 0; i <= 400; i++) for (const off of [-2900, 0, 2900]) {
    const x = cor.a[0] + (cor.b[0] - cor.a[0]) * i / 400, ll = cor.P.inv(x, off);
    if (!t.boxes.some((bb) => ll[0] >= bb[0] && ll[0] <= bb[2] && ll[1] >= bb[1] && ll[1] <= bb[3])) missed++;
  }
  check('long: the parts cover the whole corridor', missed === 0, missed + ' points outside');
  // A reserve square on the straight line: the route goes round it on the turned grid.
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = 0.012;
  const ring = [m[1] - d, m[0] - d, m[1] + d, m[0] - d, m[1] + d, m[0] + d, m[1] - d, m[0] + d, m[1] - d, m[0] - d];
  const p = { start: a, finish: b, buffer: 3000, approach: 300, clearance: 0, cell: 200, k: 2, buildCost: 1000, row: 40, bendCost: 100000, land: {} };
  const o = T.route(p, { f: [['protected', 0, [ring]]], b: [] }, {}).out;
  check('long: a route is found on the turned grid', o.found, o.reason || '');
  if (o.found) {
    const e0 = o.line[0], e1 = o.line[o.line.length - 1];
    check('long: the line starts and ends at the ends', T.haversine(e0, a) < 1 && T.haversine(e1, b) < 1, T.haversine(e0, a).toFixed(2) + ' m, ' + T.haversine(e1, b).toFixed(2) + ' m');
    check('long: the line goes round the reserve', o.blocked === 0 && o.angles.count >= 1, o.angles.count + ' angle points');
  }
}

/* ── mask ── */
let maskOf = null;
const landDir = path.join(here, '..', 'land');
function loadMask(bbox) {
  const index = JSON.parse(fs.readFileSync(path.join(landDir, 'index.json'), 'utf8')), tiles = {};
  T.maskTiles(index, bbox).forEach((k) => { if (index.tiles[k] === 1) tiles[k] = new Uint8Array(fs.readFileSync(path.join(landDir, k + '.bin'))); });
  return T.makeMask(index, tiles);
}
if (run('mask') || run('first')) maskOf = loadMask([-45, 110, -10, 155]);
if (run('mask')) {
  const pts = [
    ['Alice Springs', -23.70, 133.88, 0], ['inland Perth', -31.95, 116.0, 0], ['Sydney CBD', -33.87, 151.21, 0],
    ['Great Australian Bight', -34.5, 130.0, 1], ['Tasman Sea', -36.0, 155.0, 1], ['Indian Ocean off Perth', -32.0, 113.5, 1],
    ['Lake Eyre', -28.4, 137.3, 2]];
  for (const [name, lat, lon, want] of pts) {
    const m = maskOf.get(lat, lon), cls = m === T.MASK_SEA ? 1 : m === T.MASK_LAKE ? 2 : 0;
    check(`mask: ${name} reads as ${['land', 'sea', 'a lake'][want]}`, cls === want, String(m));
  }
}

/* ── first ── */
if (run('first')) {
  const a = [-31.95, 115.86], b = [-33.87, 151.21];
  const p = { start: a, finish: b, buffer: 3000, approach: 500, clearance: 15, cell: 0, k: 2, buildCost: 1000, row: 40, bendCost: 100000, land: {} };
  const c = T.coarse(p, maskOf, []);
  check('first: Perth to Sydney finds a path round the sea', c.found, c.reason || '');
  check('first: the straight line crosses the Bight', c.straight.sea > 500000, Math.round(c.straight.sea / 1000) + ' km of sea');
  if (c.found) {
    let sea = 0;
    for (let i = 1; i < c.line.length; i++) {
      const n = Math.ceil(T.haversine(c.line[i - 1], c.line[i]) / 1000);
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n, lat = c.line[i - 1][0] + (c.line[i][0] - c.line[i - 1][0]) * t, lon = c.line[i - 1][1] + (c.line[i][1] - c.line[i - 1][1]) * t;
        if (maskOf.get(lat, lon) === T.MASK_SEA) sea++;
      }
    }
    check('first: the path keeps off the sea, bar the coast at the ends', sea < 15, sea + ' km');
    check('first: the path is less than 10% longer than straight', c.length < 1.1 * c.straight.length, (c.length / 1000).toFixed(0) + ' km against ' + (c.straight.length / 1000).toFixed(0));
    const secs = T.sections(c);
    check('first: the sections start at the start and end at the finish', T.haversine(secs[0][0], a) < 1 && T.haversine(secs[secs.length - 1][1], b) < 1);
    check('first: each section starts where the one before it ends', secs.every((s, i) => !i || T.haversine(s[0], secs[i - 1][1]) < 1));
    const r = T.routeSections(p, secs, { f: [], b: [] }, maskOf, {});
    check('first: every section routes on open land', r.found, r.found ? '' : 'section ' + (r.section + 1));
    if (r.found) {
      const o = r.out, L = o.line;
      check('first: the joined line runs from the start to the finish', T.haversine(L[0], a) < 1 && T.haversine(L[L.length - 1], b) < 1);
      check('first: the joined length is the sum of the sections', close(o.length, r.parts.reduce((x, q) => x + q.length, 0), 1e-9));
      let len = 0; for (let i = 1; i < L.length; i++) len += T.haversine(L[i - 1], L[i]);
      // Each section is measured on its own flat plane, which runs a little long over 1,000 km.
      check('first: the joined length is within 0.2% of the joined line on the globe', close(len, o.length, 2e-3), (len / 1000).toFixed(1) + ' km on the globe, ' + (o.length / 1000).toFixed(1) + ' km on the planes');
      check('first: no water crossed in the detailed sections', (o.byType[T.BY_KEY.water.id] || 0) < 1, (o.byType[T.BY_KEY.water.id] || 0).toFixed(0) + ' m');
      check('first: construction + land + bends = the total', close(o.buildPart + o.landPart + o.bendCost, o.cost, 1e-9));
    }
  }
}

/* ── avoid ── */
// A reserve wall 400 m thick across the whole corridor: the line crosses it once, at its narrowest,
// and the penalty for every metre across stays in the cost.
if (run('avoid')) {
  const a = [-33.0, 115.0], b = [-33.0, 115.1];
  const cor = T.corridor(a, b, 2000), P = cor.P;
  const box = (x0, y0, x1, y1) => { const p = P.inv(x0, y0), q = P.inv(x1, y1); return [p[1], p[0], q[1], p[0], q[1], q[0], p[1], q[0], p[1], p[0]]; };
  const mx = (cor.a[0] + cor.b[0]) / 2;
  // Thicker (1,000 m) on one side, so the narrowest crossing is the other half.
  const data = { f: [['protected', 0, [box(mx - 200, -5000, mx + 200, 0)]], ['protected', 0, [box(mx - 500, 0, mx + 500, 5000)]]], b: [] };
  const p = { start: a, finish: b, buffer: 2000, approach: 300, clearance: 0, cell: 50, k: 2, buildCost: 1000, row: 40, bendCost: 100000, land: {} };
  const r = T.route(p, data, {}), o = r.out;
  check('avoid: a corridor closed by avoided land still has a route', o.found, o.reason || '');
  if (o.found) {
    check('avoid: it crosses at the narrowest place, about 400 m', o.avoided > 300 && o.avoided < 600, o.avoided.toFixed(0) + ' m');
    check('avoid: the search counts 10^15 for each metre across', close(o.penaltyPart, T.AVOID_PENALTY * o.avoided, 1e-6), o.penaltyPart.toExponential(4));
    check('avoid: the estimated cost is as built, no penalty in it', close(o.buildPart + o.landPart + o.bendCost, o.cost, 1e-9) && o.cost < 1e9, String(Math.round(o.cost)));
    const runLen = o.avoidRuns.reduce((s, r) => s + r.slice(1).reduce((t, q, i) => t + T.haversine(r[i], q), 0), 0);
    check('avoid: the stretch across is marked for the map, as long as the crossing', o.avoidRuns.length === 1 && Math.abs(runLen - o.avoided) < 20, runLen.toFixed(0) + ' m');
    check('avoid: the crossing is marked for the first pass to learn', o.avoidPts.length > 0, o.avoidPts.length + ' points');
    check('avoid: nothing is blocked outright', o.blocked === 0);
  }
  // With a gap in the wall the route takes the gap, and pays no penalty.
  const gap = { f: [['protected', 0, [box(mx - 200, -5000, mx + 200, -300)]], ['protected', 0, [box(mx - 200, 300, mx + 200, 5000)]]], b: [] };
  const og = T.route(p, gap, {}).out;
  check('avoid: with a gap it goes through the gap, no penalty', og.found && og.avoided === 0 && og.penaltyPart === 0, og.found ? og.avoided + ' m' : og.reason);
}

/* ── learn ── */
// A reserve the first pass does not know (as when the parks download fails) on a 190 km line:
// the first try crosses it, the reserve is learnt from the section's land use, and the second try goes round.
if (run('learn')) {
  if (!maskOf) maskOf = loadMask([-45, 110, -10, 155]);
  const a = [-31.85, 119.0], b = [-31.85, 121.0];
  const reserve = ['protected', 0, [[119.64, -32.04, 120.05, -32.04, 120.05, -31.48, 119.64, -31.48, 119.64, -32.04]]];
  const data = { f: [reserve], b: [] };
  const p = { start: a, finish: b, buffer: 3000, approach: 500, clearance: 15, cell: 0, k: 2, buildCost: 1000, row: 40, bendCost: 100000, land: {}, slope: 'off' };
  const table = T.landTable(p.land, p.buildCost, p.row);
  const c1 = T.coarse(p, maskOf, []), r1 = T.routeSections(p, T.sections(c1), data, maskOf, {});
  check('learn: the first try finds a route through the reserve', r1.found && r1.out.avoided > 10000, r1.found ? (r1.out.avoided / 1000).toFixed(1) + ' km' : 'none');
  const learned = T.learnAvoided(data, table, r1.out.avoidPts);
  check('learn: the reserve is learnt from the crossing', learned.length === 1 && learned[0] === reserve, learned.length + ' learnt');
  const c2 = T.coarse(p, maskOf, [], { learned }), r2 = T.routeSections(p, T.sections(c2), data, maskOf, {});
  check('learn: the second try goes round it', r2.found && r2.out.avoided === 0 && r2.out.avoidRuns.length === 0, r2.found ? (r2.out.length / 1000).toFixed(1) + ' km, ' + r2.out.avoided + ' m avoided' : 'none');
  check('learn: going round costs less than 10% more length', r2.found && r2.out.length < 1.1 * r1.out.length);
  check('learn: open land is never learnt', T.learnAvoided({ f: [['crop', 0, reserve[2]]], b: [] }, table, r1.out.avoidPts).length === 0);
}

/* ── custom: the reader's own land types ── */
if (run('custom')) {
  // A grid of open land with a residential block and a road across it, all 10 m cells.
  const a = [-33.0, 115.0], b = [-33.0, 115.05];
  const sq = (la0, lo0, la1, lo1) => [[la0, lo0], [la0, lo1], [la1, lo1], [la1, lo0]];
  const ring = (pts) => pts.flatMap(([la, lo]) => [lo, la]);
  const town = sq(-33.006, 115.02, -32.994, 115.03);
  const data = { f: [['residential', 0, [ring(town)]], ['majorroad', 22, [[115.025, -33.02, 115.025, -32.98]]]], b: [] };
  const base = { start: a, finish: b, buffer: 1500, cell: 10, k: 2, buildCost: 1000, row: 40, bendCost: 0, approach: 100, clearance: 0, land: {} };
  const r0 = T.route(base, data, {}), o0 = r0.out;
  check('custom: the town is gone round without any land of your own', o0.found && o0.avoided === 0 && o0.length > 4700);
  const same = T.route(Object.assign({}, base, { custom: [] }), data, {}).out;
  check('custom: an empty list routes exactly as none', same.found && same.cost === o0.cost && same.length === o0.length && same.table.length === T.LAND.length);
  // The same block drawn as land of your own, not avoided, at open land's figures: the line goes straight through.
  const own = { name: 'Bought out', factor: 1, price: 3, avoid: false, col: 2, polys: [town] };
  const r1 = T.route(Object.assign({}, base, { custom: [own] }), data, {}), o1 = r1.out, id = T.LAND.length;
  check('custom: its row follows the map\'s, with its name and colour', o1.table.length === id + 1 && o1.table[id].custom && o1.table[id].name === 'Bought out' && o1.table[id].col === 2);
  check('custom: drawn over an avoided town, it opens the town', o1.found && o1.avoided === 0 && o1.angles.count === 0 && Math.abs(o1.length - o0.straight.length) < 1, (o1.length / 1000).toFixed(3) + ' km');
  const span = (115.03 - 115.02) * 111320 * Math.cos(33 * Math.PI / 180);
  check('custom: the line through it is counted as its land', Math.abs(o1.byType[id] - span) < 2 * base.cell, Math.round(o1.byType[id]) + ' m of ' + Math.round(span));
  // Over the road too: with the town not avoided the road shows through it, and under the drawn area it does not.
  const roads = (r) => { let n = 0; for (let i = 0; i < r.g.N; i++) if (r.cst.type[i] === T.BY_KEY.majorroad.id) n++; return n; };
  const open = { residential: { avoid: false } };
  const rOpen = T.route(Object.assign({}, base, { land: open }), data, {}), rOwn = T.route(Object.assign({}, base, { land: open, custom: [own] }), data, {});
  const townRoad = (0.012 * 110540) / base.cell;
  check('custom: it takes the place of the road under it', roads(rOpen) - roads(rOwn) > 0.8 * townRoad, roads(rOpen) + ' road cells, ' + roads(rOwn) + ' with the area drawn');
  // Its cost: building times its factor plus its price times the easement, a metre.
  const dear = T.landTable({}, 1000, 40, [{ factor: 2.5, price: 7, avoid: false, polys: [] }])[id];
  check('custom: a metre costs building × factor + price × easement', dear.open === 1000 * 2.5 + 7 * 40 && dear.pen === 0);
  check('custom: missing figures take factor 1, price 0, not avoided', (() => { const t = T.landTable({}, 1000, 40, [{}])[id]; return t.factor === 1 && t.price === 0 && t.avoid === false && t.name === 'Custom land 1'; })());
  // Avoided land of your own across the open ground: the route goes round it.
  const wall = sq(-33.004, 115.01, -32.990, 115.012);
  const r2 = T.route(Object.assign({}, base, { custom: [{ name: 'Mine', factor: 1, price: 0, avoid: true, polys: [wall] }] }), data, {}).out;
  check('custom: avoided land of your own is gone round', r2.found && r2.avoided === 0 && (r2.byType[id] || 0) === 0 && r2.length > o0.length);
  // Closing the whole corridor: crossed at its narrowest, marked, priced as built.
  const shut = sq(-33.02, 115.012, -32.98, 115.013);
  const r3 = T.route(Object.assign({}, base, { custom: [{ name: 'Fence', factor: 1, price: 0, avoid: true, polys: [shut] }] }), data, {}).out;
  check('custom: an avoided strip across the corridor is crossed where it must be, and marked', r3.found && r3.avoided > 0 && r3.avoided < 0.001 * 111320 * Math.cos(33 * Math.PI / 180) + 3 * base.cell && r3.avoidRuns.length >= 1, r3.avoided.toFixed(1) + ' m');
  check('custom: the crossing is priced as built, not penalised', r3.cost < 1e12);
  // Two of your own overlapping: the later one wins.
  const r4 = T.route(Object.assign({}, base, { custom: [{ name: 'A', factor: 1, price: 0, avoid: true, polys: [town] }, { name: 'B', factor: 1, price: 3, avoid: false, polys: [town] }] }), data, {}).out;
  check('custom: where two overlap, the later in the list wins', r4.found && r4.avoided === 0 && (r4.byType[id] || 0) === 0 && r4.byType[id + 1] > 0);
  // An area narrower than a cell still takes the cells its outline crosses.
  const thin = sq(-33.02, 115.0151, -32.98, 115.01512);
  const r5 = T.route(Object.assign({}, base, { custom: [{ name: 'Pipeline', factor: 1, price: 0, avoid: true, polys: [thin] }] }), data, {}).out;
  check('custom: an area narrower than a cell still stands in the way', r5.found && r5.avoided > 0);
  // A long line's first pass goes round avoided land of your own, as it goes round a park.
  const la = [-30.0, 120.0], lb = [-30.0, 121.2], land = { get: () => T.MASK_LAND };
  const lp = { start: la, finish: lb, buffer: 3000, k: 2, buildCost: 1000, row: 40, bendCost: 0, approach: 300, land: {} };
  const barrier = sq(-30.15, 120.6, -29.93, 120.62);
  const c0 = T.coarse(lp, land, []), c1 = T.coarse(Object.assign({}, lp, { custom: [{ name: 'Range', avoid: true, polys: [barrier] }] }), land, []);
  const round = (c) => c.line.some((q) => q[0] > -29.93 || q[0] < -30.15);
  check('custom: the first pass goes round avoided land of your own', c0.found && c1.found && c0.line.length === 2 && round(c1), c1.found ? c1.line.length + ' points' : 'none');
  const c2 = T.coarse(Object.assign({}, lp, { custom: [{ name: 'Cheap', avoid: false, factor: 0, polys: [barrier] }] }), land, []);
  check('custom: land of your own that is not avoided leaves the first pass alone', c2.found && c2.line.length === 2);
  // An area wholly outside the grid paints nothing.
  check('custom: an area off the grid paints nothing', T.paintCustom(r0.g, [{ polys: [sq(10, 10, 10.01, 10.01)] }]) === null);
}

/* ── clearance ── */
if (run('clearance')) {
  // The zone, brute force: a cell counts as avoided type t when its centre is within clear + half a
  // cell of the centre of a cell that is t before any clearance, and t costs more a metre than what is there.
  const brute = (W, H, cell, base, table) => {
    const out = base.slice();
    table.forEach((row, t) => {
      if (!(row.clear > 0) || !row.avoid) return;
      const D = row.clear / cell + 0.5, src = [];
      for (let i = 0; i < W * H; i++) if (base[i] === t) src.push([i % W, Math.floor(i / W)]);
      if (!src.length || D < 1) return;
      for (let i = 0; i < W * H; i++) {
        if (base[i] === t) continue;
        const x = i % W, y = Math.floor(i / W);
        if (src.some(([sx, sy]) => (sx - x) ** 2 + (sy - y) ** 2 <= D * D) && row.perM > table[out[i]].perM) out[i] = t;
      }
    });
    return out;
  };
  // A random patchwork of five land types on a 40 x 30 grid, cell 10 m.
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const W = 40, H = 30, g = { W, H, cell: 10 };
  const ids = ['open', 'forest', 'water', 'residential', 'railway'].map((k) => T.BY_KEY[k].id);
  const base = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) base[i] = ids[0];
  for (let k = 0; k < 14; k++) {
    const t = ids[1 + Math.floor(rnd() * 4)], x0 = Math.floor(rnd() * W), y0 = Math.floor(rnd() * H), w = 1 + Math.floor(rnd() * 6), h = 1 + Math.floor(rnd() * 6);
    for (let y = y0; y < Math.min(H, y0 + h); y++) for (let x = x0; x < Math.min(W, x0 + w); x++) base[y * W + x] = t;
  }
  // Forest, water and residential avoided with a clearance; the railway's clearance, not avoided, keeps nothing.
  const land = { forest: { clear: 25, avoid: true }, water: { clear: 40, avoid: true }, residential: { clear: 15 }, railway: { clear: 33 } };
  const table = T.landTable(land, 1000, 40);
  const got = base.slice(); T.clearZones(g, got, table);
  const want = brute(W, H, 10, base, table);
  let diff = 0; for (let i = 0; i < W * H; i++) if (got[i] !== want[i]) diff++;
  let grown = 0; for (let i = 0; i < W * H; i++) if (got[i] !== base[i]) grown++;
  check('clearance: zones match a brute-force distance, cell by cell', diff === 0 && grown > 50, `${diff} cells differ, ${grown} taken by a zone`);
  let rail = 0; for (let i = 0; i < W * H; i++) if (got[i] === T.BY_KEY.railway.id && base[i] !== got[i]) rail++;
  let railBase = 0; for (let i = 0; i < W * H; i++) if (base[i] === T.BY_KEY.railway.id) railBase++;
  check('clearance: land that is not avoided keeps no clearance', railBase > 0 && rail === 0);
  let cheaper = 0; for (let i = 0; i < W * H; i++) if (table[got[i]].perM < table[base[i]].perM) cheaper++;
  check('clearance: no cell gets cheaper', cheaper === 0);
  // No clearance anywhere: the cost grid is the one without clearance, cell for cell.
  const layers = { area: base.slice(), line: new Uint8Array(W * H).fill(255), bld: new Uint8Array(W * H), inside: new Uint8Array(W * H).fill(1) };
  const plain = T.landTable({}, 1000, 40), c0 = T.costs(layers, plain), c1 = T.costs(layers, plain, null, null, g);
  check('clearance: none set leaves every cell as it was', c0.type.every((v, i) => v === c1.type[i]) && c0.cost.every((v, i) => v === c1.cost[i]));
  // The table: buildings take the run's clearance, others their own clear, a custom type its clear; capped.
  const tb = T.landTable({ forest: { clear: 50 }, building: { clear: 99 } }, 1000, 40, [{ clear: 70 }, { clear: -5 }], 15);
  check('clearance: the table reads each land\'s clearance, buildings from the clearance field', tb[T.BY_KEY.forest.id].clear === 50 && tb[T.BY_KEY.building.id].clear === 15 && tb[T.LAND.length].clear === 70 && tb[T.LAND.length + 1].clear === 0 && tb[T.BY_KEY.open.id].clear === 0);
  check('clearance: capped at MAX_CLEAR', T.landTable({ water: { clear: 1e9 } }, 1000, 40)[T.BY_KEY.water.id].clear === T.MAX_CLEAR);
  // On a real run: an avoided reserve with 150 m clearance keeps the route 150 m off it.
  const a = [-33.0, 115.0], b = [-33.0, 115.05];
  const sq = (la0, lo0, la1, lo1) => [[la0, lo0], [la0, lo1], [la1, lo1], [la1, lo0]];
  const ring = (pts) => pts.flatMap(([la, lo]) => [lo, la]);
  const park = sq(-33.004, 115.02, -32.996, 115.03);
  const data = { f: [['protected', 0, [ring(park)]]], b: [] };
  const p = { start: a, finish: b, buffer: 1500, cell: 10, k: 2, buildCost: 1000, row: 40, bendCost: 0, approach: 100, clearance: 0, land: {} };
  const r0 = T.route(p, data, {}).out, r1 = T.route(Object.assign({}, p, { land: { protected: { clear: 150 } } }), data, {}).out;
  const P = T.makeProj(-33.0, 115.025);
  const gap = (o) => {
    const [x0, y0] = P.fwd(-33.004, 115.02), [x1, y1] = P.fwd(-32.996, 115.03);
    let m = Infinity; const pts = o.line.map(([la, lo]) => P.fwd(la, lo));
    for (let i = 0; i + 1 < pts.length; i++) for (let s = 0; s <= 50; s++) {
      const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * s / 50, y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * s / 50;
      const dx = Math.max(Math.min(x0, x1) - x, 0, x - Math.max(x0, x1)), dy = Math.max(Math.min(y0, y1) - y, 0, y - Math.max(y0, y1));
      m = Math.min(m, Math.hypot(dx, dy));
    }
    return m;
  };
  const r1n = T.route(Object.assign({}, p, { land: { protected: { clear: 150, avoid: false } } }), data, {}).out;
  check('clearance: the same reserve, not avoided, keeps no clearance', r1n.found && gap(r1n) < 150 - p.cell, gap(r1n).toFixed(0) + ' m');
  check('clearance: an avoided reserve with 150 m clearance keeps the route 150 m off it', r1.found && r1.avoided === 0 && gap(r1) >= 150 - p.cell && gap(r0) < 150 - p.cell, `${gap(r0).toFixed(0)} m without, ${gap(r1).toFixed(0)} m with`);
  // Land of your own keeps its clearance too, and buildings keep theirs from the clearance field.
  const own = [{ name: 'Mine', avoid: true, clear: 150, polys: [park] }];
  const r2 = T.route(Object.assign({}, p, { custom: own }), { f: [], b: [] }, {}).out;
  check('clearance: land of your own keeps its clearance', r2.found && r2.avoided === 0 && gap(r2) >= 150 - p.cell, gap(r2).toFixed(0) + ' m');
  const house = { f: [], b: [115.025, -33.0, 8] };
  const near = (o) => o.line.length;
  const h0 = T.route(Object.assign({}, p, { clearance: 0 }), house, {}), h1 = T.route(Object.assign({}, p, { clearance: 60 }), house, {});
  const bc = (r) => { let n = 0; for (let i = 0; i < r.g.N; i++) if (r.cst.type[i] === T.BY_KEY.building.id) n++; return n; };
  const disc = Math.PI * ((8 + 60) / 10 + 0.5) ** 2;
  check('clearance: a building\'s clearance grows it to a disc of its radius plus the clearance', bc(h0) < 10 && Math.abs(bc(h1) - disc) < 0.2 * disc && h1.out.avoided === 0 && near(h1.out) > 2, `${bc(h0)} cells, ${bc(h1)} with 60 m (about ${Math.round(disc)})`);
  // Buildings that are not avoided keep no clearance either.
  const h2 = T.route(Object.assign({}, p, { clearance: 60, land: { building: { avoid: false } } }), house, {});
  check('clearance: buildings that are not avoided keep no clearance', bc(h2) === bc(h0));
  // Where an avoided zone meets dearer avoided land, the dearer holds.
  const tz = T.landTable({ forest: { clear: 20, avoid: true } }, 1000, 40), gz = { W: 9, H: 1, cell: 10 }, tyz = new Uint8Array(9).fill(T.BY_KEY.open.id);
  tyz[4] = T.BY_KEY.forest.id; tyz[6] = T.BY_KEY.special.id; T.clearZones(gz, tyz, tz);
  check('clearance: a zone takes cheaper land and leaves dearer avoided land', tyz[2] === T.BY_KEY.forest.id && tyz[5] === T.BY_KEY.forest.id && tyz[6] === T.BY_KEY.special.id && tyz[1] === T.BY_KEY.open.id);
  // The first pass, on cells of 250 m or more, ignores a clearance under half a cell.
  const tt = T.landTable({ forest: { clear: 100, avoid: true } }, 1000, 40), gg = { W: 5, H: 5, cell: 250 }, ty = new Uint8Array(25);
  ty[12] = T.BY_KEY.forest.id; T.clearZones(gg, ty, tt);
  check('clearance: under half a cell, nothing grows', ty.filter((v) => v === T.BY_KEY.forest.id).length === 1);
}

/* ── towers ── */
// The horizontal tension over the weight, by halving the interval on the change of state
// equation written out in newtons (the engine uses Newton on another form of it).
const tension = (o, S, T2) => {
  const w = o.weight, EA = o.modulus * o.area * 1e3, H1 = o.everyday / 100 * o.strength * 1e3;
  const strain = (H, t) => H / EA + o.expansion * 1e-6 * t - w * w * S * S / (24 * H * H);
  let lo = 1, hi = 1e8;
  for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (strain(m, T2) < strain(H1, 15)) lo = m; else hi = m; }
  return lo / w;
};
if (run('towers')) {
  const o = W.options({});
  check('towers: at 15 °C the tension is the everyday tension', close(W.tensionAt(o, 300, 15), 0.2 * 140100 / 15.97, 1e-9));
  let worst = 0;
  for (const S of [60, 120, 250, 352, 500, 900]) for (const t of [-30, 0, 40, 75, 120]) worst = Math.max(worst, Math.abs(W.tensionAt(o, S, t) / tension(o, S, t) - 1));
  check('towers: hot and cold tensions solve the change of state equation', worst < 1e-8, worst.toExponential(1));
  // The towers' share of the construction cost: every height and span on flat ground, metre by metre.
  let flat = Infinity;
  for (const h of o.heights) for (let L = o.spanMin; L <= Math.min(o.windS, o.spanMax); L += 0.5) if (h - L * L / (8 * tension(o, L, o.hot)) >= 11.5) flat = Math.min(flat, 66500 * (1 + 0.0176 * (h - 24)) / L);
  check('towers: the cheapest towers on flat ground', close(W.flatTower(o).perM, flat, 2e-3), `${W.flatTower(o).perM.toFixed(2)} a metre, ${flat.toFixed(2)} by trial`);

  // The programme against every possible placement. A profile: places 60 to 110 m apart, some that
  // may not carry a tower, some with an angle point, on hills steep enough to break every limit.
  const profile = () => {
    const n = 8 + Math.floor(rnd() * 5), step = 60 + 10 * Math.floor(rnd() * 6), amp = 5 + 45 * rnd(), wl = 250 + 900 * rnd(), ph = 6.28 * rnd(), tilt = (rnd() - 0.5) * 0.15;
    const ground = (x) => 200 + tilt * x + amp * Math.sin(x / wl * 6.28 + ph) + 6 * Math.sin(x / 37 + ph);
    const N = { n, x: new Float64Array(n), z: new Float64Array(n), ok: new Uint8Array(n), fix: new Uint8Array(n), f: new Float64Array(n), kh: new Float64Array(n), kc: new Float64Array(n) }, G = { x: [], z: [] };
    const bendAt = rnd() < 0.5 ? 3 + Math.floor(rnd() * (n - 6)) : -1, S1 = 150 + 300 * rnd(), S2 = 150 + 300 * rnd();
    const opt = W.options({ hMin: 12, hMax: rnd() < 0.5 ? 27 : 36, hStep: rnd() < 0.5 ? 6 : 12, windS: 220 + 180 * rnd(), wtMinS: 200 * rnd() - 50, wtMaxS: 300 + 300 * rnd(), windT: 250 + 150 * rnd(), wtMinT: -300 * rnd(), wtMaxT: 400 + 300 * rnd(), clear: 4 + 3 * rnd(), margin: 1 });
    for (let i = 0; i < n; i++) {
      const S = bendAt > 0 && i >= bendAt ? S2 : S1;
      N.x[i] = i * step; N.z[i] = ground(N.x[i]); N.ok[i] = rnd() < 0.85 ? 1 : 0; N.fix[i] = i === 0 || i === n - 1 ? 2 : i === bendAt ? 1 : 0;
      N.f[i] = [1, 1, 1.1, 1.5, 0.9][Math.floor(rnd() * 5)]; N.kh[i] = tension(opt, S, 75); N.kc[i] = tension(opt, S, 0);
    }
    for (let x = 0; x <= N.x[n - 1] + 1e-9; x += 5) { G.x.push(x); G.z.push(ground(x)); }
    return { N, G, o: opt, bend: rnd() < 0.2 ? 0 : 1e5 * rnd(), ground };
  };
  // Every placement, one tower after another; a branch ends only where a limit is broken.
  const every = ({ N, G, o, bend }) => {
    const cost = (h) => o.cost * (1 + o.costPct / 100 * (h - 24)), hs = o.heights, need = o.clear + o.margin;
    let best = Infinity, tried = 0;
    const spanOk = (i, zi, j, zj) => {
      const L = N.x[j] - N.x[i];
      for (let q = 0; q < G.x.length; q++) {
        if (G.x[q] < N.x[i] || G.x[q] > N.x[j]) continue;
        const d = G.x[q] - N.x[i];
        if (zi + (zj - zi) * d / L - d * (L - d) / (2 * N.kh[i]) - G.z[q] < need - 1e-7) return false;
      }
      return true;
    };
    // before, here: [place, conductor height above sea, height]
    const go = (before, here, spent) => {
      const [i, zi, h] = here;
      if (i === N.n - 1) { tried++; const c = spent + tower(before, here, null); if (c < best) best = c; return; }
      for (let j = i + 1; j < N.n; j++) {
        const L = N.x[j] - N.x[i];
        if (L > o.spanMax + 1e-6) break;
        if (L >= o.spanMin - 1e-6 && (N.ok[j] || N.fix[j])) for (const h2 of hs) {
          const zj = N.z[j] + h2;
          if (!spanOk(i, zi, j, zj)) continue;
          const c = tower(before, here, [j, zj, h2]);
          if (c < Infinity) go(here, [j, zj, h2], spent + c);
        }
        if (N.fix[j]) break;
      }
    };
    // What a tower costs between its neighbours, or Infinity where neither kind may stand there.
    const tower = (a, b, c) => {
      let wind = 0, cold = 0, hot = 0;
      if (a) { const L = N.x[b[0]] - N.x[a[0]]; wind += L / 2; cold += L / 2 + N.kc[a[0]] * (b[1] - a[1]) / L; hot += L / 2 + N.kh[a[0]] * (b[1] - a[1]) / L; }
      if (c) { const L = N.x[c[0]] - N.x[b[0]]; wind += L / 2; cold += L / 2 + N.kc[b[0]] * (b[1] - c[1]) / L; hot += L / 2 + N.kh[b[0]] * (b[1] - c[1]) / L; }
      const keeps = (w, lo, hi) => wind <= w + 1e-6 && Math.min(cold, hot) >= lo - 1e-7 && Math.max(cold, hot) <= hi + 1e-7;
      if (!N.fix[b[0]] && keeps(o.windS, o.wtMinS, o.wtMaxS)) return cost(b[2]) * N.f[b[0]];
      return keeps(o.windT, o.wtMinT, o.wtMaxT) ? (cost(b[2]) + bend) * N.f[b[0]] : Infinity;
    };
    for (const h of hs) if (h >= need) go(null, [0, N.z[0] + h, h], 0);
    return { best, tried };
  };
  let same = 0, none = 0, tried = 0, wrong = [], soft = 0, mixed = 0;
  const runs = 240;
  for (let k = 0; k < runs; k++) {
    const q = profile(), a = W.programme(q.N, q.G, q.o, q.bend, null), b = every(q);
    tried += b.tried;
    if (!a.towers && b.best === Infinity) none++;
    else if (a.towers && close(a.cost, b.best, 1e-9)) { same++; if (a.towers.some((t) => t.t && !q.N.fix[t.i])) mixed++; } else wrong.push(`${k}: ${a.cost} against ${b.best}`);
    // With the limits priced, a line that can keep them all is the same line (an angle point on
    // ground that may not carry a tower is one broken limit either way).
    const bad = [...q.N.fix].filter((v, i) => v === 1 && !q.N.ok[i]).length;
    const s = W.programme(q.N, q.G, q.o, q.bend, 1e12);
if (s.towers && (a.towers ? close(s.cost, a.cost + 1e12 * bad, 1e-6) : s.cost >= 1e12)) soft++;
  }
  check(`towers: ${runs} random profiles, the programme's cost is the least of every placement`, !wrong.length && same >= 100, `${same} solved, ${none} with no way, the same by both; ${tried.toLocaleString('en')} placements tried${wrong.length ? '; ' + wrong.slice(0, 3).join('; ') : ''}`);
  check('towers: some of them stand a tension tower on a straight stretch', mixed > 5, String(mixed));
  check('towers: with limits priced, the same line where one keeps them all, a broken limit where none does', soft === runs, `${soft} of ${runs}`);
}

/* ── lines ── */
// Each Quick Start with its towers, then every limit worked out again from the towers' places and
// heights alone: true catenaries (not the engine's parabolas), the ground read afresh every 5 m.
// Named on its own (lines-java) a Quick Start runs by itself.
const STARTS = { bunbury: [[-33.35077, 115.70126], [-33.15301, 115.76628], 3000, 15], hunter: [[-32.39912, 150.94525], [-32.53131, 151.07635], 4000, 30], java: [[-6.86437, 107.35376], [-6.83953, 107.48860], 3000, 15] };
for (const k of Object.keys(STARTS)) {
  if (!(run('lines') || only.includes('lines-' + k))) continue;
  const [start, finish, buffer, clearance] = STARTS[k];
  const p = { start, finish, buffer, clearance, approach: 300, cell: 0, k: 2, buildCost: 1000, row: 40, bendCost: 100000, land: {}, slope: 'on', maxSlope: 40, towers: { on: true } };
  const feats = T.decode(JSON.parse(fs.readFileSync(path.join(here, '..', 'qs', k + '.json'), 'utf8'))), dem = T.decodeDem(new Uint8Array(fs.readFileSync(path.join(here, '..', 'qs', k + '-dem.bin'))));
  const r = T.route(p, feats, { dem, demKey: k }, null), was = JSON.parse(JSON.stringify(r.out)), ctx = W.context(p, r.out.table, [W.piece(r, feats)], W.heights(dem)), o = W.options({});
  const out = W.result(ctx, W.optimise(ctx, r.out.line), r.out, p, feats), tw = out.towers, L = tw.list, z = (q) => T.elevation(dem, q[0], q[1]);
  const kinds = {}; L.forEach((t) => { kinds[t.kind] = (kinds[t.kind] || 0) + 1; });
  check(`lines ${k}: every limit holds`, !tw.breaks.length, `${L.length} towers (${Object.entries(kinds).map(([a, b]) => b + ' ' + a).join(', ')}), ${(out.cost / 1e6).toFixed(2)}M against ${(was.cost / 1e6).toFixed(2)}M by the metre, ${tw.breaks.length} broken, stages ${tw.stages}`);
  // The towers and the spans between them, on their own.
  const dist = (a, b) => { const P = T.makeProj((a.lat + b.lat) / 2, (a.lon + b.lon) / 2), u = P.fwd(a.lat, a.lon), v = P.fwd(b.lat, b.lon); return Math.hypot(u[0] - v[0], u[1] - v[1]); };
  const span = L.slice(1).map((b, i) => dist(L[i], b)), dead = L.map((t) => t.kind !== 'straight');
  let from = 0; const S = new Array(span.length);
  for (let i = 1; i < L.length; i++) if (dead[i]) { const q = span.slice(from, i), s = Math.sqrt(q.reduce((a, x) => a + x ** 3, 0) / q.reduce((a, x) => a + x, 0)); for (let j = from; j < i; j++) S[j] = s; from = i; }
  const hot = S.map((s) => tension(o, s, 75)), cold = S.map((s) => tension(o, s, 0));
  // A catenary of constant c between two points L apart and dz higher at the far end: how far
  // along its lowest point is, and its height above the near end at x.
  const cat = (c, l, dz) => { const x0 = l / 2 - c * Math.asinh(dz / (2 * c * Math.sinh(l / (2 * c)))); return { x0, y: (x) => c * (Math.cosh((x - x0) / c) - Math.cosh(x0 / c)) }; };
  let low = Infinity, sagErr = 0; const broken = [], wt = L.map(() => ({ hot: 0, cold: 0 }));
  span.forEach((l, i) => {
    const a = L[i], b = L[i + 1], za = z([a.lat, a.lon]) + a.h, zb = z([b.lat, b.lon]) + b.h, H = cat(hot[i], l, zb - za), C = cat(cold[i], l, zb - za);
    let clear = Math.min(a.h, b.h);
    for (let x = 0; x <= l; x += 5) clear = Math.min(clear, za + H.y(x) - z([a.lat + x / l * (b.lat - a.lat), a.lon + x / l * (b.lon - a.lon)]));
    low = Math.min(low, clear); sagErr = Math.max(sagErr, tw.spans[i].clear - clear);
    wt[i].hot += H.x0; wt[i + 1].hot += l - H.x0; wt[i].cold += C.x0; wt[i + 1].cold += l - C.x0;
    if (l < 100 - 0.5 || l > 500 + 0.5) broken.push(`span ${i + 1} is ${l.toFixed(0)} m`);
    if (clear < 11.5 - 0.25) broken.push(`span ${i + 1} clears by ${clear.toFixed(2)} m`);
  });
  L.forEach((t, i) => {
    const wind = ((span[i - 1] || 0) + (span[i] || 0)) / 2, [lo, hi] = dead[i] ? [-200, 600] : [100, 500], q = [wt[i].hot, wt[i].cold];
    if (wind > 352.5) broken.push(`tower ${i + 1}: wind span ${wind.toFixed(0)} m`);
    // A sloping span's catenary runs a little longer than the parabola: 3% of the range allowed.
    if (Math.min(...q) < lo - 15 || Math.max(...q) > hi + 15) broken.push(`tower ${i + 1}: weight span ${q.map((v) => v.toFixed(0)).join(' and ')} m`);
  });
  const told = new Set(tw.breaks.map((b) => (b.span != null ? 'span ' + (b.span + 1) : 'tower ' + (b.tower + 1)))), hidden = broken.filter((b) => ![...told].some((t) => b.startsWith(t + ' ') || b.startsWith(t + ':')));
  check(`lines ${k}: on true catenaries with the ground every 5 m, no limit breaks that the tool does not list`, !hidden.length, hidden.slice(0, 4).join('; ') || `least clearance ${low.toFixed(2)} m of 11.5 m, at most ${(sagErr * 100).toFixed(0)} cm under the tool's own`);
  // Where they stand, from the map's shapes and not the grid. A cell is judged at its centre, so a
  // tower may be up to a cell's half diagonal over an edge.
  const slack = 0.75 * r.g.cell, P = r.g.cor.P, xy = L.map((t) => P.fwd(t.lat, t.lon)), bad = [];
  const edge = (ring, q) => { let d = Infinity, inside = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, ay] = ring[j], [bx, by] = ring[i], l2 = (bx - ax) ** 2 + (by - ay) ** 2, u = l2 ? Math.max(0, Math.min(1, ((q[0] - ax) * (bx - ax) + (q[1] - ay) * (by - ay)) / l2)) : 0; d = Math.min(d, Math.hypot(ax + u * (bx - ax) - q[0], ay + u * (by - ay) - q[1])); if ((ay > q[1]) !== (by > q[1]) && q[0] < (bx - ax) * (q[1] - ay) / (by - ay) + ax) inside = !inside; } return [d, inside]; };
  const ends = [P.fwd(...start), P.fwd(...finish)], free = xy.map((q) => Math.min(...ends.map((e) => Math.hypot(e[0] - q[0], e[1] - q[1]))) <= 300 + slack);
  for (const f of feats.f) {
    const area = ['residential', 'special', 'protected', 'water'].includes(f[0]); if (!area && !['river', 'minorroad', 'majorroad', 'railway'].includes(f[0])) continue;
    const rings = f[2].map((r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(P.fwd(r[i + 1], r[i])); return o; }), xs = rings.flat().map((q) => q[0]), ys = rings.flat().map((q) => q[1]);
    if (!xs.length) continue;
    const x0 = xs.reduce((a, b) => Math.min(a, b)), x1 = xs.reduce((a, b) => Math.max(a, b)), y0 = ys.reduce((a, b) => Math.min(a, b)), y1 = ys.reduce((a, b) => Math.max(a, b));
    xy.forEach((q, i) => {
      if (L[i].kind === 'end' || (area && f[0] !== 'water' && free[i]) || q[0] < x0 || q[0] > x1 || q[1] < y0 || q[1] > y1) return;
      if (area) { const e = rings.map((g) => edge(g, q)); if (e.filter((v) => v[1]).length % 2 && Math.min(...e.map((v) => v[0])) > slack) bad.push(`tower ${i + 1} in ${f[0]}`); }
      else rings.forEach((g) => { for (let j = 1; j < g.length; j++) { const l2 = (g[j][0] - g[j - 1][0]) ** 2 + (g[j][1] - g[j - 1][1]) ** 2, u = l2 ? Math.max(0, Math.min(1, ((q[0] - g[j - 1][0]) * (g[j][0] - g[j - 1][0]) + (q[1] - g[j - 1][1]) * (g[j][1] - g[j - 1][1])) / l2)) : 0; if (Math.hypot(g[j - 1][0] + u * (g[j][0] - g[j - 1][0]) - q[0], g[j - 1][1] + u * (g[j][1] - g[j - 1][1]) - q[1]) < 0.1 * r.g.cell) { bad.push(`tower ${i + 1} on a ${f[0]}`); break; } } });
    });
  }
  for (let i = 0; i + 2 < feats.b.length; i += 3) { const q = P.fwd(feats.b[i + 1], feats.b[i]); xy.forEach((t, j) => { if (L[j].kind !== 'end' && Math.hypot(t[0] - q[0], t[1] - q[1]) < feats.b[i + 2] + (free[j] ? 0 : clearance) - slack) bad.push(`tower ${j + 1} ${Math.hypot(t[0] - q[0], t[1] - q[1]).toFixed(0)} m from a building`); }); }
  check(`lines ${k}: no tower on water, a river, a road, a railway, a building or avoided land`, !bad.length || tw.breaks.some((b) => b.kind === 'site'), bad.slice(0, 5).join('; '));
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  check(`lines ${k}: the parts add up to the cost, the land to the length`, close(sum(out.byCost) + tw.cost.over, out.cost, 1e-9) && close(sum(out.byType), out.length, 1e-6) && close(tw.cost.towers + tw.cost.wires + tw.cost.easement + tw.cost.over, out.cost, 1e-9), `towers ${(tw.cost.towers / 1e6).toFixed(2)}M, wires ${(tw.cost.wires / 1e6).toFixed(2)}M, easement ${(tw.cost.easement / 1e6).toFixed(2)}M, wires over avoided land ${(tw.cost.over / 1e6).toFixed(2)}M`);
  check(`lines ${k}: the ends stay where they were`, JSON.stringify([out.line[0], out.line[out.line.length - 1]]) === JSON.stringify([was.line[0], was.line[was.line.length - 1]]) && L[0].kind === 'end' && L[L.length - 1].kind === 'end');
}

console.log(`\naudit: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
