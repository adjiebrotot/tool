/* Project Scheduler: where the network diagrams put their nodes.

   On its own a diagram lays itself out (PSDraw's columns by rank). Once the
   reader drags a node, or presses Compact, the diagram is drawn from a layout
   kept in the project instead (P.lay.arrow, P.lay.node), so it travels in the
   mini cache, a scenario file and a Share link:

     { n: { <node key>: [x, y] }, w: { <arrow key>: [[x, y], ...] } }

   n holds each node's centre, w the bends of an arrow that does not run
   straight (the lanes Compact routes it through). The keys name rows by their
   id, never their place in the table, so moving a row keeps its node where
   the reader put it. A node the layout does not know yet (a new task, or an
   event the links now ask for) is placed next to the nodes it joins, on a
   free spot, and an arrow without bends simply runs from one node to the
   other.

   Compact wraps the diagram's columns into bands stacked one under the other
   (as text wraps into lines), as many as bring it nearest the shape asked
   for. An arrow from one band to a later one leaves its band on the right,
   runs left along a lane in the gap below and comes in from the left.
   Nothing is ever placed on top of anything else: every node is a box
   (an event's ring in its square) kept a margin clear of every other.

   Loaded after draw.js as window.PSArrange. Reads nothing from the page.    */
(function (global) {
  'use strict';
  var D = global.PSDraw;
  var M = 40;                       // the drawing's outer margin, as PSDraw's
  var LANE = 11;                    // between two lanes

  /* ── Sizes: a node's half box, the room it keeps clear, the columns ── */
  function geoOf(kind, A, gran) {
    if (kind === 'arrow') {
      var g = D.arrowGeom(A, gran || 'day');
      return { kind: kind, hw: g.NR, hh: g.NR, sx: 16, sy: 16, colW: g.colW, gapY: g.gapY, padX: g.pad, padY: g.pad,
               port: Math.round(g.colW * 0.55), below: g.NR + 26, above: g.NR + 44, minW: 0, keyH: 0, top: g.top };
    }
    var NB = D.NB;
    return { kind: kind, hw: NB.w / 2, hh: NB.h / 2, sx: 28, sy: 18, colW: NB.w + 86, gapY: NB.h + 34, padX: NB.w / 2 + 8, padY: NB.h / 2 + 8,
             port: NB.w / 2 + 34, below: NB.h / 2 + 20, above: NB.h / 2 + 20, minW: 600, keyH: NB.h + 30, top: 0 };
  }
  function autoLayout(A, S, geo) {
    return D.aoaLayout(A, S, { colW: geo.colW, gapY: geo.gapY, padX: geo.padX, padY: geo.padY, top: geo.top || 0 });
  }

  /* ── Keys that outlive a row's place in the table ── */
  // An event's key names rows by their place (own:3, grp:2,5, end:4:p); this one by their id.
  function nodeKeyOf(kind, key, ids) {
    if (kind === 'node') return 'a' + ids[+key.slice(1)];
    if (key === 'START' || key === 'END') return key;
    var m = /^(own|grp|end):([\d,]+)(:p)?$/.exec(key);
    if (!m) return key;
    var list = m[2].split(',').map(function (k) { return ids[+k]; });
    if (m[1] === 'grp') list.sort(function (a, b) { return a - b; });
    return m[1] + ':' + list.join(',') + (m[3] || '');
  }
  function keysOf(kind, A, S) {
    var ids = S.rows.map(function (x) { return x.id; }), node = {}, seen = {};
    A.nodes.forEach(function (N) { node[N.key] = nodeKeyOf(kind, N.key, ids); });
    var arrow = A.arrows.map(function (a) {
      var f = node[a.from], t = node[a.to], k;
      if (a.kind === 'act') k = 'A' + ids[a.row];
      else if (a.kind === 'link' && kind === 'node') k = 'L';
      else if (a.kind === 'link' && a.link) k = 'L' + ids[a.link.a] + '>' + ids[a.link.b];
      else k = 'D';
      k += '|' + f + '>' + t;
      seen[k] = (seen[k] || 0) + 1;
      return seen[k] > 1 ? k + '#' + seen[k] : k;
    });
    return { node: node, arrow: arrow };
  }

  /* ── Boxes and free spots ── */
  function clash(geo, x1, y1, x2, y2) {
    return Math.abs(x1 - x2) < 2 * geo.hw + geo.sx && Math.abs(y1 - y2) < 2 * geo.hh + geo.sy;
  }
  function lowX(geo) { return M + geo.padX; }
  // The arrow diagram keeps a band above its events (geo.top) for the key of an event.
  function lowY(geo) { return M + geo.padY + (geo.top || 0); }
  // The free spot nearest (x, y): clear of every placed node, and inside the drawing's top left margin.
  function freeSpot(geo, placed, x, y, skip) {
    var bx = lowX(geo), by = lowY(geo);
    x = Math.max(bx, x); y = Math.max(by, y);
    function ok(px, py) {
      if (px < bx - 0.01 || py < by - 0.01) return false;
      for (var i = 0; i < placed.length; i++) {
        var p = placed[i];
        if (p.key !== skip && clash(geo, px, py, p.x, p.y)) return false;
      }
      return true;
    }
    if (ok(x, y)) return [x, y];
    var step = 8;
    for (var r = 1; r <= 120; r++) {
      var best = null, bd = Infinity;
      for (var i = -r; i <= r; i++) {
        [[i, -r], [i, r], [-r, i], [r, i]].forEach(function (d) {
          var px = x + d[0] * step, py = y + d[1] * step;
          if (!ok(px, py)) return;
          var dd = d[0] * d[0] + d[1] * d[1];
          if (dd < bd) { bd = dd; best = [px, py]; }
        });
      }
      if (best) return best;
    }
    // Nowhere near: to the right of everything.
    var mx = bx;
    placed.forEach(function (p) { mx = Math.max(mx, p.x + 2 * geo.hw + geo.sx); });
    return [mx, y];
  }

  /* ── A layout kept in the project, as a drawing's layout (V, chains, W, H) ── */
  function build(A, S, kind, lay, geo) {
    var K = keysOf(kind, A, S), n = (lay && lay.n) || {}, w = (lay && lay.w) || {};
    // A layout kept before the diagram had a band for its key moves down as a whole, as it is.
    if (geo.top) {
      var mn = Infinity, mb = Infinity;
      Object.keys(n).forEach(function (k) { mn = Math.min(mn, n[k][1]); });
      Object.keys(w).forEach(function (k) { w[k].forEach(function (q) { mb = Math.min(mb, q[1]); }); });
      var dy = Math.max(0, isFinite(mn) ? lowY(geo) - mn : 0, isFinite(mb) ? M + geo.top - (mb + geo.padY - 14) : 0);
      if (dy) {
        var n2 = {}, w2 = {};
        Object.keys(n).forEach(function (k) { n2[k] = [n[k][0], n[k][1] + dy]; });
        Object.keys(w).forEach(function (k) { w2[k] = w[k].map(function (q) { var r = q.slice(); r[1] += dy; return r; }); });
        n = n2; w = w2;
      }
    }
    var V = {}, placed = [], fresh = {}, auto = null;
    function autoAt(key) { if (!auto) auto = autoLayout(A, S, geo); return auto.V[key]; }
    // Known nodes first, in the network's order, each clear of those before it.
    A.nodes.forEach(function (N) {
      var p = n[K.node[N.key]];
      if (!p) return;
      var at = freeSpot(geo, placed, p[0], p[1]);
      if (at[0] !== p[0] || at[1] !== p[1]) fresh[N.key] = 1;
      V[N.key] = { key: N.key, rank: N.rank, real: N, x: at[0], y: at[1] };
      placed.push(V[N.key]);
    });
    // Then the new ones, beside what they join.
    var outs = {}, ins = {};
    A.arrows.forEach(function (a) { (outs[a.from] = outs[a.from] || []).push(a.to); (ins[a.to] = ins[a.to] || []).push(a.from); });
    A.nodes.forEach(function (N) {
      if (V[N.key]) return;
      var before = (ins[N.key] || []).filter(function (k) { return V[k]; }), after = (outs[N.key] || []).filter(function (k) { return V[k]; });
      var x, y;
      if (before.length) {
        x = Math.max.apply(null, before.map(function (k) { return V[k].x; })) + geo.colW;
        y = before.reduce(function (s, k) { return s + V[k].y; }, 0) / before.length;
      } else if (after.length) {
        x = Math.min.apply(null, after.map(function (k) { return V[k].x; })) - geo.colW;
        y = after.reduce(function (s, k) { return s + V[k].y; }, 0) / after.length;
      } else { var v = autoAt(N.key); x = v.x; y = v.y; }
      var at = freeSpot(geo, placed, x, y);
      V[N.key] = { key: N.key, rank: N.rank, real: N, x: at[0], y: at[1] };
      placed.push(V[N.key]);
      fresh[N.key] = 1;
    });
    // Arrows: their bends while both ends stay where the bends were made for.
    var chains = A.arrows.map(function (a, ai) {
      var bends = w[K.arrow[ai]], c = [V[a.from]];
      if (Array.isArray(bends) && !fresh[a.from] && !fresh[a.to]) bends.forEach(function (p) { c.push({ x: p[0], y: p[1], virt: true, lane: p[2] === 1 }); });
      c.push(V[a.to]);
      return c;
    });
    return finish({ V: V, chains: chains, colW: geo.colW, manual: true, keys: K }, geo);
  }
  // The drawing's size: everything in it, and the margins.
  function finish(L, geo) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    function take(ax, ay, bx, by) { x0 = Math.min(x0, ax); y0 = Math.min(y0, ay); x1 = Math.max(x1, bx); y1 = Math.max(y1, by); }
    Object.keys(L.V).forEach(function (k) { var v = L.V[k]; take(v.x - geo.padX, v.y - geo.padY, v.x + geo.padX, v.y + geo.padY); });
    L.chains.forEach(function (c) { c.forEach(function (p) { if (p.virt) take(p.x - 14, p.y - 14, p.x + 14, p.y + 14); }); });
    if (!isFinite(x0)) { x0 = y0 = M; x1 = y1 = M; }
    // Never closer to the top left than the margin (a layout from elsewhere may be): all of it moves.
    var dx = Math.max(0, M - x0), dy = Math.max(0, M + (geo.top || 0) - y0);
    if (dx || dy) {
      Object.keys(L.V).forEach(function (k) { L.V[k].x += dx; L.V[k].y += dy; });
      L.chains.forEach(function (c) { c.forEach(function (p) { if (p.virt) { p.x += dx; p.y += dy; } }); });
    }
    L.W = x1 + dx + M;
    L.H = y1 + dy + M + 16;
    return L;
  }
  // A drawn layout written down: every node's centre and the bends of each arrow.
  function record(L, K, ox) {
    ox = ox || 0;
    var lay = { n: {}, w: {} };
    Object.keys(K.node).forEach(function (key) {
      var v = L.V[key];
      if (v) lay.n[K.node[key]] = [Math.round(v.x + ox), Math.round(v.y)];
    });
    L.chains.forEach(function (c, ai) {
      var mid = c.slice(1, -1);
      if (mid.length) lay.w[K.arrow[ai]] = mid.map(function (p) { var q = [Math.round(p.x + ox), Math.round(p.y)]; if (p.lane) q.push(1); return q; });
    });
    return lay;
  }
  // Up against the top left margin: what a drag let go of leaves.
  function tidy(lay, geo) {
    var x0 = Infinity, y0 = Infinity;
    Object.keys(lay.n).forEach(function (k) { x0 = Math.min(x0, lay.n[k][0]); y0 = Math.min(y0, lay.n[k][1]); });
    Object.keys(lay.w).forEach(function (k) { lay.w[k].forEach(function (p) { x0 = Math.min(x0, p[0] + geo.padX - 14); y0 = Math.min(y0, p[1] + geo.padY - 14); }); });
    if (!isFinite(x0)) return { dx: 0, dy: 0 };
    var dx = Math.round(lowX(geo) - x0), dy = Math.round(lowY(geo) - y0);
    if (dx || dy) {
      Object.keys(lay.n).forEach(function (k) { lay.n[k][0] += dx; lay.n[k][1] += dy; });
      Object.keys(lay.w).forEach(function (k) { lay.w[k].forEach(function (p) { p[0] += dx; p[1] += dy; }); });
    }
    return { dx: dx, dy: dy };
  }

  /* ── Compact: the columns wrapped into bands ── */
  function banded(A, S, geo, m) {
    var maxRank = 0;
    A.nodes.forEach(function (N) { maxRank = Math.max(maxRank, N.rank); });
    var nb = Math.floor(maxRank / m) + 1, byKey = {};
    A.nodes.forEach(function (N) { byKey[N.key] = N; });
    function band(key) { return Math.floor(byKey[key].rank / m); }
    var bands = [];
    for (var b = 0; b < nb; b++) bands.push({ nodes: [], arrows: [], idx: [] });
    A.nodes.forEach(function (N) { var b = band(N.key); bands[b].nodes.push({ key: N.key, rank: N.rank - b * m + 1, critical: N.critical }); });
    var cross = [];
    A.arrows.forEach(function (a, ai) {
      var f = band(a.from), t = band(a.to);
      var base = { kind: a.kind, critical: a.critical };
      if (f === t) { bands[f].arrows.push(Object.assign({ from: a.from, to: a.to }, base)); bands[f].idx.push({ ai: ai, part: 'all' }); return; }
      // Arrows run forward in rank, so a crossing arrow always goes to a later band.
      var out = 'out:' + ai, inn = 'in:' + ai;
      bands[f].nodes.push({ key: out, rank: m + 1, port: true });
      bands[f].arrows.push(Object.assign({ from: a.from, to: out }, base)); bands[f].idx.push({ ai: ai, part: 'head' });
      bands[t].nodes.push({ key: inn, rank: 0, port: true });
      bands[t].arrows.push(Object.assign({ from: inn, to: a.to }, base)); bands[t].idx.push({ ai: ai, part: 'tail' });
      cross.push({ ai: ai, f: f, t: t });
    });
    // Each band on its own: columns 1..m for its ranks, its ports just outside them.
    var parts = {}, out = [];
    bands.forEach(function (B, bi) {
      var Lb = D.aoaLayout({ nodes: B.nodes, arrows: B.arrows }, S, { colW: geo.colW, gapY: geo.gapY, padX: 0, padY: 0 });
      // A port stands level with the step next to it, a few pixels from the other ports there, so the arrow runs straight in or out.
      var byNb = {};
      B.idx.forEach(function (it, j) {
        if (it.part === 'all') return;
        var c = Lb.chains[j], port = it.part === 'head' ? c[c.length - 1] : c[0], nb = it.part === 'head' ? c[c.length - 2] : c[1];
        var g = it.part + ':' + nb.key;
        (byNb[g] = byNb[g] || { nb: nb, ports: [] }).ports.push(port);
      });
      Object.keys(byNb).forEach(function (g) {
        var e = byNb[g], n = e.ports.length;
        e.ports.sort(function (a, b) { return a.y - b.y; }).forEach(function (pt, i) { pt.y = e.nb.y + (i - (n - 1) / 2) * 8; });
      });
      var last = 0;
      B.nodes.forEach(function (N) { if (!N.port) last = Math.max(last, N.rank); });
      var y0 = Infinity, y1 = -Infinity;
      Object.keys(Lb.V).forEach(function (k) {
        var v = Lb.V[k], r = v.rank;
        v.bx = r === 0 ? -geo.port : r === m + 1 ? (last - 1) * geo.colW + geo.port : (r - 1) * geo.colW;
        v.by = v.y;
        y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      });
      Object.keys(Lb.V).forEach(function (k) { Lb.V[k].by -= y0; });
      out.push({ L: Lb, h: y1 - y0, last: last });
      B.idx.forEach(function (it, j) { (parts[it.ai] = parts[it.ai] || {})[it.part] = Lb.chains[j]; });
    });
    // Lanes: each crossing arrow takes one on the right of its band, one in the gap below it and one on the left.
    var gapLanes = bands.map(function () { return 0; });
    var byGap = bands.map(function () { return []; });
    cross.forEach(function (c) { byGap[c.f].push(c); });
    byGap.forEach(function (list, gi) {
      // The lowest port takes the inner lane on the right and the shallowest in the gap; a higher one goes round it, so none cross.
      list.sort(function (p, q) { return parts[q.ai].head[parts[q.ai].head.length - 1].by - parts[p.ai].head[parts[p.ai].head.length - 1].by; });
      list.forEach(function (c, j) { c.r = j; c.g = j; });
      gapLanes[gi] = list.length;
    });
    // Band tops: room under each band for the labels, its lanes, then room above the next.
    var top = [], y = 0;
    bands.forEach(function (B, bi) {
      top.push(y);
      y += out[bi].h + geo.below + Math.max(0, gapLanes[bi] - 1) * LANE + geo.above;
    });
    cross.forEach(function (c) { c.laneY = top[c.f] + out[c.f].h + geo.below + c.g * LANE; });
    // Left lanes: the deepest first takes the innermost lane free over its whole run.
    var spans = [];
    cross.slice().sort(function (p, q) { return q.laneY - p.laneY; }).forEach(function (c) {
      var tail = parts[c.ai].tail, yIn = top[c.t] + tail[0].by;
      c.yIn = yIn;
      var l = 0;
      while (spans.some(function (s) { return s.l === l && s.a < yIn + 6 && c.laneY - 6 < s.b; })) l++;
      c.l = l;
      spans.push({ l: l, a: c.laneY, b: yIn });
    });
    // Everything in one drawing.
    var V = {}, chains = [];
    bands.forEach(function (B, bi) {
      Object.keys(out[bi].L.V).forEach(function (k) {
        var v = out[bi].L.V[k];
        v.fx = v.bx; v.fy = v.by + top[bi];
        if (byKey[k]) V[k] = { key: k, rank: byKey[k].rank, real: byKey[k], x: v.fx, y: v.fy };
      });
    });
    function pt(v) { return byKey[v.key] ? V[v.key] : { x: v.fx, y: v.fy, virt: true }; }
    A.arrows.forEach(function (a, ai) {
      var P = parts[ai];
      if (P.all) { chains[ai] = P.all.map(pt); return; }
      var c = cross.filter(function (x) { return x.ai === ai; })[0];
      var head = P.head.map(pt), tail = P.tail.map(pt);
      var port = head.pop(), entry = tail.shift();
      var xr = port.x + 14 + c.r * LANE, xl = entry.x - 14 - c.l * LANE;
      chains[ai] = head.concat([{ x: xr, y: port.y, virt: true, lane: true }, { x: xr, y: c.laneY, virt: true, lane: true }, { x: xl, y: c.laneY, virt: true, lane: true },
        { x: xl, y: entry.y, virt: true, lane: true }]).concat(tail);
    });
    // Up against the margins.
    var x0 = Infinity, y0 = Infinity;
    Object.keys(V).forEach(function (k) { x0 = Math.min(x0, V[k].x - geo.padX); y0 = Math.min(y0, V[k].y - geo.padY); });
    chains.forEach(function (c) { c.forEach(function (p) { if (p.virt) { x0 = Math.min(x0, p.x - 14); y0 = Math.min(y0, p.y - 14); } }); });
    var dx = M - x0, dy = M + (geo.top || 0) - y0;
    Object.keys(V).forEach(function (k) { V[k].x += dx; V[k].y += dy; });
    chains.forEach(function (c) { c.forEach(function (p) { if (p.virt) { p.x += dx; p.y += dy; } }); });
    return finish({ V: V, chains: chains, colW: geo.colW, manual: true, bands: nb }, geo);
  }
  // The shape a layout is drawn at: the node diagram's key above it, and its least width.
  function shape(L, geo) { return Math.max(L.W, geo.minW) / (L.H + geo.keyH); }
  // How many bands, then how much more room between the columns (too tall) or the rows (too wide):
  // the nearest shape wins, a looser one only when it is clearly nearer.
  function compact(A, S, kind, ratio, geo) {
    var maxRank = 0;
    A.nodes.forEach(function (N) { maxRank = Math.max(maxRank, N.rank); });
    function score(L, st) { return Math.abs(Math.log(shape(L, geo) / ratio)) + 0.12 * (st - 1); }
    var cands = [], tried = {};
    for (var b = 1; b <= Math.min(maxRank + 1, 40); b++) {
      var m = Math.ceil((maxRank + 1) / b);
      if (tried[m]) continue;
      tried[m] = 1;
      var L = banded(A, S, geo, m);
      cands.push({ m: m, L: L, s: score(L, 1) });
    }
    cands.sort(function (p, q) { return p.s - q.s; });
    var best = cands[0];
    cands.slice(0, 3).forEach(function (c) {
      var wide = shape(c.L, geo) < ratio;
      [1.15, 1.3, 1.5].forEach(function (st) {
        var g = Object.assign({}, geo);
        if (wide) { g.colW = geo.colW * st; g.port = geo.port * st; }
        else { g.gapY = geo.gapY * st; g.below = geo.below * st; g.above = geo.above * st; }
        var L = banded(A, S, g, c.m), sc = score(L, st);
        if (sc < best.s - 1e-9) best = { m: c.m, L: L, s: sc };
      });
    });
    return best.L;
  }

  /* ── Checks (for the tests and the audit) ── */
  // Pairs of nodes that sit on each other, and arrows that pass through a node they do not join.
  function overlaps(L, geo) {
    var ks = Object.keys(L.V), out = [];
    for (var i = 0; i < ks.length; i++) for (var j = i + 1; j < ks.length; j++) {
      var a = L.V[ks[i]], b = L.V[ks[j]];
      if (Math.abs(a.x - b.x) < 2 * geo.hw + 2 && Math.abs(a.y - b.y) < 2 * geo.hh + 2) out.push(ks[i] + ' on ' + ks[j]);
    }
    return out;
  }
  function crossings(L, A, geo) {
    var out = [];
    L.chains.forEach(function (c, ai) {
      var a = A.arrows[ai];
      for (var s = 0; s + 1 < c.length; s++) {
        var p = c[s], q = c[s + 1];
        // Only the straight runs: lanes and the steps through a band's columns.
        if (Math.abs(p.x - q.x) > 0.5 && Math.abs(p.y - q.y) > 0.5) continue;
        Object.keys(L.V).forEach(function (k) {
          if (k === a.from || k === a.to) return;
          var v = L.V[k];
          var x0 = Math.min(p.x, q.x), x1 = Math.max(p.x, q.x), y0 = Math.min(p.y, q.y), y1 = Math.max(p.y, q.y);
          if (x1 > v.x - geo.hw && x0 < v.x + geo.hw && y1 > v.y - geo.hh && y0 < v.y + geo.hh) out.push(a.from + '>' + a.to + ' through ' + k);
        });
      }
    });
    return out;
  }

  global.PSArrange = { geo: geoOf, keys: keysOf, build: build, record: record, tidy: tidy, compact: compact, freeSpot: freeSpot,
    clash: clash, overlaps: overlaps, crossings: crossings, shape: shape, auto: autoLayout, M: M };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.PSArrange;
})(typeof window !== 'undefined' ? window : globalThis);
