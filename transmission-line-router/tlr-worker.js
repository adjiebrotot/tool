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
  // Live: ask each Overpass server in turn until one answers.
  var q = TLR.overpassQuery(src.bbox, src.buildings);
  var last = '';
  for (var i = 0; i < MIRRORS.length; i++) {
    var host = MIRRORS[i].split('/')[2];
    stage('data', 0, 'Asking ' + host + ' for the land use');
    try {
      var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 200000);
      var r = await fetch(MIRRORS[i], { method: 'POST', body: 'data=' + encodeURIComponent(q), signal: ctl.signal,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      if (!r.ok) { clearTimeout(timer); last = host + ' answered ' + r.status + (r.status === 429 ? ' (busy)' : ''); continue; }
      var started = Date.now();
      var body = await readAll(r, function (b) {
        var s = (Date.now() - started) / 1000;
        stage('data', 0.5, mb(b) + ' downloaded from ' + host + (s > 1 ? ' (' + (b / 1e6 / s).toFixed(1) + ' MB/s)' : ''));
      });
      clearTimeout(timer);
      if (body.charAt(0) !== '{') { last = host + ' sent an error page'; continue; }
      stage('data', 0.9, 'Reading ' + mb(body.length) + ' of map data');
      var json = JSON.parse(body);
      if (json.remark && /runtime error|timed out|out of memory/i.test(json.remark)) { last = host + ': ' + json.remark.slice(0, 80); continue; }
      var data = TLR.parseOverpass(json);
      stage('data', 1, (data.f.length + data.b.length / 3).toLocaleString('en') + ' map features');
      return data;
    } catch (e) {
      last = host + (e && e.name === 'AbortError' ? ' took too long' : ' could not be reached');
    }
  }
  throw Object.assign(new Error('No OpenStreetMap server answered (' + last + '). Try again in a minute, or narrow the corridor.'), { code: 'fetch' });
}

// A picture of the grid at most `max` pixels across, one colour a land type (avoided ones darker).
function frameSize(g, max) { var s = Math.max(1, Math.ceil(Math.max(g.W, g.H) / max)); return { s: s, w: Math.ceil(g.W / s), h: Math.ceil(g.H / s) }; }
// The land type under each pixel (255: outside the corridor) and whether it is avoided. The
// page paints it in its own colours, so a change of theme repaints it without a run.
function landPicture(g, cst, layers) {
  var f = frameSize(g, 1400), n = f.w * f.h, types = new Uint8Array(n).fill(255), off = new Uint8Array(n), present = new Array(TLR.LAND.length).fill(0);
  for (var i0 = 0; i0 < g.N; i0++) if (layers.inside[i0]) present[cst.type[i0]]++;
  for (var y = 0; y < f.h; y++) for (var x = 0; x < f.w; x++) {
    var i = Math.min(g.H - 1, y * f.s + (f.s >> 1)) * g.W + Math.min(g.W - 1, x * f.s + (f.s >> 1));
    if (!layers.inside[i]) continue;
    var j = (f.h - 1 - y) * f.w + x;
    types[j] = cst.type[i]; off[j] = cst.cost[i] === Infinity ? 1 : 0;
  }
  return { w: f.w, h: f.h, types: types, off: off, bounds: picBounds(g, f), present: present };
}
function picBounds(g, f) {
  var P = g.cor.P, sw = P.inv(g.x0, g.y0), ne = P.inv(g.x0 + f.w * f.s * g.cell, g.y0 + f.h * f.s * g.cell);
  return [[sw[0], sw[1]], [ne[0], ne[1]]];
}
function frontPicture(g, done, f) {
  var px = new Uint8ClampedArray(f.w * f.h * 4);
  for (var y = 0; y < f.h; y++) for (var x = 0; x < f.w; x++) {
    var i = Math.min(g.H - 1, y * f.s + (f.s >> 1)) * g.W + Math.min(g.W - 1, x * f.s + (f.s >> 1));
    if (done[i]) px[((f.h - 1 - y) * f.w + x) * 4 + 3] = 255;
  }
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
    var f = frameSize(g, 600), fb = picBounds(g, f), lastPost = 0, N = g.N;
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
