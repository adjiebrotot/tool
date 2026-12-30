/* ──────────────────────────────────────────────────────────────────────────
   FarmHeights: the height of the ground

   Shared by the farm tools. Reads open height tiles onto a square grid in map
   metres, or the reader's own survey, and draws contours. The page and the
   worker fetch the tiles; nothing in here needs a page.

   A grid is { x0, y0, nx, ny, cell, z } with z the level at each corner, row by
   row from the south west, and src where it came from.
   ────────────────────────────────────────────────────────────────────────── */
(function(root, make){
  var api = make();
  if(typeof module === 'object' && module.exports) module.exports = api; else root.FarmHeights = api;
})(typeof self !== 'undefined' ? self : this, function(){
  'use strict';
  var H = {}, D2R = Math.PI / 180;
  /* Mapterhorn first: 30 m or finer. The site's older tiles stand in when it can't be reached, but not for
     cut and fill, since their levels are rounded and smoothed. */
  H.SOURCES = [
    { id: 'mapterhorn', name: 'Mapterhorn', url: 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp', px: 512, z: 12, dig: true },
    { id: 'terrarium', name: 'Terrain Tiles', url: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', px: 256, z: 13, dig: false }
  ];
  function mx(lon, n){ return (lon + 180) / 360 * n; }
  function my(lat, n){ var s = Math.sin(lat * D2R); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n; }
  // The tiles that cover a box [south, west, north, east]
  H.tiles = function(b, z){
    var n = Math.pow(2, z), out = [], x0 = Math.floor(mx(b[1], n)), x1 = Math.floor(mx(b[3], n)), y0 = Math.floor(my(b[2], n)), y1 = Math.floor(my(b[0], n));
    for(var y = y0; y <= y1; y++) for(var x = x0; x <= x1; x++) out.push([((x % n) + n) % n, y]);
    return out;
  };
  H.url = function(src, z, t){ return src.url.replace('{z}', z).replace('{x}', t[0]).replace('{y}', t[1]); };
  // The colours of a tile are a level: red and green metres, blue the fraction
  H.decode = function(rgba){ var n = rgba.length / 4, z = new Float32Array(n); for(var i = 0; i < n; i++) z[i] = rgba[4 * i] * 256 + rgba[4 * i + 1] + rgba[4 * i + 2] / 256 - 32768; return z; };

  /* tiles: { 'x/y': Float32Array } at zoom z, each px across. Each corner of the grid takes the mean of the
     ground round it, so a tile's half-metre steps don't show as terraces. */
  H.grid = function(tiles, z, px, proj, box, cell){
    var n = Math.pow(2, z) * px, x0 = Math.floor(box.x0 / cell) * cell, y0 = Math.floor(box.y0 / cell) * cell, nx = Math.ceil((box.x1 - x0) / cell) + 1, ny = Math.ceil((box.y1 - y0) / cell) + 1, out = new Float32Array(nx * ny), miss = 0;
    function px1(X, Y){ var tx = Math.floor(X / px), ty = Math.floor(Y / px), t = tiles[tx + '/' + ty]; return t ? t[(Y - ty * px) * px + (X - tx * px)] : NaN; }
    function at(fx, fy){
      var i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
      return (px1(i, j) * (1 - u) + px1(i + 1, j) * u) * (1 - v) + (px1(i, j + 1) * (1 - u) + px1(i + 1, j + 1) * u) * v;
    }
    // Map metres to tile squares is all but straight across a site, so only every eighth corner is worked out in full
    var S = 8, gx = Math.ceil((nx - 1) / S) + 1, gy = Math.ceil((ny - 1) / S) + 1, GX = new Float64Array(gx * gy), GY = new Float64Array(gx * gy);
    for(var q = 0; q < gy; q++) for(var p = 0; p < gx; p++){ var ll = proj.inv(x0 + p * S * cell, y0 + q * S * cell); GX[q * gx + p] = mx(ll[1], n) - 0.5; GY[q * gx + p] = my(ll[0], n) - 0.5; }
    var one = gx > 1 ? Math.hypot(GX[1] - GX[0], GY[1] - GY[0]) / S : 1, r = Math.max(0, Math.min(3, Math.round(one / 2)));
    for(var j = 0; j < ny; j++) for(var i = 0; i < nx; i++){
      var a = Math.min(gx - 2, (i / S) | 0), b = Math.min(gy - 2, (j / S) | 0); if(a < 0) a = 0; if(b < 0) b = 0;
      var u = i / S - a, v = j / S - b, o = b * gx + a, w = function(G){ return (G[o] * (1 - u) + G[o + 1] * u) * (1 - v) + (G[o + gx] * (1 - u) + G[o + gx + 1] * u) * v; }, X = w(GX), Y = w(GY), s = 0, c = 0;
      for(var dj = -r; dj <= r; dj++) for(var di = -r; di <= r; di++){ var k = r ? Math.exp(-(di * di + dj * dj) / (r * r)) : 1, zz = at(X + di, Y + dj); if(zz === zz){ s += zz * k; c += k; } }
      if(c) out[j * nx + i] = s / c; else { out[j * nx + i] = NaN; miss++; }
    }
    return { x0: x0, y0: y0, nx: nx, ny: ny, cell: cell, z: out, miss: miss };
  };

  // The level at a point, and the way the ground falls there
  H.at = function(G, x, y){
    var fx = (x - G.x0) / G.cell, fy = (y - G.y0) / G.cell, i = fx < 0 ? 0 : fx >= G.nx - 1 ? G.nx - 2 : fx | 0, j = fy < 0 ? 0 : fy >= G.ny - 1 ? G.ny - 2 : fy | 0, u = fx - i, v = fy - j, o = j * G.nx + i, z = G.z;
    if(u < 0) u = 0; if(u > 1) u = 1; if(v < 0) v = 0; if(v > 1) v = 1;
    return (z[o] * (1 - u) + z[o + 1] * u) * (1 - v) + (z[o + G.nx] * (1 - u) + z[o + G.nx + 1] * u) * v;
  };
  H.fall = function(G, x, y){
    var c = G.cell, gx = (H.at(G, x + c, y) - H.at(G, x - c, y)) / (2 * c), gy = (H.at(G, x, y + c) - H.at(G, x, y - c)) / (2 * c);
    return { gx: gx, gy: gy, slope: 100 * Math.hypot(gx, gy) };
  };

  /* ── Contours by marching squares, joined into lines ──
     F: a grid; levels: the heights to draw. Returns [{ v, line: [[x, y], …], closed }]. */
  H.contours = function(F, levels, win){
    var nx = F.nx, ny = F.ny, z = F.z, c = F.cell, x0 = F.x0, y0 = F.y0, out = [];
    var i0 = 0, i1 = nx - 1, j0 = 0, j1 = ny - 1;
    if(win){ i0 = Math.max(0, Math.floor((win.x0 - x0) / c)); i1 = Math.min(nx - 1, Math.ceil((win.x1 - x0) / c)); j0 = Math.max(0, Math.floor((win.y0 - y0) / c)); j1 = Math.min(ny - 1, Math.ceil((win.y1 - y0) / c)); }
    levels.forEach(function(L){
      var next = new Map(), pts = new Map(), E = 2;   // an edge's number: 2·corner, or 2·corner + 1 for the edge going up
      function add(a, b){ var q = next.get(a); if(q) q.push(b); else next.set(a, [b]); q = next.get(b); if(q) q.push(a); else next.set(b, [a]); }
      function edge(i, j, up){
        var k = (j * nx + i) * E + (up ? 1 : 0);
        if(!pts.has(k)){ var a = z[j * nx + i] - L, b = (up ? z[(j + 1) * nx + i] : z[j * nx + i + 1]) - L, t = a / (a - b); pts.set(k, up ? [x0 + i * c, y0 + (j + t) * c] : [x0 + (i + t) * c, y0 + j * c]); }
        return k;
      }
      for(var j = j0; j < j1; j++) for(var i = i0; i < i1; i++){
        var o = j * nx + i, a = z[o], b = z[o + 1], d = z[o + nx], e = z[o + nx + 1];
        if(!(a === a && b === b && d === d && e === e)) continue;
        var m = (a >= L ? 1 : 0) | (b >= L ? 2 : 0) | (e >= L ? 4 : 0) | (d >= L ? 8 : 0);
        if(m === 0 || m === 15) continue;
        var S = function(){ return edge(i, j, false); }, R = function(){ return edge(i + 1, j, true); }, N = function(){ return edge(i, j + 1, false); }, W = function(){ return edge(i, j, true); };
        if(m === 5 || m === 10){ var mid = (a + b + d + e) / 4 >= L; if((m === 5) === mid){ add(W(), N()); add(S(), R()); } else { add(W(), S()); add(N(), R()); } continue; }
        if(m === 1 || m === 14) add(W(), S()); else if(m === 2 || m === 13) add(S(), R()); else if(m === 4 || m === 11) add(R(), N()); else if(m === 8 || m === 7) add(N(), W()); else if(m === 3 || m === 12) add(W(), R()); else add(S(), N());
      }
      var seen = new Set();
      function walk(k){
        var line = [pts.get(k)], at = k, from = -1; seen.add(k);
        for(;;){ var q = next.get(at), to = -1; for(var h = 0; h < q.length; h++) if(q[h] !== from && !seen.has(q[h])){ to = q[h]; break; } if(to < 0){ var shut = line.length > 2 && q.indexOf(k) >= 0; if(shut) line.push(line[0]); return { v: L, line: line, closed: shut }; } from = at; at = to; seen.add(at); line.push(pts.get(at)); }
      }
      next.forEach(function(q, k){ if(q.length === 1 && !seen.has(k)) out.push(walk(k)); });
      next.forEach(function(q, k){ if(!seen.has(k)) out.push(walk(k)); });
    });
    return out;
  };
  H.levels = function(lo, hi, step){ var out = []; for(var v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(+v.toFixed(3)); return out; };
  H.range = function(G, box){
    var lo = Infinity, hi = -Infinity, i0 = 0, i1 = G.nx - 1, j0 = 0, j1 = G.ny - 1;
    if(box){ i0 = Math.max(0, Math.floor((box.x0 - G.x0) / G.cell)); i1 = Math.min(i1, Math.ceil((box.x1 - G.x0) / G.cell)); j0 = Math.max(0, Math.floor((box.y0 - G.y0) / G.cell)); j1 = Math.min(j1, Math.ceil((box.y1 - G.y0) / G.cell)); }
    for(var j = j0; j <= j1; j++) for(var i = i0; i <= i1; i++){ var v = G.z[j * G.nx + i]; if(v < lo) lo = v; if(v > hi) hi = v; }
    return [lo, hi];
  };

  /* ── Hills and coasts, where an open wind record can't be used ──
     near: the ground of the site; wide: a coarse grid some 25 km round it. The share of ground steeper than
     30% is the ruggedness wind engineers use; the spread of heights and the sea are read off the wide grid. */
  H.rough = function(near, wide, box){
    var steep = 0, n = 0, c = near.cell, j, i;
    for(j = 1; j < near.ny - 1; j++) for(i = 1; i < near.nx - 1; i++){ var o = j * near.nx + i, gx = (near.z[o + 1] - near.z[o - 1]) / (2 * c), gy = (near.z[o + near.nx] - near.z[o - near.nx]) / (2 * c); if(gx === gx && gy === gy){ n++; if(gx * gx + gy * gy > 0.09) steep++; } }
    var rix = n ? steep / n : 0, s = 0, s2 = 0, m = 0, sea = Infinity, cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
    if(wide) for(j = 0; j < wide.ny; j++) for(i = 0; i < wide.nx; i++){
      var z = wide.z[j * wide.nx + i]; if(z !== z) continue;
      var d = Math.hypot(wide.x0 + i * wide.cell - cx, wide.y0 + j * wide.cell - cy);
      if(z <= 0.01){ if(d < sea) sea = d; } else { s += z; s2 += z * z; m++; }
    }
    var spread = m ? Math.sqrt(Math.max(0, s2 / m - (s / m) * (s / m))) : 0, why = [];
    if(rix >= 0.03 || spread >= 150) why.push('hills');
    if(sea < 10000) why.push('coast');
    return { rix: rix, spread: spread, sea: sea, why: why };
  };

  /* ── Small enough to store: tenths of a metre, each as the step from the last ── */
  H.pack = function(G){
    var q = new Int16Array(G.z.length), last = 0;
    for(var j = 0; j < G.ny; j++) for(var i = 0; i < G.nx; i++){ var o = j * G.nx + i, v = Math.round((G.z[o] === G.z[o] ? G.z[o] : 0) * 10), up = i ? last : j ? Math.round(G.z[o - G.nx] * 10) : 0; q[o] = v - up; last = v; }
    return { x0: G.x0, y0: G.y0, nx: G.nx, ny: G.ny, cell: G.cell, src: G.src, q: q };
  };
  H.unpack = function(P){
    var z = new Float32Array(P.q.length), v = new Int32Array(P.q.length);
    for(var j = 0; j < P.ny; j++) for(var i = 0; i < P.nx; i++){ var o = j * P.nx + i; v[o] = P.q[o] + (i ? v[o - 1] : j ? v[o - P.nx] : 0); z[o] = v[o] / 10; }
    return { x0: P.x0, y0: P.y0, nx: P.nx, ny: P.ny, cell: P.cell, src: P.src, z: z };
  };

  /* ── The reader's own survey (E7) ──
     Points as x, y, level (map metres) or an ESRI ASCII grid. Returns a grid, or { error }. */
  H.survey = function(text, box, cell){
    var head = {}, lines = text.split(/\r?\n/), k = 0;
    while(k < lines.length && /^\s*(ncols|nrows|xll(corner|center)|yll(corner|center)|cellsize|nodata_value)\b/i.test(lines[k])){ var q = lines[k++].trim().split(/\s+/); head[q[0].toLowerCase()] = +q[1]; }
    if(head.ncols && head.nrows && head.cellsize){
      var nx = head.ncols, ny = head.nrows, z = new Float32Array(nx * ny), no = head.nodata_value == null ? -9999 : head.nodata_value, vals = lines.slice(k).join(' ').trim().split(/\s+/), half = head.xllcorner != null ? head.cellsize / 2 : 0;
      if(vals.length < nx * ny) return { error: 'short' };
      for(var j = 0; j < ny; j++) for(var i = 0; i < nx; i++){ var v = +vals[j * nx + i]; z[(ny - 1 - j) * nx + i] = v === no ? NaN : v; }
      return { x0: (head.xllcorner != null ? head.xllcorner : head.xllcenter) + half, y0: (head.yllcorner != null ? head.yllcorner : head.yllcenter) + half, nx: nx, ny: ny, cell: head.cellsize, z: z, src: 'survey' };
    }
    var P = [];
    for(; k < lines.length; k++){ var s = lines[k].split(/[,;\t ]+/).filter(Boolean).map(Number); if(s.length > 3 && s.every(isFinite) && s[0] < 1e5 && Math.abs(s[1]) > 1000) s = s.slice(1); if(s.length >= 3 && isFinite(s[0]) && isFinite(s[1]) && isFinite(s[2])) P.push(s); }
    if(P.length < 4) return { error: 'few' };
    var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    P.forEach(function(p){ b.x0 = Math.min(b.x0, p[0]); b.x1 = Math.max(b.x1, p[0]); b.y0 = Math.min(b.y0, p[1]); b.y1 = Math.max(b.y1, p[1]); });
    if(box && (b.x1 < box.x0 || b.x0 > box.x1 || b.y1 < box.y0 || b.y0 > box.y1)) return { error: 'away' };
    cell = cell || Math.max(2, Math.min(30, Math.sqrt((b.x1 - b.x0) * (b.y1 - b.y0) / P.length)));
    // Each corner of the grid: the mean of the nearest points, the closer the heavier
    var G = { x0: b.x0, y0: b.y0, nx: Math.max(2, Math.ceil((b.x1 - b.x0) / cell) + 1), ny: Math.max(2, Math.ceil((b.y1 - b.y0) / cell) + 1), cell: cell, src: 'survey' }, bin = Math.max(cell, Math.sqrt((b.x1 - b.x0) * (b.y1 - b.y0) / P.length) * 2) || 1, bw = Math.floor((b.x1 - b.x0) / bin) + 1, bins = {};
    P.forEach(function(p){ var key = Math.floor((p[1] - b.y0) / bin) * bw + Math.floor((p[0] - b.x0) / bin); (bins[key] = bins[key] || []).push(p); });
    G.z = new Float32Array(G.nx * G.ny);
    for(j = 0; j < G.ny; j++) for(i = 0; i < G.nx; i++){
      var x = G.x0 + i * cell, y = G.y0 + j * cell, bx = Math.floor((x - b.x0) / bin), by = Math.floor((y - b.y0) / bin), got = [];
      for(var r = 1; r < 12 && got.length < 4; r++){ got = []; for(var dy = -r; dy <= r; dy++) for(var dx = -r; dx <= r; dx++){ if(bx + dx < 0 || bx + dx >= bw || by + dy < 0) continue; var l = bins[(by + dy) * bw + bx + dx]; if(l) got = got.concat(l); } }
      var sw = 0, sv = 0;
      got.map(function(p){ return [(p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y), p[2]]; }).sort(function(p, q){ return p[0] - q[0]; }).slice(0, 6).forEach(function(p){ var w = 1 / (p[0] + 0.01); sw += w; sv += w * p[1]; });
      G.z[j * G.nx + i] = sw ? sv / sw : NaN;
    }
    return G;
  };
  // The survey where it has levels, the open map elsewhere
  H.patch = function(G, S){
    var z = Float32Array.from(G.z);
    for(var j = 0; j < G.ny; j++) for(var i = 0; i < G.nx; i++){ var x = G.x0 + i * G.cell, y = G.y0 + j * G.cell; if(x < S.x0 || y < S.y0 || x > S.x0 + (S.nx - 1) * S.cell || y > S.y0 + (S.ny - 1) * S.cell) continue; var v = H.at(S, x, y); if(v === v) z[j * G.nx + i] = v; }
    return Object.assign({}, G, { z: z, src: G.src + '+survey' });
  };
  return H;
});
