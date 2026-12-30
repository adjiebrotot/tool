/* ──────────────────────────────────────────────────────────────────────────
   FarmRoads: the way from every turbine to the grid connection

   Shared by the farm tools. Joins places by roads that keep off closed ground
   and never climb faster than allowed: straight where the land lets them, bent
   round it where it doesn't. Which places are joined to which is a trade between
   a short road and short cables, so several trees are tried (FarmCable.plan).

   FarmRoads.finder   finds one path, and remembers it
   FarmRoads.tree     joins all the places, from the grid connection out
   ────────────────────────────────────────────────────────────────────────── */
(function(root, make){
  var api = make();
  if(typeof module === 'object' && module.exports) module.exports = api; else root.FarmRoads = api;
})(typeof self !== 'undefined' ? self : this, function(){
  'use strict';
  var R = {};
  // Moves on the squares: eight ways and the knight's and longer moves between them, so a road can cross a slope at a fair angle
  var MOVES = [];
  (function(){ function g(a, b){ return b ? g(b, a % b) : a; } for(var i = -4; i <= 4; i++) for(var j = -4; j <= 4; j++) if((i || j) && g(Math.abs(i), Math.abs(j)) === 1) MOVES.push([i, j, Math.hypot(i, j)]); })();

  /* o: { at(x, y): the ground, closed(x, y): where no road may go, climb: %, cell: m, tilt }
     path(a, b) → { path, len, straight } or null. */
  R.finder = function(o){
    var kept = new Map(), c = o.cell || 25, lim = (o.climb || 14) / 100;
    function free(ax, ay, bx, by, sa, sb){
      var l = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(l / 20));
      for(var i = 1; i < n; i++){ var t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t; if((sa && t * l < 60) || (sb && (1 - t) * l < 60)) continue; if(o.closed && o.closed(x, y)) return false; }
      return true;
    }
    // Steepest climb over 60 m lengths of the ground along a line
    function climbs(ax, ay, bx, by){
      var l = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(l / 30)), z = [], m = 0, i;
      for(i = 0; i <= n; i++) z.push(o.at(ax + (bx - ax) * i / n, ay + (by - ay) * i / n));
      if(n === 1) return Math.abs(z[1] - z[0]) / Math.max(l, 1);
      for(i = 2; i <= n; i++) m = Math.max(m, Math.abs(z[i] - z[i - 2]) / (2 * l / n));
      return m;
    }
    function fine(ax, ay, bx, by, sa, sb){ return free(ax, ay, bx, by, sa, sb) && (!o.at || climbs(ax, ay, bx, by) <= lim + 1e-9); }
    function around(a, b){
      var len = Math.hypot(b.x - a.x, b.y - a.y);
      for(var room = 0.35; room < 3; room *= 2.4){ var p = search(a, b, Math.max(500, len * room)); if(p) return p; }
      return null;
    }
    // A* over squares of c metres, no move steeper than allowed
    function search(a, b, room){
      var x0 = Math.min(a.x, b.x) - room, y0 = Math.min(a.y, b.y) - room, nx = Math.ceil((Math.max(a.x, b.x) + room - x0) / c), ny = Math.ceil((Math.max(a.y, b.y) + room - y0) / c), s = c;
      while(nx * ny > 400000){ s *= 1.5; nx = Math.ceil((Math.max(a.x, b.x) + room - x0) / s); ny = Math.ceil((Math.max(a.y, b.y) + room - y0) / s); }
      var N = nx * ny, G = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), shut = new Uint8Array(N), Z = o.at ? new Float32Array(N).fill(NaN) : null, bar = new Uint8Array(N);
      var ai = Math.floor((a.x - x0) / s), aj = Math.floor((a.y - y0) / s), bi = Math.floor((b.x - x0) / s), bj = Math.floor((b.y - y0) / s), S = aj * nx + ai, T = bj * nx + bi;
      function z(k){ if(Z[k] !== Z[k]) Z[k] = o.at(x0 + (k % nx + 0.5) * s, y0 + (((k / nx) | 0) + 0.5) * s); return Z[k]; }
      function no(k){ if(!bar[k]){ var i = k % nx, j = (k / nx) | 0, near = Math.abs(i - ai) + Math.abs(j - aj) < 4 || Math.abs(i - bi) + Math.abs(j - bj) < 4; bar[k] = !near && o.closed && o.closed(x0 + (i + 0.5) * s, y0 + (j + 0.5) * s) ? 1 : 2; } return bar[k] === 1; }
      var heap = [[0, S]]; G[S] = 0;
      function push(q){ heap.push(q); var i = heap.length - 1; while(i){ var p = (i - 1) >> 1; if(heap[p][0] <= heap[i][0]) break; var t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; } }
      function pop(){ var top = heap[0], last = heap.pop(); if(heap.length){ heap[0] = last; var i = 0; for(;;){ var l = 2 * i + 1, m = i; if(l < heap.length && heap[l][0] < heap[m][0]) m = l; if(l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1; if(m === i) break; var t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m; } } return top; }
      while(heap.length){
        var q = pop(), k = q[1];
        if(shut[k]) continue; shut[k] = 1;
        if(k === T) break;
        var i = k % nx, j = (k / nx) | 0;
        for(var m = 0; m < MOVES.length; m++){
          var mi = i + MOVES[m][0], mj = j + MOVES[m][1]; if(mi < 0 || mj < 0 || mi >= nx || mj >= ny) continue;
          var t = mj * nx + mi; if(shut[t] || no(t)) continue;
          var l = MOVES[m][2] * s, mid = Math.round(j + MOVES[m][1] / 2) * nx + Math.round(i + MOVES[m][0] / 2);
          if(MOVES[m][2] > 1.5 && no(mid)) continue;
          if(Z){ var g = Math.abs(z(t) - z(k)) / l; if(g > lim) continue; }
          // A turn costs a little, so the road doesn't wander
          var d = G[k] + l * (1 + (from[k] >= 0 && turn(from[k], k, t) ? 0.04 : 0));
          if(d < G[t]){ G[t] = d; from[t] = k; push([d + Math.hypot(mi - bi, mj - bj) * s, t]); }
        }
      }
      function turn(p, q, r){ var ax = q % nx - p % nx, ay = ((q / nx) | 0) - ((p / nx) | 0), bx = r % nx - q % nx, by = ((r / nx) | 0) - ((q / nx) | 0); return Math.abs(ax * by - ay * bx) > 0.01 || ax * bx + ay * by < 0; }
      if(!shut[T]) return null;
      var line = [], at = T; while(at >= 0){ line.push([x0 + (at % nx + 0.5) * s, y0 + (((at / nx) | 0) + 0.5) * s]); at = from[at]; }
      line.reverse(); line[0] = [a.x, a.y]; line[line.length - 1] = [b.x, b.y];
      return taut(line);
    }
    // Pull the path tight: leave out every corner the road can do without
    function taut(line){
      var out = [line[0]], i = 0, n = line.length - 1;
      while(i < n){ var j = Math.min(n, i + 60); while(j > i + 1 && !fine(line[i][0], line[i][1], line[j][0], line[j][1], i === 0, j === n)) j--; out.push(line[j]); i = j; }
      return out;
    }
    function path(a, b){
      var k = a.x + ',' + a.y + '>' + b.x + ',' + b.y, q = kept.get(k);
      if(q !== undefined) return q;
      var back = kept.get(b.x + ',' + b.y + '>' + a.x + ',' + a.y);
      if(back !== undefined) return back && { path: back.path.slice().reverse(), len: back.len, straight: back.straight };
      if(fine(a.x, a.y, b.x, b.y, true, true)) q = { path: [[a.x, a.y], [b.x, b.y]], len: Math.hypot(b.x - a.x, b.y - a.y), straight: true };
      else { var p = around(a, b), l = 0; if(p) for(var i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); q = p ? { path: p, len: l, straight: false } : null; }
      kept.set(k, q);
      return q;
    }
    return { path: path, climbs: climbs, fine: fine };
  };

  /* Joins every node to node 0, the grid connection. `pull` from 0 (the least road) towards 1 (each
     straight to the grid connection) weighs how far a node ends up from it.
     Returns { parent, edge: [{ path, len }], len, order } or, where a node can't be reached, a straight edge marked `cut`. */
  R.tree = function(nodes, finder, pull){
    var n = nodes.length, best = new Float64Array(n).fill(Infinity), via = new Int32Array(n).fill(-1), sure = new Uint8Array(n), D = new Float64Array(n), done = new Uint8Array(n), parent = new Int32Array(n).fill(-1), edge = new Array(n), order = [0], total = 0;
    done[0] = 1;
    function air(i, j){ return Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y); }
    var tried = {};
    function offer(from){ for(var i = 1; i < n; i++) if(!done[i]){ var k = from + '>' + i, d = tried[k] !== undefined ? tried[k] : air(from, i), c = d + pull * D[from]; if(c < best[i]){ best[i] = c; via[i] = from; sure[i] = tried[k] !== undefined ? 1 : 0; } } }
    // The best way to a node once some of its paths are known to be longer than they look
    function again(i){ best[i] = Infinity; for(var q = 0; q < order.length; q++){ var j = order[q], k = j + '>' + i, d = tried[k] !== undefined ? tried[k] : air(j, i), c = d + pull * D[j]; if(c < best[i]){ best[i] = c; via[i] = j; sure[i] = tried[k] !== undefined ? 1 : 0; } } }
    offer(0);
    while(order.length < n){
      var at = -1, m = Infinity;
      for(var i = 1; i < n; i++) if(!done[i] && best[i] < m){ m = best[i]; at = i; }
      if(at < 0){
        // No road reaches what is left: join it by a straight line and say so
        for(i = 1; i < n; i++) if(!done[i]){ var nj = 0, nd = Infinity; order.forEach(function(j){ var d = air(i, j); if(d < nd){ nd = d; nj = j; } }); parent[i] = nj; edge[i] = { path: [[nodes[nj].x, nodes[nj].y], [nodes[i].x, nodes[i].y]], len: nd, cut: true }; D[i] = D[nj] + nd; total += nd; done[i] = 1; order.push(i); }
        break;
      }
      if(!sure[at]){ var p = finder.path(nodes[via[at]], nodes[at]); tried[via[at] + '>' + at] = p ? p.len : Infinity; again(at); continue; }
      p = finder.path(nodes[via[at]], nodes[at]);
      parent[at] = via[at]; edge[at] = { path: p.path, len: p.len, straight: p.straight }; D[at] = D[via[at]] + p.len; total += p.len; done[at] = 1; order.push(at); offer(at);
    }
    return { parent: parent, edge: edge, len: total, order: order, dist: D };
  };

  // Corners rounded to a radius, as far as the lengths beside them allow. tight: how many could not be
  R.round = function(path, radius){
    var out = [path[0]], tight = 0;
    for(var i = 1; i < path.length - 1; i++){
      var a = path[i - 1], b = path[i], c = path[i + 1], ux = a[0] - b[0], uy = a[1] - b[1], vx = c[0] - b[0], vy = c[1] - b[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy), co = (ux * vx + uy * vy) / (lu * lv), th = Math.acos(Math.max(-1, Math.min(1, co)));
      if(th > 3.1){ out.push(b); continue; }
      var want = radius / Math.tan(th / 2), t = Math.min(want, lu * 0.48, lv * 0.48), r = t * Math.tan(th / 2);
      if(t < want - 0.01) tight++;
      var p = [b[0] + ux / lu * t, b[1] + uy / lu * t], q = [b[0] + vx / lv * t, b[1] + vy / lv * t], n = Math.max(2, Math.ceil((Math.PI - th) * 6)), bx = ux / lu + vx / lv, by = uy / lu + vy / lv, bl = Math.hypot(bx, by), h = r / Math.sin(th / 2), cx = b[0] + bx / bl * h, cy = b[1] + by / bl * h, a0 = Math.atan2(p[1] - cy, p[0] - cx), a1 = Math.atan2(q[1] - cy, q[0] - cx), da = a1 - a0;
      while(da > Math.PI) da -= 2 * Math.PI; while(da < -Math.PI) da += 2 * Math.PI;
      for(var k = 0; k <= n; k++) out.push([cx + r * Math.cos(a0 + da * k / n), cy + r * Math.sin(a0 + da * k / n)]);
    }
    out.push(path[path.length - 1]);
    return { path: out, tight: tight };
  };
  return R;
});
