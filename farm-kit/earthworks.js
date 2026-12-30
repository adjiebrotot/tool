/* ──────────────────────────────────────────────────────────────────────────
   FarmEarth: cut and fill

   Shared by the farm tools. Level pads, graded roads, sloped areas, drains and
   basins change the ground one after another, each with sides (batters) that run
   out to the ground at 1 in so many. Volumes are the difference of the two
   grounds, square by square, so nothing is counted twice.

   FarmEarth.pad       one level pad: the level that makes cut equal fill, and its soil
   FarmEarth.bestPad   the same, turned every 15 degrees about the tower
   FarmEarth.grade     a road's finished levels, never steeper than allowed
   FarmEarth.build     every work on one ground: volumes, levels, sections
   ────────────────────────────────────────────────────────────────────────── */
(function(root, make){
  var api = make(typeof require === 'function' ? require('./heights.js') : root.FarmHeights, typeof require === 'function' ? require('./land.js') : root.FarmLand);
  if(typeof module === 'object' && module.exports) module.exports = api; else root.FarmEarth = api;
})(typeof self !== 'undefined' ? self : this, function(FH, FL){
  'use strict';
  var E = {}, D2R = Math.PI / 180;
  // US$ a cubic metre dug, brought in and taken away; a square metre of topsoil; what is left of a cubic metre once compacted; batters 1 in 4
  E.DEF = { dig: 11.9, bring: 52, take: 17.9, top: 0.62, keep: 0.9, batter: 4, padL: 60, padW: 40, baseW: 24, baseD: 3, roadW: 5, climb: 14, tilt: 2, bend: 40 };
  // How far the middle of the pad stands from the tower: the pad's half width and the foundation's
  E.reach = function(o){ return (o.padW + o.baseW) / 2; };
  E.pit = function(o){ return Math.PI / 4 * o.baseW * o.baseW * o.baseD; };

  /* One pad, sampled in its own directions. ang: degrees of its long side from east, counter-clockwise.
     at(x, y): the ground. level: null to balance it. */
  E.pad = function(at, cx, cy, ang, o, level, step){
    var L = o.padL, W = o.padW, b = o.batter, s = step || 2, keep = o.keep, c = Math.cos(ang * D2R), n = Math.sin(ang * D2R), lo = Infinity, hi = -Infinity, i, j;
    [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].forEach(function(q){ var u = q[0] * L / 2, v = q[1] * W / 2, z = at(cx + u * c - v * n, cy + u * n + v * c); if(z < lo) lo = z; if(z > hi) hi = z; });
    var m = b > 0 ? Math.min(120, Math.ceil((b * (hi - lo) * 1.5 + 4) / s) * s) : 0, nu = Math.round((L + 2 * m) / s), nv = Math.round((W + 2 * m) / s), su = (L + 2 * m) / nu, sv = (W + 2 * m) / nv, Z = new Float64Array(nu * nv), D = new Float64Array(nu * nv);
    for(j = 0; j < nv; j++) for(i = 0; i < nu; i++){
      var u = -L / 2 - m + (i + 0.5) * su, v = -W / 2 - m + (j + 0.5) * sv, du = Math.max(0, Math.abs(u) - L / 2), dv = Math.max(0, Math.abs(v) - W / 2);
      Z[j * nu + i] = at(cx + u * c - v * n, cy + u * n + v * c); D[j * nu + i] = b > 0 ? Math.sqrt(du * du + dv * dv) / b : 0;
    }
    var cell = su * sv, cut, fill, area;
    function sum(g){ cut = fill = area = 0; for(var k = 0; k < Z.length; k++){ var d = Z[k] - g; if(d > D[k]){ cut += d - D[k]; area++; } else if(-d > D[k]){ fill += -d - D[k]; area++; } } cut *= cell; fill *= cell; area *= cell; return cut * keep - fill; }
    if(level == null){ var a = lo - 1, z = hi + 1; for(i = 0; i < 40; i++){ var g = (a + z) / 2; if(sum(g) > 0) a = g; else z = g; } level = (a + z) / 2; }
    sum(level);
    return { cx: cx, cy: cy, ang: ang, level: level, cut: cut, fill: fill, area: Math.max(area, L * W) };
  };
  E.padCost = function(p, o){ var left = p.cut * o.keep - p.fill; return p.cut * o.dig + p.area * o.top + (left > 0 ? left * o.take : -left * o.bring); };
  // The pad beside a tower: its long side faces it. ang and the side it lies on (1 or −1) give its middle.
  E.padAt = function(x, y, ang, side, o){ var r = E.reach(o) * side; return [x - Math.sin(ang * D2R) * r, y + Math.cos(ang * D2R) * r]; };
  /* Every 15 degrees, on both sides of the tower. free(cx, cy, ang): may a pad lie there? */
  E.bestPad = function(at, x, y, o, free){
    var best = null, flat = null;
    for(var side = 1; side >= -1; side -= 2) for(var a = 0; a < 180; a += 15){
      var c = E.padAt(x, y, a, side, o);
      if(free && !free(c[0], c[1], a)) continue;
      var p = E.pad(at, c[0], c[1], a, o, null, 4); p.side = side; p.cost = E.padCost(p, o);
      if(a === 0 && !flat) flat = p;
      if(!best || p.cost < best.cost - 1e-6) best = p;
    }
    if(!best){ c = E.padAt(x, y, 0, 1, o); best = E.pad(at, c[0], c[1], 0, o, null, 4); best.side = 1; best.tight = true; }
    var side_ = best.side, tight = best.tight; best = E.pad(at, best.cx, best.cy, best.ang, o, null, 2); best.side = side_; best.cost = E.padCost(best, o); if(tight) best.tight = true;
    best.flat = flat ? E.pad(at, flat.cx, flat.cy, 0, o, null, 2).cut : best.cut;
    return best;
  };

  /* ── A road's finished levels ──
     path: [[x, y], …]. The ground is smoothed, then no part may climb faster than o.climb. ends: levels to
     meet at the two ends, or null. Returns stations every `step` metres: { s, x, y, z ground, g finished }. */
  E.grade = function(at, path, o, ends, step){
    var len = 0, i, st = [], seg = 1, done = 0;
    for(i = 1; i < path.length; i++) len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    var n = Math.max(2, Math.round(len / (step || 10)) + 1), d = len / (n - 1), lim = o.climb / 100;
    for(i = 0; i < n; i++){
      var s = i * d, l = Math.hypot(path[seg][0] - path[seg - 1][0], path[seg][1] - path[seg - 1][1]);
      while(s > done + l && seg < path.length - 1){ done += l; seg++; l = Math.hypot(path[seg][0] - path[seg - 1][0], path[seg][1] - path[seg - 1][1]); }
      var t = l > 0 ? Math.min(1, (s - done) / l) : 0, x = path[seg - 1][0] + (path[seg][0] - path[seg - 1][0]) * t, y = path[seg - 1][1] + (path[seg][1] - path[seg - 1][1]) * t;
      st.push({ s: s, x: x, y: y, z: at(x, y), g: 0 });
    }
    var w = Math.max(1, Math.round(30 / d)), G = new Float64Array(n), U = new Float64Array(n), V = new Float64Array(n);
    for(i = 0; i < n; i++){ var a = 0, c = 0, r = Math.min(w, i, n - 1 - i); for(var k = -r; k <= r; k++){ a += st[i + k].z; c++; } G[i] = a / c; }
    if(ends){ if(ends[0] != null) G[0] = ends[0]; if(ends[1] != null) G[n - 1] = ends[1]; }
    // The lowest line above the ground and the highest below it that keep to the climb: halfway between them, cut makes the fill
    for(i = 0; i < n; i++){ U[i] = G[i]; V[i] = G[i]; }
    for(i = 1; i < n; i++){ U[i] = Math.max(U[i], U[i - 1] - lim * d); V[i] = Math.min(V[i], V[i - 1] + lim * d); }
    for(i = n - 2; i >= 0; i--){ U[i] = Math.max(U[i], U[i + 1] - lim * d); V[i] = Math.min(V[i], V[i + 1] + lim * d); }
    var steep = 0;
    for(i = 0; i < n; i++) st[i].g = (U[i] + V[i]) / 2;
    if(ends && ends[0] != null && Math.abs(st[0].g - ends[0]) < 0.02) st[0].g = ends[0];
    for(i = 1; i < n; i++) steep = Math.max(steep, Math.abs(st[i].g - st[i - 1].g) / d * 100);
    return { st: st, len: len, steep: steep, step: d };
  };

  /* ── Every work on one ground ──
     works, in the order they are built:
       { t: 'road', st, w, batter }                       a graded strip
       { t: 'pad', cx, cy, ang, l, w, level, batter }     a level pad
       { t: 'level', ring, level, batter }                a level area
       { t: 'slope', ring, plane: { x, y, z, gx, gy }, batter }
       { t: 'raise', ring, by, batter }
       { t: 'drain', line, w, depth, batter }  { t: 'basin', ring, depth, batter }
     Each may carry id. o.cell: the size of a square, 2 m unless given.
     The changed ground is kept in tiles of 64 by 64 squares, only where something is built. */
  var TN = 64;
  E.build = function(at, works, o){
    var c = o.cell || 2, tiles = new Map(), size = TN * c, sums = [];
    function key(i, j){ return i + ',' + j; }
    function tile(i, j){
      var k = key(i, j), t = tiles.get(k);
      if(t) return t;
      t = { i: i, j: j, x0: i * size, y0: j * size, a: new Float32Array(TN * TN), z: null, by: new Int16Array(TN * TN) };
      for(var q = 0; q < TN; q++) for(var p = 0; p < TN; p++) t.a[q * TN + p] = at(t.x0 + (p + 0.5) * c, t.y0 + (q + 0.5) * c);
      t.z = Float32Array.from(t.a); tiles.set(k, t);
      return t;
    }
    // Every square of a box: f(x, y, level now) gives the new level
    function paint(box, n, f){
      var i0 = Math.floor(box.x0 / c), i1 = Math.floor(box.x1 / c), j0 = Math.floor(box.y0 / c), j1 = Math.floor(box.y1 / c);
      for(var tj = Math.floor(j0 / TN); tj <= Math.floor(j1 / TN); tj++) for(var ti = Math.floor(i0 / TN); ti <= Math.floor(i1 / TN); ti++){
        var t = tile(ti, tj), p0 = Math.max(0, i0 - ti * TN), p1 = Math.min(TN - 1, i1 - ti * TN), q0 = Math.max(0, j0 - tj * TN), q1 = Math.min(TN - 1, j1 - tj * TN);
        for(var q = q0; q <= q1; q++) for(var p = p0; p <= p1; p++){ var k = q * TN + p, z = t.z[k], g = f(t.x0 + (p + 0.5) * c, t.y0 + (q + 0.5) * c, z); if(g !== z){ t.z[k] = g; t.by[k] = n + 1; } }
      }
    }
    function to(z, T, d, b){ var s = b > 0 ? d / b : d > 0 ? Infinity : 0; return z > T + s ? T + s : z < T - s ? T - s : z; }
    function grown(b, m){ return { x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m }; }
    function deep(box, T){ var m = 0, sx = Math.max(4, (box.x1 - box.x0) / 12), sy = Math.max(4, (box.y1 - box.y0) / 12); for(var y = box.y0; y <= box.y1 + 0.01; y += sy) for(var x = box.x0; x <= box.x1 + 0.01; x += sx) m = Math.max(m, Math.abs(at(x, y) - T(x, y))); return m; }
    works.forEach(function(w, n){
      var b = w.batter == null ? o.batter : w.batter, T, box, m;
      if(w.t === 'road'){
        // Squares near the strip take the level of the nearest place on it
        var near = new Map(), half = w.w / 2;
        for(var i = 1; i < w.st.length; i++){
          var A = w.st[i - 1], B = w.st[i], reach = half + b * Math.max(Math.abs(A.g - A.z), Math.abs(B.g - B.z)) * 1.3 + c, dx = B.x - A.x, dy = B.y - A.y, l2 = dx * dx + dy * dy;
          for(var j = Math.floor((Math.min(A.y, B.y) - reach) / c); j <= Math.floor((Math.max(A.y, B.y) + reach) / c); j++) for(var k = Math.floor((Math.min(A.x, B.x) - reach) / c); k <= Math.floor((Math.max(A.x, B.x) + reach) / c); k++){
            var x = (k + 0.5) * c, y = (j + 0.5) * c, t = l2 > 0 ? ((x - A.x) * dx + (y - A.y) * dy) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
            var d = Math.hypot(A.x + t * dx - x, A.y + t * dy - y); if(d > reach) continue;
            var id = j * 4194304 + k, was = near.get(id);
            if(!was || d < was[0]) near.set(id, [d, A.g + (B.g - A.g) * t, k, j]);
          }
        }
        near.forEach(function(q){ var ti = Math.floor(q[2] / TN), tj = Math.floor(q[3] / TN), tl = tile(ti, tj), kk = (q[3] - tj * TN) * TN + q[2] - ti * TN, z = tl.z[kk], g = to(z, q[1], Math.max(0, q[0] - half), b); if(g !== z){ tl.z[kk] = g; tl.by[kk] = n + 1; } });
        return;
      }
      if(w.t === 'pad'){
        var cs = Math.cos(w.ang * D2R), sn = Math.sin(w.ang * D2R), hl = w.l / 2, hw = w.w / 2, R = Math.hypot(hl, hw);
        box = { x0: w.cx - R, y0: w.cy - R, x1: w.cx + R, y1: w.cy + R };
        m = b * deep(box, function(){ return w.level; }) * 1.4 + 2 * c;
        paint(grown(box, m), n, function(x, y, z){ var ux = x - w.cx, uy = y - w.cy, u = Math.abs(ux * cs + uy * sn) - hl, v = Math.abs(-ux * sn + uy * cs) - hw; u = u > 0 ? u : 0; v = v > 0 ? v : 0; return to(z, w.level, Math.sqrt(u * u + v * v), b); });
        return;
      }
      if(w.t === 'drain'){
        box = FL.box([w.line]); m = w.w / 2 + b * w.depth * 1.5 + 2 * c;
        // The bottom falls evenly from one end to the other
        var len = FL.length(w.line), z0 = at(w.line[0][0], w.line[0][1]) - w.depth, z1 = at(w.line[w.line.length - 1][0], w.line[w.line.length - 1][1]) - w.depth;
        paint(grown(box, m), n, function(x, y, z){
          var bd = Infinity, bs = 0, run = 0;
          for(var i = 1; i < w.line.length; i++){ var p = w.line[i - 1], q = w.line[i], ex = q[0] - p[0], ey = q[1] - p[1], l = Math.hypot(ex, ey), t = l > 0 ? ((x - p[0]) * ex + (y - p[1]) * ey) / (l * l) : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; var d = Math.hypot(p[0] + t * ex - x, p[1] + t * ey - y); if(d < bd){ bd = d; bs = run + t * l; } run += l; }
          var T = z0 + (z1 - z0) * (len ? bs / len : 0) + Math.max(0, bd - w.w / 2) / (b || 1e-6); return z > T ? T : z;
        });
        return;
      }
      box = FL.box([w.ring]);
      var one = w.ring, out = function(x, y){ return FL.inside([one], x, y) ? 0 : FL.lineDist(x, y, one, true); };
      if(w.t === 'raise'){ m = b * Math.abs(w.by) + 2 * c; paint(grown(box, m), n, function(x, y, z){ var d = out(x, y) / (b || 1e-9), h = Math.max(0, Math.abs(w.by) - d); return h > 0 ? z + (w.by < 0 ? -h : h) : z; }); return; }
      if(w.t === 'basin'){ var low = E.lowest(at, one) - w.depth; m = b * deep(box, function(){ return low; }) * 1.2 + 2 * c; paint(grown(box, m), n, function(x, y, z){ var T = low + out(x, y) / (b || 1e-9); return z > T ? T : z; }); return; }
      T = w.t === 'slope' ? function(x, y){ return w.plane.z + w.plane.gx * (x - w.plane.x) + w.plane.gy * (y - w.plane.y); } : function(){ return w.level; };
      m = b * deep(box, T) * 1.4 + 2 * c;
      paint(grown(box, m), n, function(x, y, z){ return to(z, T(x, y), out(x, y), b); });
    });
    // What was dug and filled, by the last work to touch each square
    works.forEach(function(){ sums.push({ cut: 0, fill: 0, area: 0 }); });
    var tot = { cut: 0, fill: 0, area: 0, deepCut: 0, deepFill: 0 }, cell = c * c;
    tiles.forEach(function(t){
      for(var k = 0; k < TN * TN; k++){ var n = t.by[k]; if(!n) continue; var d = t.a[k] - t.z[k], s = sums[n - 1]; s.area += cell; if(d > 0){ s.cut += d * cell; if(d > tot.deepCut) tot.deepCut = d; } else { s.fill -= d * cell; if(-d > tot.deepFill) tot.deepFill = -d; } }
    });
    sums.forEach(function(s){ tot.cut += s.cut; tot.fill += s.fill; tot.area += s.area; });
    var left = tot.cut * o.keep - tot.fill;
    return {
      cell: c, tn: TN, tiles: tiles, each: sums, cut: tot.cut, fill: tot.fill, area: tot.area, deepCut: tot.deepCut, deepFill: tot.deepFill, kept: tot.cut * o.keep,
      bring: Math.max(0, -left), take: Math.max(0, left),
      cost: tot.cut * o.dig + tot.area * o.top + Math.max(0, -left) * o.bring + Math.max(0, left) * o.take,
      // The finished level at a point: the works' where there are any, the ground elsewhere
      at: function(x, y){
        var i = Math.floor(x / c), j = Math.floor(y / c), t = tiles.get(key(Math.floor(i / TN), Math.floor(j / TN)));
        if(!t) return at(x, y);
        var k = (j - t.j * TN) * TN + i - t.i * TN;
        return t.by[k] ? t.z[k] + (at(x, y) - t.a[k]) * 0.001 : at(x, y);
      },
      depth: function(x, y){ var i = Math.floor(x / c), j = Math.floor(y / c), t = tiles.get(key(Math.floor(i / TN), Math.floor(j / TN))); if(!t) return 0; var k = (j - t.j * TN) * TN + i - t.i * TN; return t.by[k] ? t.z[k] - t.a[k] : 0; }
    };
  };
  E.lowest = function(at, ring){ var b = FL.box([ring]), m = Infinity, s = Math.max(4, Math.max(b.x1 - b.x0, b.y1 - b.y0) / 20); for(var y = b.y0; y <= b.y1; y += s) for(var x = b.x0; x <= b.x1; x += s) if(FL.inside([ring], x, y)) m = Math.min(m, at(x, y)); ring.forEach(function(p){ m = Math.min(m, at(p[0], p[1])); }); return m; };
  // The level that makes cut equal fill over an area the reader drew
  E.balance = function(at, ring, o, batter){
    var b = FL.box([ring]), lo = Infinity, hi = -Infinity, s = Math.max(2, Math.max(b.x1 - b.x0, b.y1 - b.y0) / 40), P = [], bt = batter == null ? o.batter : batter;
    for(var y = b.y0; y <= b.y1; y += s) for(var x = b.x0; x <= b.x1; x += s) if(FL.inside([ring], x, y)){ var z = at(x, y); lo = Math.min(lo, z); hi = Math.max(hi, z); }
    if(!(hi >= lo)) return at(ring[0][0], ring[0][1]);
    var m = bt * (hi - lo) + s;
    for(y = b.y0 - m; y <= b.y1 + m; y += s) for(x = b.x0 - m; x <= b.x1 + m; x += s){ var d = FL.inside([ring], x, y) ? 0 : FL.lineDist(x, y, ring, true); if(d < m) P.push([at(x, y), bt > 0 ? d / bt : d > 0 ? 1e9 : 0]); }
    for(var i = 0; i < 40; i++){ var g = (lo + hi) / 2, q = 0; P.forEach(function(p){ var e = p[0] - g; q += e > p[1] ? (e - p[1]) * o.keep : -e > p[1] ? e + p[1] : 0; }); if(q > 0) lo = g; else hi = g; }
    return (lo + hi) / 2;
  };
  // The ground before and after along a line, every `step` metres
  E.section = function(at, built, a, b, step){
    var l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(l / (step || 1)) + 1), out = [];
    for(var i = 0; i < n; i++){ var t = i / (n - 1), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = at(x, y); out.push({ s: t * l, x: x, y: y, z: z, g: built ? built.at(x, y) : z }); }
    return out;
  };
  // What levelling a pad here would cost, from the slope alone: enough for the search to prefer easier ground
  E.quick = function(slope, o){ var cut = 0.125 * slope / 100 * o.padW * o.padW * o.padL; cut *= 1 + 0.3 * Math.min(4, slope / 5); return cut * o.dig + o.padL * o.padW * o.top; };
  return E;
});
