/* Transmission Line Optimal Router: the worker. The page hands it a run; it fetches the land
 * use (a baked Quick Start file or Overpass), builds the cost grid, searches and straightens,
 * and posts its progress all the way so the page never looks stuck:
 *   { type: 'stage', stage, frac, detail }   a stage started or moved on
 *   { type: 'front', w, h, px, explored, reach }  the cells searched so far, as a small picture
 *   { type: 'land', w, h, types, off }       the land type under each pixel, and whether it is avoided (1) or too steep (2)
 *   { type: 'first', line }                  a long line's first pass round the sea and parks (latlon)
 *   { type: 'elev', w, h, z, bounds, min, max }  the ground's height over the corridor, with the towers on
 *   { type: 'done', out } | { type: 'error', message, code }
 * The data and the grid stay here between runs, so a change of price or neighbourhood
 * searches again without fetching or rasterising again. */
importScripts('tlr-core.js', 'tlr-towers.js');

var MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];
var cache = { dataKey: null, data: null, layersKey: null, layers: null, slopeKey: null, slope: null };

function post(m, transfer) { self.postMessage(m, transfer || []); }
function stage(name, frac, detail) { post({ type: 'stage', stage: name, frac: frac, detail: detail || '' }); }

// Read a response body with progress in bytes (an Overpass answer has no length up front).
async function readAll(res, onBytes) {
  if (!res.body || !res.body.getReader) { var t = await res.text(); onBytes(t.length); return t; }
  var reader = res.body.getReader(), chunks = [], got = 0, dec = new TextDecoder();
  for (;;) {
    var r = await reader.read();
    if (r.done) break;
    chunks.push(dec.decode(r.value, { stream: true }));
    got += r.value.length; onBytes(got);
  }
  chunks.push(dec.decode());
  return chunks.join('');
}
function mb(n) { return n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : (n / 1e6).toFixed(1) + ' MB'; }

