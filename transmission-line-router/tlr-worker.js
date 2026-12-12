/* Transmission Line Optimal Router: the worker. The page hands it a run; it fetches the land
 * use (a baked Quick Start file or Overpass), builds the cost grid, searches and straightens,
 * and posts its progress all the way so the page never looks stuck:
 *   { type: 'stage', stage, frac, detail }   a stage started or moved on
 *   { type: 'front', w, h, px, explored, reach }  the cells searched so far, as a small picture
 *   { type: 'land', w, h, types, off }       the land type under each pixel, and whether it is avoided
 *   { type: 'done', out } | { type: 'error', message, code }
 * The data and the grid stay here between runs, so a change of price or neighbourhood
 * searches again without fetching or rasterising again. */
importScripts('tlr-core.js');

var MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];
var cache = { dataKey: null, data: null, layersKey: null, layers: null };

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
async function fetchBox(bbox, buildings, part, f0, share) {
  var q = TLR.overpassQuery(bbox, buildings), fails = [];
  for (var round = 0; round < 3; round++) {
    if (round) {
      for (var w = round * 15; w > 0; w--) { stage('data', f0, part + 'servers busy, asking again in ' + w + ' s'); await sleep(1000); }
    }
    fails = [];
    for (var k = 0; k < MIRRORS.length; k++) {
      var mi = (lastMirror + k) % MIRRORS.length, host = MIRRORS[mi].split('/')[2];
      stage('data', f0, part + 'asking ' + host + ' for the land use');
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
// The land type under each pixel (255: outside the corridor) and whether it is avoided. The
// page paints it in its own colours, so a change of theme repaints it without a run.
function landPicture(g, cst, layers) {
  var f = frameSize(g, 1400), n = f.w * f.h, types = new Uint8Array(n).fill(255), off = new Uint8Array(n), present = new Array(TLR.LAND.length).fill(0);
  for (var i0 = 0; i0 < g.N; i0++) if (layers.inside[i0]) present[cst.type[i0]]++;
  for (var j = 0; j < n; j++) {
    var i = f.idx[j];
    if (i < 0 || !layers.inside[i]) continue;
    types[j] = cst.type[i]; off[j] = cst.cost[i] === Infinity ? 1 : 0;
  }
  return { w: f.w, h: f.h, types: types, off: off, bounds: f.bounds, present: present };
}
function frontPicture(g, done, f) {
  var px = new Uint8ClampedArray(f.w * f.h * 4);
  for (var j = 0; j < f.idx.length; j++) { var i = f.idx[j]; if (i >= 0 && done[i]) px[j * 4 + 3] = 255; }
  return px;
}

self.onmessage = async function (ev) {
  var m = ev.data;
  if (!m || m.type !== 'run') return;
  try {
    if (cache.dataKey !== m.dataKey) {
      cache.data = await loadData(m.source);
      cache.dataKey = m.dataKey; cache.layersKey = null; cache.layers = null;
    } else stage('data', 1, 'Map data already loaded');
    var p = m.params, g = TLR.plan(p);
    stage('raster', 0, g.W.toLocaleString('en') + ' × ' + g.H.toLocaleString('en') + ' cells of ' + g.cell + ' m');
    var f = frameSize(g, 600), fb = f.bounds, lastPost = 0, N = g.N;
    var r = TLR.route(p, cache.data, {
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
    var land = landPicture(r.g, r.cst, cache.layers);
    post({ type: 'land', w: land.w, h: land.h, types: land.types, off: land.off, bounds: land.bounds, present: land.present }, [land.types.buffer, land.off.buffer]);
    if (r.res.done) {
      var fp = frontPicture(r.g, r.res.done, f);
      post({ type: 'front', w: f.w, h: f.h, px: fp, bounds: fb, explored: r.out.explored, reach: 1, cells: N, final: true }, [fp.buffer]);
    }
    stage('straight', 1, r.out.found ? (r.out.angles.count + ' angle points') : '');
    post({ type: 'done', out: r.out });
  } catch (e) {
    post({ type: 'error', message: (e && e.message) || String(e), code: (e && e.code) || 'run' });
  }
};