async function loadData(src) {
  if (src.kind === 'qs') {
    stage('data', 0, 'Opening the Quick Start’s map data');
    var res = await fetch(src.url);
    if (!res.ok) throw Object.assign(new Error('The Quick Start’s map data did not load (' + res.status + ').'), { code: 'data' });
    var size = +res.headers.get('content-length') || 0;
    var text = await readAll(res, function (b) { stage('data', size ? Math.min(0.99, b / size) : 0.5, mb(b) + ' read'); });
    stage('data', 1, 'Quick Start data');
    return TLR.decode(JSON.parse(text));
  }
  // Live: one box, or a long corridor's boxes one after another (src.tiles), each from the
  // first Overpass server that answers.
  var boxes = src.tiles || [src.bbox], n = boxes.length, merged = { f: [], b: [] }, seen = new Set();
  for (var t = 0; t < n; t++) {
    var part = n > 1 ? 'Part ' + (t + 1) + ' of ' + n + ': ' : '';
    if (t) await sleep(1000);   // a breath between parts, so a server does not see a burst
    var data = await fetchBox(boxes[t], src.buildings, part, t / n, 1 / n);
    if (n === 1) merged = data;
    else {
      // Neighbouring boxes overlap, so a feature in both comes twice: keep it once.
      data.f.forEach(function (f) {
        var r = f[2][0] || [], k = f[0] + ':' + r.length + ':' + r[0] + ',' + r[1] + ':' + r[r.length - 2] + ',' + r[r.length - 1];
        if (!seen.has(k)) { seen.add(k); merged.f.push(f); }
      });
      for (var i = 0; i < data.b.length; i++) merged.b.push(data.b[i]);
    }
  }
  stage('data', 1, (merged.f.length + merged.b.length / 3).toLocaleString('en') + ' map features' + (n > 1 ? ' in ' + n + ' parts' : ''));
  return merged;
}
var lastMirror = 0;
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
// One box from the first server that answers. When none does (often a busy server turning
// away quick requests), wait and go round them again, twice at most.
async function fetchBox(bbox, buildings, part, f0, share, query, stageName, what, rounds) {
  var q = query || TLR.overpassQuery(bbox, buildings), fails = [], st = stageName || 'data';
  what = what || 'the land use';
  var stage = function (name, frac, detail) { post({ type: 'stage', stage: st, frac: frac, detail: detail || '' }); };
  for (var round = 0; round < (rounds || 3); round++) {
    if (round) {
      for (var w = round * 15; w > 0; w--) { stage('data', f0, part + 'servers busy, asking again in ' + w + ' s'); await sleep(1000); }
    }
    fails = [];
    for (var k = 0; k < MIRRORS.length; k++) {
      var mi = (lastMirror + k) % MIRRORS.length, host = MIRRORS[mi].split('/')[2];
      stage('data', f0, part + 'asking ' + host + ' for ' + what);
      var ctl = new AbortController(), timer = setTimeout(ctl.abort.bind(ctl), 200000);
      try {
        var r = await fetch(MIRRORS[mi], { method: 'POST', body: 'data=' + encodeURIComponent(q), signal: ctl.signal,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
        if (!r.ok) { fails.push(host + ' answered ' + r.status + (r.status === 429 ? ' (busy)' : '')); continue; }
        var started = Date.now();
        var body = await readAll(r, function (b) {
          var s = (Date.now() - started) / 1000;
          stage('data', f0 + share * 0.5, part + mb(b) + ' from ' + host + (s > 1 ? ' (' + (b / 1e6 / s).toFixed(1) + ' MB/s)' : ''));
        });
        if (body.charAt(0) !== '{') { fails.push(host + ' sent an error page'); continue; }
        stage('data', f0 + share * 0.9, part + 'reading ' + mb(body.length));
        var json = JSON.parse(body);
        if (json.remark && /runtime error|timed out|out of memory/i.test(json.remark)) { fails.push(host + ': ' + json.remark.slice(0, 80)); continue; }
        lastMirror = mi;
        return TLR.parseOverpass(json);
      } catch (e) {
        fails.push(host + (e && e.name === 'AbortError' ? ' took too long' : ' could not be reached'));
      } finally { clearTimeout(timer); }
    }
  }
  throw Object.assign(new Error('No OpenStreetMap server answered' + (part ? ' for ' + part.replace(/: $/, '').toLowerCase() : '') + ' (' + fails.join('; ') + '). Try again in a minute, or narrow the corridor.'), { code: 'fetch' });
}

/* ── The ground's elevation ───────────────────────────────────────────────────
   A Quick Start's is baked (qs/<key>-dem.bin); anywhere else it is AWS Terrain Tiles, the
   Terrarium PNGs, read in a canvas here. Tiles are kept between runs. Elevation is a help, not
   a must: when it does not load, the run goes on over flat ground and says so. */
var demTiles = {}, demTileCount = 0, demBaked = {};
async function decodeTile(blob) {
  var bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  var cv = new OffscreenCanvas(bmp.width, bmp.height), ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  var px = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
  if (bmp.close) bmp.close();
  return TLR.terrarium(px);
}
// The tiles of zoom z covering the boxes, as { z, tiles: { 'x/y': Float32Array } }.
async function loadTiles(z, boxes) {
  var want = {}, list = [];
  boxes.forEach(function (b) { TLR.demTiles(b, z).forEach(function (t) { var k = t[0] + '/' + t[1]; if (!want[k]) { want[k] = 1; list.push(k); } }); });
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') throw new Error('this browser cannot read the elevation tiles');
  if (demTileCount + list.length > 600) { demTiles = {}; demTileCount = 0; }
  var todo = list.filter(function (k) { return !demTiles[z + '/' + k]; }), done = list.length - todo.length, fails = 0;
  stage('dem', done / list.length, list.length + ' elevation tiles' + (done ? ', ' + done + ' kept' : ''));
  for (var i = 0; i < todo.length; i += 6) {
    await Promise.all(todo.slice(i, i + 6).map(async function (k) {
      var xy = k.split('/'), url = TLR.DEM_URL.replace('{z}', z).replace('{x}', xy[0]).replace('{y}', xy[1]);
      try {
        var r = await fetch(url);
        if (!r.ok) throw new Error(r.status);
        demTiles[z + '/' + k] = await decodeTile(await r.blob()); demTileCount++;
      } catch (e) { fails++; }
      done++;
    }));
    stage('dem', done / list.length, done + ' of ' + list.length + ' elevation tiles');
  }
  if (fails === list.length) throw new Error('no elevation tile loaded');
  var out = { z: z, tiles: {} };
  list.forEach(function (k) { if (demTiles[z + '/' + k]) out.tiles[k] = demTiles[z + '/' + k]; });
  return { dem: out, key: 'z' + z + ':' + list.length + ':' + list[0], fails: fails };
}
// The elevation for a run: { dem, key } or { dem: null, why }. always: with the slope off too.
async function loadDem(p, src, g, always) {
  if (p.slope === 'off' && !always) return { dem: null };
  try {
    if (src.kind === 'qs') {
      stage('dem', 0, 'Opening the Quick Start’s elevation');
      if (!demBaked[src.qs]) {
        var r = await fetch('qs/' + src.qs + '-dem.bin');
        if (!r.ok) throw new Error(r.status);
        demBaked[src.qs] = TLR.decodeDem(new Uint8Array(await r.arrayBuffer()));
      }
      var d = demBaked[src.qs];
      stage('dem', 1, 'Quick Start elevation, ' + Math.round(TLR.pixelM(g.cor.P.lat0, d.z)) + ' m a pixel');
      return { dem: d, key: 'qs:' + src.qs };
    }
    var z = TLR.demZoom(g.cor.P.lat0, g.cell);
    while (z > 5 && TLR.demTiles(g.cor.bbox, z).length > 400) z--;
    var t = await loadTiles(z, [g.cor.bbox]);
    stage('dem', 1, Math.round(TLR.pixelM(g.cor.P.lat0, z)) + ' m a pixel' + (t.fails ? ', ' + t.fails + ' tiles missing' : ''));
    return t;
  } catch (e) {
    stage('dem', 1, 'Not loaded: flat ground');
    return { dem: null, why: 'failed' };
  }
}

/* ── The towers (tlr-towers.js), with the box ticked ────────────────────────── */
function towersOn(p) { return !!(p.towers && p.towers.on); }
// The ground's height at any point for the towers: function (lat, lon), or null where it did not
// load. The slope's elevation is as coarse as the grid's cells; towers read the finest there is.
async function loadGround(p, src, g, boxes, dem) {
  if (src.kind === 'qs') {
    if (!dem.dem) dem = await loadDem(p, src, g, true);
    return dem.dem ? TWR.heights(dem.dem) : null;
  }
  var z = TLR.DEM_ZMAX, count = function (zz) { var u = {}; boxes.forEach(function (b) { TLR.demTiles(b, zz).forEach(function (t) { u[t[0] + '/' + t[1]] = 1; }); }); return Object.keys(u).length; };
  while (z > 5 && count(z) > 500) z--;
  if (dem.dem && dem.dem.z >= z) return TWR.heights(dem.dem);
  try {
    var t = await loadTiles(z, boxes);
    stage('dem', 1, Math.round(TLR.pixelM((boxes[0][0] + boxes[0][2]) / 2, z)) + ' m a pixel' + (t.fails ? ', ' + t.fails + ' tiles missing' : ''));
    return TWR.heights(t.dem);
  } catch (e) {
    if (!dem.dem) stage('dem', 1, 'Not loaded: no towers');
    return dem.dem ? TWR.heights(dem.dem) : null;
  }
}
// The router's answer with its towers: out's line and costs become the line's with towers.
// ground: loadGround's; pieces: the grids the line was found on (TWR.piece); box: what the
// elevation picture covers.
function placeTowers(p, out, pieces, ground, feats, box) {
  if (!ground) { out.towers = { status: 'noground' }; return; }
  var ctx = TWR.context(p, out.table, pieces, ground);
  var pic = TWR.relief(ctx, box, 1400);
  if (pic.min != null) post({ type: 'elev', w: pic.w, h: pic.h, z: pic.z, bounds: pic.bounds, min: pic.min, max: pic.max }, [pic.z.buffer]);
  // The bar over the stages that may run: placing, moving the angle points, then, only where a
  // limit is still broken, the search and the angle points again.
  var part = { place: [0, 0.1, 'Standing towers along the route'], angles: [0.1, 0.4, 'Moving angle points'], search: [0.4, 0.85, 'A limit is broken: searching route and towers together'], again: [0.85, 1, 'Moving angle points'] };
  var searched = false, last = 0, at = -1;
  var best = TWR.optimise(ctx, out.line, { stage: function (name, f) {
    if (name === 'search') searched = true;
    var q = part[name === 'angles' && searched ? 'again' : name], now = Date.now(), v = Math.max(at, q[0] + (q[1] - q[0]) * f);
    if (now - last < 100 && f > 0) return;
    last = now; at = v;
    stage('towers', v, q[2]);
  } });
  if (!best) { out.towers = { status: 'noground' }; return; }
  TWR.result(ctx, best, out, p, feats);
  stage('towers', 1, out.towers.list.length + ' towers');
}

// A picture of the grid at most `max` pixels across, north up over the corridor's box in
// latitude and longitude. A long corridor's grid is turned to lie along the line, so each
// pixel looks up the cell under its centre (idx, -1 where no cell is).
function frameSize(g, max) {
  var b = g.cor.bbox, P = g.cor.P, wm = (b[3] - b[1]) * P.kx, hm = (b[2] - b[0]) * P.ky;
  var s = Math.max(g.cell, Math.max(wm, hm) / max), w = Math.max(1, Math.round(wm / s)), h = Math.max(1, Math.round(hm / s));
  var idx = new Int32Array(w * h).fill(-1);
  for (var y = 0; y < h; y++) {
    var lat = b[2] - (y + 0.5) / h * (b[2] - b[0]);
    for (var x = 0; x < w; x++) {
      var q = P.fwd(lat, b[1] + (x + 0.5) / w * (b[3] - b[1]));
      var cx = Math.floor((q[0] - g.x0) / g.cell), cy = Math.floor((q[1] - g.y0) / g.cell);
      if (cx >= 0 && cy >= 0 && cx < g.W && cy < g.H) idx[y * w + x] = cy * g.W + cx;
    }
  }
  return { w: w, h: h, idx: idx, bounds: [[b[0], b[1]], [b[2], b[3]]] };
}
// The land type under each pixel (255: outside the corridor) and whether it is avoided (1, or 2
// too steep: penalised unless in an approach zone, or the first pass's sea). The
// page paints it in its own colours, so a change of theme repaints it without a run.
// skip (optional): cells left clear, such as the first pass's sea, which the map shows already.
function landPicture(g, cst, layers, skip) {
  var f = frameSize(g, 1400), n = f.w * f.h, types = new Uint8Array(n).fill(255), off = new Uint8Array(n), present = new Array(cst.table ? cst.table.length : TLR.LAND.length).fill(0);
  for (var i0 = 0; i0 < g.N; i0++) if (layers.inside[i0] && !(skip && skip[i0])) present[cst.type[i0]]++;
  for (var j = 0; j < n; j++) {
    var i = f.idx[j];
    if (i < 0 || !layers.inside[i] || (skip && skip[i])) continue;
    types[j] = cst.type[i]; off[j] = cst.pen[i] || (cst.cost[i] === Infinity ? 1 : 0);
  }
  var steep = 0;
  for (var k = 0; k < g.N; k++) if (cst.pen[k] === 2 && layers.inside[k]) steep++;
  return { w: f.w, h: f.h, types: types, off: off, bounds: f.bounds, present: present, steep: steep };
}
function frontPicture(g, done, f) {
  var px = new Uint8ClampedArray(f.w * f.h * 4);
  for (var j = 0; j < f.idx.length; j++) { var i = f.idx[j]; if (i >= 0 && done[i]) px[j * 4 + 3] = 255; }
  return px;
}

/* ── A long line: the first pass, then its sections in detail ──────────────── */
var maskIndex = null, maskBytes = {}, parksCache = { key: null, parks: null };
async function loadMask(bbox) {
  if (!maskIndex) {
    var r = await fetch('land/index.json');
    if (!r.ok) throw Object.assign(new Error('The map of land and sea did not load (' + r.status + ').'), { code: 'data' });
    maskIndex = await r.json();
  }
  var keys = TLR.maskTiles(maskIndex, bbox).filter(function (k) { return maskIndex.tiles[k] === 1 && !maskBytes[k]; });
  for (var i = 0; i < keys.length; i += 4) {
    await Promise.all(keys.slice(i, i + 4).map(async function (k) {
      var r = await fetch('land/' + k + '.bin');
      if (!r.ok) throw Object.assign(new Error('The map of land and sea did not load (' + k + ', ' + r.status + ').'), { code: 'data' });
      maskBytes[k] = new Uint8Array(await r.arrayBuffer());
    }));
    stage('coarse', 0.02 + 0.06 * Math.min(1, (i + 4) / keys.length), 'Land and sea: ' + Math.min(keys.length, i + 4) + ' of ' + keys.length + ' tiles');
  }
  return TLR.makeMask(maskIndex, maskBytes);
}
// The large protected areas round the first pass's corridor, in one request. A failure is no
// reason to stop: the first pass then steers round the sea and the lakes, and learns any
// reserve that closes a section from the section's own land use (runLong).
async function loadParks(g) {
  var t = TLR.tiles(g.cor, 400000, 60), boxes = t ? t.boxes : [g.cor.bbox], key = boxes.join(';') + ':' + TLR.parkMinLength(g);
  if (parksCache.key === key) return parksCache.parks;
  var data = await fetchBox(boxes, false, '', 0.1, 0.3, TLR.parksQuery(boxes, TLR.parkMinLength(g)), 'coarse', 'the large national parks and reserves', 1);
  var parks = data.f.filter(function (f) { return f[0] === 'protected'; });
  parksCache = { key: key, parks: parks };
  return parks;
}
/* The land use of a long line's sections, kept for one pair of ends (and corridor width)
   across tries and runs: the boxes already downloaded, and their features, each once. A try
   that moves a section downloads only the boxes its new corridor needs. */
var longCache = { key: null, boxes: [], data: { f: [], b: [] }, seen: null };
/* Tries: the first pass and its sections, then, while the detailed search still has to cross
   avoided land, up to two more. Before each, the first pass learns the avoided areas the last
   try crossed (TLR.learnAvoided: a reserve the parks request missed or never fetched, a town
   across a section) and goes round them too. The first pass stays as light as it was: its
   cells, the sea, the lakes, the parks, and only the areas a section ran into. */
var TRIES = 3;
function featKey(f) { var r = f[2][0] || []; return f[0] + ':' + r.length + ':' + r[0] + ',' + r[1] + ':' + r[r.length - 2] + ',' + r[r.length - 1]; }
function heldBox(b, boxes) { var e = 1e-6; return boxes.some(function (h) { return b[0] >= h[0] - e && b[1] >= h[1] - e && b[2] <= h[2] + e && b[3] <= h[3] + e; }); }
function sameLine(a, b) { return !!a && !!b && a.length === b.length && a.every(function (q, i) { return q[0] === b[i][0] && q[1] === b[i][1]; }); }
function postCoarseLand(c) {
  var sk = new Uint8Array(c.g.N); for (var q = 0; q < c.g.N; q++) sk[q] = c.sea[q];
  var land = landPicture(c.g, c.cst, c.layers, sk);
  post({ type: 'land', w: land.w, h: land.h, types: land.types, off: land.off, bounds: land.bounds, present: land.present, steep: 0 }, [land.types.buffer, land.off.buffer]);
}
async function runLong(m) {
  var p = m.params, src = m.source, lim = src.limits;
  stage('coarse', 0, 'Opening the map of land and sea');
  var g0 = TLR.coarsePlan(p.start, p.finish);
  var mask = await loadMask(g0.cor.bbox), parks = null, parksNote = src.parks ? 'failed' : 'skipped';
  if (src.parks) {
    try { parks = await loadParks(g0); parksNote = parks.length; }
    catch (e) { parks = null; stage('coarse', 0.4, 'No answer for the parks: steering round the sea and lakes only'); }
  }
  var table = TLR.landTable(p.land, p.buildCost, p.row, p.custom, p.clearance), cellText = g0.cell >= 1000 ? (g0.cell / 1000) + ' km' : g0.cell + ' m';
  var lkey = JSON.stringify([p.start, p.finish, p.buffer]);
  if (longCache.key !== lkey) longCache = { key: lkey, boxes: [], data: { f: [], b: [] }, seen: new Set() };
  var memo = {}, learned = [], best = null, tried = 0, lastLine = null, why = '';
  for (var round = 0; round < TRIES; round++) {
    var label = round ? 'Try ' + (round + 1) + ': round ' + learned.length + ' avoided area' + (learned.length === 1 ? '' : 's') + ' met on the way'
      : 'Searching ' + (g0.W * g0.H).toLocaleString('en') + ' cells of ' + cellText;
    stage('coarse', 0.45, label);
    var c = TLR.coarse(p, mask, parks || [], { learned: learned, stage: function (f) { stage('coarse', 0.45 + 0.4 * f, label); } });
    if (!c.found) {
      if (best) break;
      postCoarseLand(c);
      post({ type: 'done', out: { found: false, reason: 'coarse', coarseReason: c.reason, coarse: { cell: c.cell, buffer: c.buffer, parks: parksNote, parkMin: TLR.parkMinLength(g0), sea: c.straight.sea, straightLength: c.straight.length },
        explored: c.res.explored, grid: { N: c.g.N, inside: c.layers.nInside || c.g.N, cell: c.g.cell }, table: table, straight: c.straight } });
      return;
    }
    if (sameLine(lastLine, c.line)) break;          // nothing learned moved the path
    var secs = TLR.sections(c);
    // The land use for every section's corridor, in boxes along each; the boxes not held yet,
    // a few boxes a request.
    var boxes = [], total = 0;
    for (var i = 0; i < secs.length; i++) {
      var t = TLR.tiles(TLR.corridor(secs[i][0], secs[i][1], p.buffer), lim.box, 200);
      if (!t) { total = Infinity; break; }
      t.boxes.forEach(function (b) { boxes.push(b); }); total += t.km2;
    }
    var need = isFinite(total) ? boxes.filter(function (b) { return !heldBox(b, longCache.boxes); }) : [];
    var needKm2 = need.reduce(function (s, b) { return s + TLR.boxKm2(b); }, 0), parts = [], sum = Infinity;
    need.forEach(function (b) { var k = TLR.boxKm2(b); if (sum + k > lim.part) { parts.push([]); sum = 0; } parts[parts.length - 1].push(b); sum += k; });
    if (!isFinite(total) || (round ? needKm2 : total) > lim.total || parts.length > lim.parts) {
      if (best) { why = 'download'; break; }       // a later try too big to download keeps the last route
      throw Object.assign(new Error('The first pass found a path of ' + Math.round(c.length / 1000).toLocaleString('en') + ' km round the sea and the parks, but its corridor would take ' +
        (isFinite(total) ? Math.round(total).toLocaleString('en') + ' km² of downloads' : 'too many downloads') + ', more than one run handles (' + lim.total.toLocaleString('en') + ' km² in ' + lim.parts +
        ' parts at most). Narrow the corridor, or route the line in sections, finishing each one where the next starts.'), { code: 'data' });
    }
    lastLine = c.line;
    postCoarseLand(c);
    stage('coarse', 1, (round ? 'Try ' + (round + 1) + ': ' : '') + (c.length / 1000).toFixed(0) + ' km in ' + secs.length + ' section' + (secs.length === 1 ? '' : 's'));
    post({ type: 'first', line: c.line });
    if (need.length) {
      try {
        var got = await loadData({ kind: 'live', tiles: parts, buildings: false });
        got.f.forEach(function (f) { var k = featKey(f); if (!longCache.seen.has(k)) { longCache.seen.add(k); longCache.data.f.push(f); } });
        need.forEach(function (b) { longCache.boxes.push(b); });
      } catch (e) {
        if (best) { why = 'download'; break; }      // a later try whose download fails keeps the last route
        throw e;
      }
    } else stage('data', 1, 'Map data already loaded');
    // Elevation for every section, at the zoom of the finest section's cells.
    var dem = { dem: null };
    if (p.slope !== 'off') {
      var grids = secs.map(function (sc) { var q = {}; for (var k in p) q[k] = p[k]; q.via = sc; q.start = sc[0]; q.finish = sc[1]; return TLR.plan(q); });
      var lat = (p.start[0] + p.finish[0]) / 2, z = TLR.demZoom(lat, Math.min.apply(null, grids.map(function (gg) { return gg.cell; })));
      var count = function (zz) { var u = {}; grids.forEach(function (gg) { TLR.demTiles(gg.cor.bbox, zz).forEach(function (t) { u[t[0] + '/' + t[1]] = 1; }); }); return Object.keys(u).length; };
      while (z > 5 && count(z) > 500) z--;
      try { dem = await loadTiles(z, grids.map(function (gg) { return gg.cor.bbox; })); stage('dem', 1, Math.round(TLR.pixelM(lat, z)) + ' m a pixel' + (dem.fails ? ', ' + dem.fails + ' tiles missing' : '')); }
      catch (e) { dem = { dem: null, why: 'failed' }; stage('dem', 1, 'Not loaded: flat ground'); }
    }
    var ground = null, box = null;
    if (towersOn(p)) {
      var boxes12 = secs.map(function (sc) { var b = TLR.corridor(sc[0], sc[1], p.buffer).bbox; box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b.slice(); return b; });
      ground = await loadGround(p, src, null, boxes12, dem);
    }
    var n = secs.length, at = 0, gi = null, fi = null, lastPost = 0, pre = round ? 'Try ' + (round + 1) + ' · ' : '';
    var r = TLR.routeSections(p, secs, longCache.data, mask, {
      dem: dem.dem, demKey: dem.key, memo: memo,
      keep: towersOn(p) ? function (full) { return TWR.piece(full, longCache.data); } : null,
      section: function (i, nn, qp) {
        at = i; gi = TLR.plan(qp); fi = frameSize(gi, 600);
        var d = pre + 'Section ' + (i + 1) + ' of ' + n + ': ' + gi.W.toLocaleString('en') + ' × ' + gi.H.toLocaleString('en') + ' cells of ' + gi.cell + ' m';
        stage(i ? 'search' : 'raster', i ? i / n : 0, d);
      },
      stage: function (name, frac) { if (name === 'raster' && !at) stage('raster', frac, ''); },
      every: 20000,
      search: function (explored, reach, done) {
        var now = Date.now();
        if (now - lastPost < 140) return;
        lastPost = now;
        var px = frontPicture(gi, done, fi);
        post({ type: 'front', w: fi.w, h: fi.h, px: px, bounds: fi.bounds, explored: explored, reach: (at + reach) / n, cells: gi.N, section: at + 1, sections: n, round: round + 1 }, [px.buffer]);
      }
    });
    tried = round + 1;
    var cand = { r: r, c: c, secs: secs, dem: dem, learned: learned.length, round: round, ground: ground, box: box };
    // Keep the cheapest try, penalty in: the one that crosses least avoided land, then the cheapest to build.
    var score = function (x) { return x.out.cost + (x.out.penaltyPart || 0); };
    if (!best || (r.found && (!best.r.found || score(r) < score(best.r)))) best = cand;
    if (!r.found || !(r.out.avoided > 0)) break;
    var nf = TLR.learnAvoided(longCache.data, table, r.out.avoidPts).filter(function (f) { return learned.indexOf(f) < 0; });
    if (!nf.length) { why = 'nothing'; break; }
    learned = learned.concat(nf);
  }
  var bc = best.c, bsecs = best.secs, rr = best.r, o = rr.out;
  // The route shown is the best try's: put its first pass back on the map if a later try moved it.
  if (!sameLine(bc.line, lastLine)) { postCoarseLand(bc); post({ type: 'first', line: bc.line }); }
  var info = { cell: bc.cell, buffer: bc.buffer, parks: parksNote, parkMin: TLR.parkMinLength(g0), sea: bc.straight.sea, straightLength: bc.straight.length,
               line: bc.line, length: bc.length, sections: bsecs.length, tries: tried, learned: best.learned, stopped: why };
  if (best.dem.why && o.terrain) o.terrain.why = best.dem.why;
  o.table = table;
  o.straight = bc.straight; o.coarse = info;
  if (!rr.found) {
    var km0 = 0;
    for (i = 0; i < rr.section; i++) km0 += TLR.haversine(bsecs[i][0], bsecs[i][1]);
    o.found = false; o.section = rr.section + 1; o.sections = bsecs.length;
    o.sectionKm = [km0, km0 + TLR.haversine(bsecs[rr.section][0], bsecs[rr.section][1])];
  }
  stage('straight', 1, rr.found ? (o.angles.count + ' angle points') : '');
  if (rr.found && towersOn(p)) placeTowers(p, o, rr.kept, best.ground, longCache.data, best.box);
  post({ type: 'done', out: o });
}

self.onmessage = async function (ev) {
  var m = ev.data;
  if (!m || m.type !== 'run') return;
  if (m.source && m.source.kind === 'long') {
    try { await runLong(m); }
    catch (e) { post({ type: 'error', message: (e && e.message) || String(e), code: (e && e.code) || 'run' }); }
    return;
  }
  try {
    if (cache.dataKey !== m.dataKey) {
      cache.data = await loadData(m.source);
      cache.dataKey = m.dataKey; cache.layersKey = null; cache.layers = null;
    } else stage('data', 1, 'Map data already loaded');
    var p = m.params, g = TLR.plan(p);
    var dem = await loadDem(p, m.source, g), ground = towersOn(p) ? await loadGround(p, m.source, g, [g.cor.bbox], dem) : null;
    stage('raster', 0, g.W.toLocaleString('en') + ' × ' + g.H.toLocaleString('en') + ' cells of ' + g.cell + ' m');
    var f = frameSize(g, 600), fb = f.bounds, lastPost = 0, N = g.N;
    var r = TLR.route(p, cache.data, {
      dem: dem.dem, demKey: dem.key,
      stage: function (name, frac) {
        if (name === 'raster') stage(name, frac, g.W.toLocaleString('en') + ' × ' + g.H.toLocaleString('en') + ' cells of ' + g.cell + ' m');
        else stage(name, frac, '');
      },
      every: 20000,
      search: function (explored, reach, done) {
        var now = Date.now();
        if (now - lastPost < 140) return;
        lastPost = now;
        var px = frontPicture(g, done, f);
        post({ type: 'front', w: f.w, h: f.h, px: px, bounds: fb, explored: explored, reach: reach, cells: N }, [px.buffer]);
      }
    }, cache);
    if (dem.why) r.out.terrain.why = dem.why;
    var land = landPicture(r.g, r.cst, cache.layers);
    post({ type: 'land', w: land.w, h: land.h, types: land.types, off: land.off, bounds: land.bounds, present: land.present, steep: land.steep }, [land.types.buffer, land.off.buffer]);
    if (r.res.done) {
      var fp = frontPicture(r.g, r.res.done, f);
      post({ type: 'front', w: f.w, h: f.h, px: fp, bounds: fb, explored: r.out.explored, reach: 1, cells: N, final: true }, [fp.buffer]);
    }
    stage('straight', 1, r.out.found ? (r.out.angles.count + ' angle points') : '');
    if (r.out.found && towersOn(p)) placeTowers(p, r.out, [TWR.piece(r, cache.data)], ground, cache.data, g.cor.bbox);
    post({ type: 'done', out: r.out });
  } catch (e) {
    post({ type: 'error', message: (e && e.message) || String(e), code: (e && e.code) || 'run' });
  }
};
