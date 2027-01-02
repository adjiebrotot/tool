/* Transmission Line Optimal Router: the towers.
 *
 * Off unless the reader ticks "Also optimise tower placement" (p.towers.on). The router
 * (tlr-core.js) finds a line; this file stands towers along it, on the ground's elevation:
 *
 *   Stage A  an exact dynamic programme over the ground profile. Towers may stand every STEP
 *            metres; both ends and every angle point must carry one. The state is the last span
 *            (both towers and their heights), because a tower's wind and weight span need both
 *            of its neighbours.
 *   Stage B  angle points are moved, merged or dropped where the cost of the line with its
 *            towers falls, and the towers are placed again.
 *   Stage C  only where a limit is still broken: the route and the towers are searched together
 *            on a lattice, wires allowed over avoided land at a price, towers never.
 *
 * Money: the construction cost a metre already includes towers, so it is split and never added
 * to. The wires' share is what is left of it after the cheapest tower cost a metre on flat, open
 * ground (flatTower). Each tower pays the land and slope factor of its own site; the wires pay
 * the factor of the land under them, except over water, roads and railways.
 *
 * Mechanics: a level span is a parabola; the tension comes from the everyday tension by the
 * change of state equation on each section's ruling span (tensionAt).
 *
 * Loaded after tlr-core.js by the worker (tlr-worker.js) and the page, and by Node for the audit. */
(function (root) {
  'use strict';
  var TLR = root.TLR || (typeof require === 'function' ? require('./tlr-core.js') : null);

  var STEP = 20;          // metres between the places a tower may stand
  var GROUND = 5;         // metres between the ground points a span is checked against
  var EVERY_T = 15;       // the everyday temperature, degrees C

  /* ── The options ───────────────────────────────────────────────────────────
     Defaults for one 132 kV single circuit family of towers with ACSR Drake: planning values.
     Lengths in metres, money in the run's currency. clamp: [least, most]. */
  var DEF = {
    clear: 7.5, margin: 4,
    weight: 15.97, area: 468.6, modulus: 69.6, expansion: 18.8, strength: 140.1, everyday: 20, hot: 75, cold: 0,
    spanMin: 100, spanMax: 500,
    windS: 352, wtMinS: 100, wtMaxS: 500,
    windT: 352, wtMinT: -200, wtMaxT: 600,
    hMin: 12, hMax: 39, hStep: 3,
    cost: 66500, costPct: 1.76, avoidWire: 20000
  };
  var CLAMP = {
    clear: [3, 30], margin: [0, 20],
    weight: [1, 100], area: [20, 2500], modulus: [30, 220], expansion: [5, 30], strength: [5, 1000], everyday: [5, 40], hot: [20, 250], cold: [-60, 15],
    spanMin: [20, 1000], spanMax: [60, 1500],
    windS: [50, 1500], wtMinS: [-1000, 2000], wtMaxS: [0, 3000],
    windT: [50, 1500], wtMinT: [-3000, 2000], wtMaxT: [0, 5000],
    hMin: [5, 80], hMax: [5, 120], hStep: [0.5, 20],
    cost: [0, 1e12], costPct: [0, 20], avoidWire: [0, 1e12]
  };
  var MAX_HEIGHTS = 16;
  // A number from the page, or the default where it is missing; held to its range.
  function options(t) {
    var o = {};
    Object.keys(DEF).forEach(function (k) {
      var v = t && t[k] != null && t[k] !== '' ? +t[k] : NaN, c = CLAMP[k];
      o[k] = isFinite(v) ? Math.max(c[0], Math.min(c[1], v)) : DEF[k];
    });
    if (o.spanMax < o.spanMin) o.spanMax = o.spanMin;
    if (o.hMax < o.hMin) o.hMax = o.hMin;
    if (o.wtMaxS < o.wtMinS) o.wtMaxS = o.wtMinS;
    if (o.wtMaxT < o.wtMinT) o.wtMaxT = o.wtMinT;
    o.need = o.clear + o.margin;
    o.heights = [];
    var step = Math.max(o.hStep, (o.hMax - o.hMin) / (MAX_HEIGHTS - 1));
    for (var h = o.hMin; h <= o.hMax + 1e-9; h += step) o.heights.push(Math.round(h * 100) / 100);
    return o;
  }
  // What a straight tower costs at a lowest conductor height; an angle or tension tower costs
  // `bend` (the page's Cost of an angle point) more.
  function towerCost(o, h) { return Math.max(0, o.cost * (1 + o.costPct / 100 * (h - 24))); }

  /* ── The conductor ─────────────────────────────────────────────────────────
     The horizontal tension at temperature T on a ruling span S, from the everyday tension H0 at
     15 C: H^2 (H - H0 + E A a (T - 15) + w^2 S^2 E A / (24 H0^2)) = w^2 S^2 E A / 24. The left
     side grows with H above the root of the bracket, so there is one positive answer. Newton
     from above it. Returned as H / w, the catenary constant in metres. */
  function tensionAt(o, S, T) {
    var EA = o.modulus * 1e9 * o.area * 1e-6, H0 = o.everyday / 100 * o.strength * 1000, w = o.weight;
    var k = w * w * S * S * EA / 24, c = EA * o.expansion * 1e-6 * (T - EVERY_T) + k / (H0 * H0) - H0;
    var H = Math.max(H0, -c) + Math.cbrt(k);
    for (var i = 0; i < 100; i++) {
      var f = H * H * (H + c) - k, d = H * (3 * H + 2 * c), n = H - f / d;
      if (Math.abs(n - H) < 1e-9 * H) { H = n; break; }
      H = n;
    }
    return H / w;
  }
  function rulingSpan(lengths) {
    var a = 0, b = 0;
    lengths.forEach(function (L) { a += L * L * L; b += L; });
    return b ? Math.sqrt(a / b) : 0;
  }

  /* ── The cheapest straight towers on flat, open ground ─────────────────────
     Equal spans of equal towers for ever: for each height the longest span that clears the
     ground and keeps the wind and weight span limits, and what it costs a metre. This is the
     towers' share of the construction cost a metre; the wires take the rest. */
  function flatTower(o) {
    var top = Math.min(o.spanMax, o.windS, o.wtMaxS), low = Math.max(o.spanMin, o.wtMinS), best = null;
    o.heights.forEach(function (h) {
      var fits = function (L) { return h - L * L / (8 * tensionAt(o, L, o.hot)) >= o.need; };
      if (top < low || !fits(low)) return;
      var a = low, b = top;
      if (fits(top)) a = top;
      else for (var i = 0; i < 40; i++) { var m = (a + b) / 2; if (fits(m)) a = m; else b = m; }
      var c = towerCost(o, h) / a;
      if (!best || c < best.perM - 1e-12) best = { h: h, span: a, perM: c };
    });
    return best || { h: o.heights[o.heights.length - 1], span: low, perM: towerCost(o, o.heights[o.heights.length - 1]) / low, none: true };
  }

  /* ── Stage A: the programme ────────────────────────────────────────────────
     N, the places along the line: { n, x (chainage), z (ground), ok (a tower may stand), fix
     (0 free, 1 angle point, 2 an end of the line, 3 an end of a stretch looked at on its own,
     whose limits are not judged), f (the site's land and slope factor), kh, kc (the conductor's
     constant H/w hot and cold for a span that starts here), only (optional: 1 for each place and
     height worth trying; left out, every one is) }.
     G, the ground: { x, z }, sorted, every GROUND metres.
     o: options(); bend: an angle tower's extra; the line runs straight between two fixed places,
     so a span never passes one.
     start: where a long line's piece carries on from the one before: { h (the height's index), L,
     c, w (the last span and its half of the first tower's weight span, cold and hot) }.
     soft: null, or the price of one broken limit. Without it only a line that keeps every limit
     is returned (or { stuck }, the furthest place any span reached). With it every limit may break
     at that price, so the answer is the line that breaks the fewest.

     A label is one span (i, j) with both heights: labels[pair][hi][hj] holds the cheapest cost of
     everything up to and with tower i. At tower j the labels that end in height hj are taken in
     order of cost, so the first that keeps j's limits with the next span is the best one, and
     the search stops there; that keeps the programme exact and quick. from[] is the way back:
     which label came before, and whether tower i stands as a tension tower (bit 15). */
  function programme(N, G, o, bend, soft, start) {
    var n = N.n, nH = o.heights.length, nn = nH * nH, hs = o.heights;
    var x = N.x, z = N.z, ok = N.ok, fix = N.fix, kh = N.kh, kc = N.kc, only = N.only, eps = 1e-7;
    var need = o.need, lo = soft ? 1 : o.spanMin - 1e-6, hi = o.spanMax + 1e-6;
    // A tower's cost at each height, straight and tension.
    var cS = new Float64Array(n * nH), cT = new Float64Array(n * nH), i, j, k, a, b;
    for (i = 0; i < n; i++) for (a = 0; a < nH; a++) { var c0 = towerCost(o, hs[a]); cS[i * nH + a] = c0 * N.f[i]; cT[i * nH + a] = (c0 + bend) * N.f[i]; }
    // The pairs (i, j): outOf[i]..outOf[i + 1], and for each j the pairs that end there.
    var live = new Uint8Array(n), outOf = new Int32Array(n + 1), to = [], inN = new Int32Array(n + 1);
    for (i = 0; i < n; i++) {
      if (!fix[i] && !ok[i] && !soft) continue;
      for (a = 0; a < nH; a++) if (!only || only[i * nH + a]) { live[i] = 1; break; }
    }
    for (i = 0; i < n; i++) {
      outOf[i] = to.length;
      if (!live[i]) continue;
      for (j = i + 1; j < n; j++) {
        var L = x[j] - x[i];
        if (L > hi) break;
        if (live[j] && L >= lo) { to.push(j); inN[j + 1]++; }
        if (fix[j]) break;
      }
    }
    outOf[n] = to.length;
    var m = to.length, inAt = new Int32Array(n + 1), inP = new Int32Array(m), inI = new Int32Array(m), fill = new Int32Array(n);
    for (j = 0; j < n; j++) inAt[j + 1] = inAt[j] + inN[j + 1];
    for (i = 0; i < n; i++) for (k = outOf[i]; k < outOf[i + 1]; k++) { j = to[k]; var q = inAt[j] + fill[j]++; inP[q] = k; inI[q] = i; }
    var labels = new Float64Array(m * nn).fill(Infinity), from = new Uint16Array(m * nn);
    // The ground point just past each place.
    var gAt = new Int32Array(n);
    for (i = 0, k = 0; i < n; i++) { while (k < G.x.length && G.x[k] <= x[i] + 1e-6) k++; gAt[i] = k; }
    var gx = G.x, gz = G.z, ng = gx.length;
    // The labels at one tower and height that the next span may follow, dearest first (ord), with
    // each one's half of the tower's wind span and weight span, cold and hot.
    var cap = 1; for (j = 0; j < n; j++) cap = Math.max(cap, (inAt[j + 1] - inAt[j]) * nH);
    var tc = new Float64Array(cap), tL = new Float64Array(cap), tC = new Float64Array(cap), tH = new Float64Array(cap), ord = new Int32Array(cap), tN = 0;
    // The next spans' lowest far conductor for each near height: the ground, the sag hot and the
    // clearance, all under the straight line between the two conductor heights.
    var req = new Float32Array(m * nH), minB = new Float64Array(nH);
    for (j = 0; j < n; j++) for (k = outOf[j]; k < outOf[j + 1]; k++) {
      var jj = to[k], x1 = x[j], L2 = x[jj] - x1, sg = 1 / (2 * kh[j]);
      for (a = 0; a < nH; a++) minB[a] = z[jj] + need;
      for (var g = gAt[j]; g < ng && gx[g] < x[jj] - 1e-6; g++) {
        var d = gx[g] - x1, u = d / L2, R = (gz[g] + need + sg * d * (L2 - d)) / u, v = (1 - u) / u;
        for (a = 0; a < nH; a++) { var t = R - (z[j] + hs[a]) * v; if (t > minB[a]) minB[a] = t; }
      }
      for (a = 0; a < nH; a++) req[k * nH + a] = minB[a] - z[jj];
    }
    var jBase = 0, jz = 0, jx = 0, cLo = 0, cHi = 0, wLo = 0, wHi = 0;   // and the reach of those halves
    // The labels of incoming pair q (counted from jBase) that end at height b, into their places.
    function add(q, b) {
      var ii = inI[jBase + q], base = inP[jBase + q] * nn + b, L1 = jx - x[ii];
      for (var ha = 0; ha < nH; ha++) {
        var c = labels[base + ha * nH];
        if (c === Infinity) continue;
        var r = q * nH + ha, dz = jz - (z[ii] + hs[ha]), e = tN++;
        tc[r] = c; tL[r] = L1; tC[r] = L1 / 2 + kc[ii] * dz / L1; tH[r] = L1 / 2 + kh[ii] * dz / L1;
        if (tC[r] < cLo) cLo = tC[r]; if (tC[r] > cHi) cHi = tC[r]; if (tH[r] < wLo) wLo = tH[r]; if (tH[r] > wHi) wHi = tH[r];
        while (e > 0 && tc[ord[e - 1]] < c) { ord[e] = ord[e - 1]; e--; }
        ord[e] = r;
      }
    }
    var wS2 = 2 * o.windS + 1e-6, wT2 = 2 * o.windT + 1e-6, reach = soft ? Infinity : Math.max(wS2, wT2);
    var s0 = o.wtMinS - eps, s1 = o.wtMaxS + eps, t0 = o.wtMinT - eps, t1 = o.wtMaxT + eps, inf = Infinity;
    var over = function (v, l, h) { return v < l ? l - v : v > h ? v - h : 0; };
    // The price of tower j's broken limits as a tension tower (0 where it keeps them).
    function harm(L, wc, wh) {
      var e = 0;
      if (L > wT2) e += soft * (1 + (L - wT2) / 1000);
      var u = Math.max(over(wc, t0, t1), over(wh, t0, t1));
      if (u > 0) e += soft * (1 + u / 1000);
      return e;
    }
    var endBest = Infinity, endRef = -1, endH = 0, got = 0;
    for (j = 0; j < n; j++) {
      if (!live[j]) continue;
      var isStart = j === 0, isEnd = j === n - 1, forced = fix[j] !== 0;
      var stand = soft && !ok[j] && fix[j] < 2 ? soft : 0;
      jBase = inAt[j]; jx = x[j];
      var inc = inAt[j + 1] - jBase;
      var p0 = outOf[j], p1 = outOf[j + 1];
      for (b = 0; b < nH; b++) {
        jz = z[j] + hs[b];
        tN = 0; cLo = wLo = inf; cHi = wHi = -inf;
        var next = inc - 1;               // incoming pairs from the shortest span up
        if (isStart) {
          if (start && start.h !== b) continue;
          tc[0] = 0; ord[0] = 0; tL[0] = start ? start.L : 0; tC[0] = start ? start.c : 0; tH[0] = start ? start.w : 0; tN = 1;
          cLo = cHi = tC[0]; wLo = wHi = tH[0];
        }
        var under = hs[b] < need - eps;
        if ((under && !soft) || (only && !only[j * nH + b])) continue;
        var bad = stand + (under ? soft * (1 + (need - hs[b]) / 50) : 0), cs = cS[j * nH + b] + bad, ct = cT[j * nH + b] + bad;
        var free = fix[j] === 3;
        if (isEnd) {
          // The last tower: one span only.
          while (next >= 0) add(next--, b);
          for (var q0 = tN - 1; q0 >= 0; q0--) {
            var e = ord[q0], hx = 0;
            if (tc[e] + ct >= endBest) break;
            if (free) { endBest = tc[e] + ct; endRef = e; endH = b; break; }
            if (tL[e] > wT2 || tC[e] < t0 || tC[e] > t1 || tH[e] < t0 || tH[e] > t1) { if (!soft) continue; hx = harm(tL[e], tC[e], tH[e]); }
            if (tc[e] + ct + hx < endBest) { endBest = tc[e] + ct + hx; endRef = e; endH = b; }
          }
          continue;
        }
        // The longest next span first: it may follow the fewest labels (the wind span), and every
        // shorter one may follow those and more.
        for (k = p1 - 1; k >= p0; k--) {
          var j2 = to[k], S2 = x[j2] - jx, mid = S2 / 2, rq = req[k * nH + b], short = 0;
          while (next >= 0 && jx - x[inI[jBase + next]] + S2 <= reach) add(next--, b);
          if (!tN) continue;
          if (soft && S2 < o.spanMin - 1e-6) short = soft * (1 + (o.spanMin - S2) / o.spanMin);
          for (a = 0; a < nH; a++) {
            var low = rq - hs[a];
            if ((low > eps && !soft) || (only && !only[j2 * nH + a])) continue;
            var price = short + (low > eps ? soft * (1 + low / 50) : 0);
            var dz2 = jz - (z[j2] + hs[a]), bC = mid + kc[j] * dz2 / S2, bH = mid + kh[j] * dz2 / S2;
            // Whether any label at all could make this a straight tower, or a tension one.
            var level = !forced && cHi + bC >= s0 && cLo + bC <= s1 && wHi + bH >= s0 && wLo + bH <= s1, best = inf, ref = 0, least = level ? cs : ct;
            if (!soft && !free && !level && (cHi + bC < t0 || cLo + bC > t1 || wHi + bH < t0 || wLo + bH > t1)) continue;
            for (var qe = tN - 1; qe >= 0; qe--) {
              e = ord[qe];
              var cc = tc[e];
              if (cc + least >= best) break;
              var LL = tL[e] + S2, wc = tC[e] + bC, wh = tH[e] + bH, cost;
              if (level && wc >= s0 && wc <= s1 && wh >= s0 && wh <= s1 && LL <= wS2) { best = cc + cs; ref = e; break; }
              cost = cc + ct;
              if (cost >= best && !soft) continue;
              if (free) { best = cost; ref = e | 32768; break; }
              if (wc < t0 || wc > t1 || wh < t0 || wh > t1 || LL > wT2) { if (!soft) continue; cost += harm(LL, wc, wh); }
              if (cost < best) { best = cost; ref = e | 32768; }
            }
            if (best < inf) { labels[k * nn + b * nH + a] = best + price; from[k * nn + b * nH + a] = ref; if (j2 > got) got = j2; }
          }
        }
      }
    }
    if (endRef < 0) return { stuck: got };
    // Walk back from the last tower.
    var tw = [{ i: n - 1, h: endH, t: true }], at = n - 1, ch = endH, r = endRef;
    while (at > 0) {
      var li2 = (r / nH) | 0, ha2 = r % nH, pr = inP[inAt[at] + li2], ii2 = inI[inAt[at] + li2], f2 = from[pr * nn + ha2 * nH + ch];
      tw.push({ i: ii2, h: ha2, t: !!(f2 & 32768) || fix[ii2] !== 0 });
      at = ii2; ch = ha2; r = f2 & 32767;
    }
    tw.reverse();
    return { cost: endBest, towers: tw };
  }

  /* ── The land and the ground under the line ────────────────────────────────
     One piece for each grid the router searched: a normal run has one, a long line one for each
     section. A piece keeps two bytes a cell: the land type, and flags.
       IN     inside the corridor
       AVOID  avoided land, outside the approach zones
       STEEP  ground over the slope limit, outside the approach zones
       SOLID  water, a river, a road, a railway or a building stands here: no tower ever does
       bits 4 and 5 hold the terrain class (its factor in mult)
       SHEER  ground over the slope limit, in an approach zone or out of it
     With the slope on, a third byte keeps the slope itself, in percent. */
  var IN = 1, AVOID = 2, STEEP = 4, SOLID = 8, SHEER = 64;
  var CROSSED = { water: 1, river: 1, minorroad: 1, majorroad: 1, railway: 1 };   // the wires pass over these at open land's factor
  // r: the router's own result (TLR.route: g, cst); feats: the land use it read.
  function piece(r, feats) {
    var g = r.g, cst = r.cst, N = g.N, flag = new Uint8Array(N), table = cst.table, i;
    // An existing line is drawn over the road or the river under it, so what no tower may stand
    // on is painted again without the lines.
    var hard = TLR.rasterise(g, { f: (feats.f || []).filter(function (f) { return CROSSED[f[0]]; }), b: feats.b || [] }, {});
    var solid = table.map(function (t) { return CROSSED[t.key] ? 1 : 0; }), water = TLR.BY_KEY.water.id;
    var pct = cst.slope ? new Uint8Array(N) : null;
    var mult = [1]; (cst.classes || []).forEach(function (c) { mult.push(c.factor); });
    for (i = 0; i < N; i++) {
      if (cst.cost[i] === Infinity) continue;
      var v = IN | (cst.pen[i] === 1 ? AVOID : cst.pen[i] === 2 ? STEEP : 0), k = 0;
      if (solid[cst.type[i]] || hard.line[i] !== 255 || hard.area[i] === water || hard.bld[i]) v |= SOLID;
      if (cst.slope && !NO_SLOPE[table[cst.type[i]].key]) { for (var q = 0; q < cst.classes.length; q++) if (cst.slope[i] >= cst.classes[q].from) k = q + 1; pct[i] = Math.min(255, Math.round(cst.slope[i] * 100)); }
      flag[i] = v | k << 4 | (cst.steep && cst.steep[i] ? SHEER : 0);
    }
    return { P: g.cor.P, x0: g.x0, y0: g.y0, cell: g.cell, W: g.W, H: g.H, type: cst.type, flag: flag, mult: mult, pct: pct };
  }
  var NO_SLOPE = { water: 1, river: 1 };

  /* Everything a placement needs, once a run: the options, the costs and the way to read the land
     and the ground at a point.
       p       the run's settings (p.towers the page's tower inputs, p.buildCost a metre)
       table   the land table (TLR.landTable)
       pieces  piece() for each grid
       z       function (lat, lon): the ground's height, NaN where it is unknown */
  function context(p, table, pieces, z) {
    var o = options(p.towers), flat = flatTower(o), P = pieces.length === 1 ? pieces[0].P : null;
    var ctx = { o: o, flat: flat, bend: Math.max(0, +p.bendCost || 0), buildCost: p.buildCost, table: table, pieces: pieces, z: z, over: 0,
                wire: Math.max(0, p.buildCost - flat.perM), type: 0, flag: 0, mult: 1, pct: 0, at: 0 };
    ctx.breakPrice = 1e6 * Math.max(1, o.cost, ctx.bend);
    ctx.wireF = table.map(function (t) { return CROSSED[t.key] ? 1 : t.factor; });
    // The land at a point, from the last piece that held one: type, flag and mult on ctx.
    ctx.look = function (lat, lon) {
      for (var k = 0; k < pieces.length; k++) {
        var i = (ctx.at + k) % pieces.length, q = pieces[i], xy = q.P.fwd(lat, lon);
        var c = Math.floor((xy[0] - q.x0) / q.cell), r = Math.floor((xy[1] - q.y0) / q.cell);
        if (c < 0 || r < 0 || c >= q.W || r >= q.H) continue;
        var v = q.flag[r * q.W + c];
        if (!(v & IN)) continue;
        ctx.type = q.type[r * q.W + c]; ctx.flag = v; ctx.mult = q.mult[v >> 4 & 3]; ctx.pct = q.pct ? q.pct[r * q.W + c] : 0; ctx.at = i;
        return true;
      }
      ctx.type = 0; ctx.flag = 0; ctx.mult = 1; ctx.pct = 0;
      return false;
    };
    ctx.dist = P ? function (a, b) { var u = P.fwd(a[0], a[1]), v = P.fwd(b[0], b[1]); return Math.hypot(v[0] - u[0], v[1] - u[1]); } : TLR.haversine;
    ctx.cell = pieces.reduce(function (m, q) { return Math.min(m, q.cell); }, Infinity);
    return ctx;
  }
  function mayStand(flag) { return (flag & IN) && !(flag & (AVOID | STEEP | SOLID)) ? 1 : 0; }

  // The wires and the easement along a straight stretch, and the metres over avoided land and
  // outside the corridor: sampled every quarter of a cell, as the router measures its line. Ground
  // too steep closes a place to a tower, never to the wires over it.
  // by (optional): the parts to add to (result, below).
  function stretch(ctx, a, b, by) {
    var L = ctx.dist(a, b), n = Math.max(1, Math.ceil(L / (ctx.cell / 4))), dl = L / n, wires = 0, land = 0, avoid = 0, out = 0, sf = 0, sn = 0;
    for (var s = 0; s < n; s++) {
      var f = (s + 0.5) / n;
      if (!ctx.look(a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]))) { out += dl; continue; }
      var t = ctx.type, w = ctx.wire * ctx.wireF[t] * dl, e = ctx.table[t].land * dl;
      wires += w * ctx.mult; land += e;
      if (ctx.flag & AVOID) avoid += dl;
      if (mayStand(ctx.flag)) { sf += ctx.table[t].factor * ctx.mult; sn++; }
      if (by) by.add(t, dl, w, w * (ctx.mult - 1), e, s / n, (s + 1) / n);
    }
    // near: about what its towers cost, on the mean factor of the ground they may stand on.
    return { L: L, wires: wires, land: land, avoid: avoid, out: out, cost: wires + land + ctx.over * avoid, near: ctx.flat.perM * L * (sn ? sf / sn : 1) };
  }

  /* The places along a line V ([lat, lon] of its ends and angle points): one every STEP metres on
     each straight stretch, and the ground every GROUND metres. null where the ground's height is
     unknown. */
  function places(ctx, V, step, fine) {
    var x = [], lat = [], lon = [], z = [], ok = [], fix = [], f = [], seg = [], gx = [], gz = [], at = 0;
    step = step || STEP; fine = fine || GROUND;
    function put(d, la, lo, kind, s) {
      ctx.look(la, lo);
      x.push(d); lat.push(la); lon.push(lo); z.push(ctx.z(la, lo)); ok.push(mayStand(ctx.flag)); fix.push(kind); f.push(ctx.table[ctx.type].factor * ctx.mult); seg.push(s);
    }
    for (var s = 0; s + 1 < V.length; s++) {
      var a = V[s], b = V[s + 1], L = ctx.dist(a, b), ds = [], d;
      if (!s) put(0, a[0], a[1], 2, 0);
      for (d = step; d < L - 5; d += step) ds.push(d);
      if (ctx.sites) {
        var kx = Math.cos(a[0] * Math.PI / 180), ey = b[0] - a[0], ex = (b[1] - a[1]) * kx, e2 = ex * ex + ey * ey, own = [];
        ctx.sites.forEach(function (q) {
          var py = q[0] - a[0], px = (q[1] - a[1]) * kx, t = (px * ex + py * ey) / e2;
          if (t * L > 5 && t * L < L - 5 && Math.abs(px * ey - py * ex) / Math.sqrt(e2) < 1e-5) own.push(t * L);
        });
        if (own.length) { ds = ds.concat(own).sort(function (p, q) { return p - q; }); ds = ds.filter(function (e, i) { return !i || e - ds[i - 1] > 0.5; }); }
      }
      ds.forEach(function (e) { put(at + e, a[0] + e / L * (b[0] - a[0]), a[1] + e / L * (b[1] - a[1]), 0, s); });
      for (d = 0; d < L - 0.01; d += fine) { gx.push(at + d); gz.push(ctx.z(a[0] + d / L * (b[0] - a[0]), a[1] + d / L * (b[1] - a[1]))); }
      at += L;
      put(at, b[0], b[1], s + 2 === V.length ? 2 : 1, s);
    }
    gx.push(at); gz.push(z[z.length - 1]);
    for (var i = 0; i < gz.length; i++) if (gz[i] !== gz[i]) return null;
    var F = Float64Array;
    return { n: x.length, x: F.from(x), lat: lat, lon: lon, z: F.from(z), ok: Uint8Array.from(ok), fix: Uint8Array.from(fix), f: F.from(f), seg: seg, S: new F(x.length), kh: new F(x.length), kc: new F(x.length),
             G: { x: F.from(gx), z: F.from(gz) } };
  }
  function setTension(ctx, N, i, S) {
    if (N.S[i] === S) return;
    var k = Math.round(S * 1000), m = ctx.tension || (ctx.tension = {}), v = m[k];
    if (!v) v = m[k] = [tensionAt(ctx.o, S, ctx.o.hot), tensionAt(ctx.o, S, ctx.o.cold)];
    N.S[i] = S; N.kh[i] = v[0]; N.kc[i] = v[1];
  }

  /* The programme on a whole line: one piece where it fits (MAX_LABELS), or several, each ending
     at an angle point and carrying on from the last one's end. Where nothing keeps every limit, the
     stretch around the place is solved with its limits priced, unless strict (then null). */
  var MAX_LABELS = 8e6;
  function solveLine(ctx, N, strict) {
    var o = ctx.o, nn = o.heights.length * o.heights.length, per = nn * (Math.ceil((o.spanMax - o.spanMin) / STEP) + 2);
    var most = Math.max(50, Math.floor(MAX_LABELS / per)), all = [], from = 0, start = null, soft = false, last = N.n - 1;
    function run(a, b, price) {
      var sub = { n: b - a + 1 };
      ['x', 'z', 'ok', 'fix', 'f', 'kh', 'kc'].forEach(function (k) { sub[k] = N[k].subarray(a, b + 1); });
      if (N.only) sub.only = N.only.subarray(a * o.heights.length, (b + 1) * o.heights.length);
      return programme(sub, N.G, o, ctx.bend, price, start);
    }
    // Keep a piece's towers, and what its last span leaves the next piece's first tower.
    function keep(r, a, b) {
      r.towers.forEach(function (t, k) { if (all.length && !k) return; all.push({ i: t.i + a, h: t.h, t: t.t }); });
      if (b === last) return;
      var A = all[all.length - 2], B = all[all.length - 1], L = N.x[B.i] - N.x[A.i], dz = N.z[B.i] + o.heights[B.h] - N.z[A.i] - o.heights[A.h];
      start = { h: B.h, L: L, c: L / 2 + N.kc[A.i] * dz / L, w: L / 2 + N.kh[A.i] * dz / L };
    }
    // The k-th fixed place before (k < 0) or after a place, held to the piece.
    function fixed(i, k, a, b) { var d = k < 0 ? -1 : 1; for (; k && i > a && i < b || (k && (d > 0 ? i < b : i > a)); ) { i += d; if (N.fix[i]) k -= d; } return Math.max(a, Math.min(b, i)); }
    while (from < last) {
      var end = last, i, r;
      if (end - from > most) {
        var best = -1;
        for (i = from + 1; i < N.n; i++) { if (N.fix[i]) { if (i - from <= most || best < 0) best = i; else break; } }
        end = best;
      }
      r = run(from, end, null);
      if (r.towers) { keep(r, from, end); from = end; continue; }
      if (strict) return null;
      // No way through: the towers up to two angle points before the place it got stuck, then the
      // stretch around it with its limits priced, and on from there.
      soft = true;
      var stuck = from + r.stuck, a = fixed(stuck, -2, from, end), b = fixed(stuck, 2, from, end);
      if (a > from) { r = run(from, a, null); if (r.towers) { keep(r, from, a); from = a; } }
      r = run(from, b, ctx.breakPrice);
      if (!r.towers) return null;
      keep(r, from, b); from = b;
    }
    return { towers: all, soft: soft };
  }

  /* A placement, worked out from the towers alone: each section's own ruling span and tensions,
     every span's clearance, every tower's spans, its cost, and every limit that is broken. */
  function assess(ctx, N, tw) {
    var o = ctx.o, G = N.G, T = [], spans = [], sections = [], breaks = [], cost = 0, i, k;
    for (i = 0; i < tw.length; i++) {
      var q = tw[i], h = o.heights[q.h], c = (towerCost(o, h) + (q.t ? ctx.bend : 0)) * N.f[q.i];
      T.push({ i: q.i, h: h, tension: q.t, end: N.fix[q.i] >= 2, angle: N.fix[q.i] === 1, x: N.x[q.i], z: N.z[q.i], lat: N.lat[q.i], lon: N.lon[q.i], cost: c, f: N.f[q.i], wind: 0, cold: 0, hot: 0, breaks: [] });
      cost += c;
    }
    for (i = 0; i + 1 < T.length;) {
      var j = i + 1; while (!T[j].tension) j++;
      var Ls = []; for (k = i; k < j; k++) Ls.push(T[k + 1].x - T[k].x);
      var S = rulingSpan(Ls), kh = tensionAt(o, S, o.hot), kc = tensionAt(o, S, o.cold);
      sections.push({ from: i, to: j, S: S, kh: kh, kc: kc });
      for (k = i; k < j; k++) {
        var A = T[k], B = T[k + 1], L = B.x - A.x, za = A.z + A.h, zb = B.z + B.h, low = Infinity, lowAt = A.x;
        var lo = 0, hi = G.x.length; while (lo < hi) { var md = (lo + hi) >> 1; if (G.x[md] < A.x - 1e-6) lo = md + 1; else hi = md; }
        for (var g = lo; g < G.x.length && G.x[g] <= B.x + 1e-6; g++) {
          var d = G.x[g] - A.x, y = za + (zb - za) * d / L - d * (L - d) / (2 * kh) - G.z[g];
          if (y < low) { low = y; lowAt = G.x[g]; }
        }
        low = Math.min(low, A.h, B.h);
        spans.push({ L: L, clear: low, at: lowAt, kh: kh, kc: kc, S: S });
        A.wind += L / 2; B.wind += L / 2;
        A.cold += L / 2 + kc * (za - zb) / L; A.hot += L / 2 + kh * (za - zb) / L;
        B.cold += L / 2 + kc * (zb - za) / L; B.hot += L / 2 + kh * (zb - za) / L;
        if (low < o.need - 1e-3) breaks.push({ kind: 'clearance', span: k, by: o.need - low });
        if (L < o.spanMin - 1e-3) breaks.push({ kind: 'short', span: k, by: o.spanMin - L });
        if (L > o.spanMax + 1e-3) breaks.push({ kind: 'long', span: k, by: L - o.spanMax });
      }
      i = j;
    }
    T.forEach(function (t, k) {
      if (N.fix[t.i] === 3) return;
      var W = t.tension ? o.windT : o.windS, a = t.tension ? o.wtMinT : o.wtMinS, b = t.tension ? o.wtMaxT : o.wtMaxS, lo = Math.min(t.cold, t.hot), hi = Math.max(t.cold, t.hot);
      if (t.wind > W + 1e-3) breaks.push({ kind: 'wind', tower: k, by: t.wind - W });
      if (lo < a - 1e-3) breaks.push({ kind: 'uplift', tower: k, by: a - lo });
      if (hi > b + 1e-3) breaks.push({ kind: 'heavy', tower: k, by: hi - b });
      if (!t.end && !N.ok[t.i]) breaks.push({ kind: 'site', tower: k, by: 1 });
    });
    return { N: N, towers: T, spans: spans, sections: sections, breaks: breaks, towerCost: cost, pick: tw };
  }

  /* Stage A on a line: the programme, with each section's tension on its own ruling span. The
     programme needs the tension before it has the sections, so it starts from a guess and runs
     again until no section's ruling span moves by 5% and every limit holds on the ruling spans
     found. A shorter ruling span sags more hot and pulls more cold, so where two placements
     would chase each other the shorter span is kept: that settles, and errs on the safe side. */
  function place(ctx, V, opt) {
    opt = opt || {};
    var N = places(ctx, V, opt.step, opt.step && opt.step / 2);
    if (!N) return null;
    var n = N.n, i, k, best = null, tries = opt.tries || 10;
    if (opt.part) N.fix[0] = N.fix[n - 1] = 3;
    // near: a rough placement of the same line; only places and heights close to its towers are tried.
    if (opt.near) {
      var nH = ctx.o.heights.length; N.only = new Uint8Array(n * nH);
      opt.near.pick.forEach(function (t, q) {
        var x0 = opt.near.towers[q].x;
        for (var e = 0; e < n; e++) if (Math.abs(N.x[e] - x0) < 2.5 * STEP) for (var a = Math.max(0, t.h - 2); a <= Math.min(nH - 1, t.h + 2); a++) N.only[e * nH + a] = 1;
      });
    }
    for (i = 0; i < n;) {
      var j = i + 1; while (j < n && !N.fix[j]) j++;
      if (j >= n) break;
      var L = N.x[j] - N.x[i], S = L / Math.max(1, Math.ceil(L / ctx.flat.span - 0.05));
      for (k = i; k < j; k++) setTension(ctx, N, k, S);
      i = j;
    }
    setTension(ctx, N, n - 1, N.S[Math.max(0, n - 2)]);
    if (opt.near) opt.near.sections.forEach(function (q) { var x0 = opt.near.towers[q.from].x, x1 = opt.near.towers[q.to].x; for (k = 0; k < n; k++) if (N.x[k] >= x0 - 1 && N.x[k] < x1 - 1) setTension(ctx, N, k, q.S); });
    for (var it = 0; it < tries; it++) {
      var sol = solveLine(ctx, N, opt.strict);
      if (!sol) return best;
      var d = assess(ctx, N, sol.towers), moved = 0;
      d.soft = sol.soft; d.rounds = it + 1;
      d.cost = d.towerCost + d.breaks.reduce(function (s, b) { return s + ctx.breakPrice * (1 + b.by / 1000); }, 0);
      if (!best || d.cost < best.cost) best = d;
      d.sections.forEach(function (s) {
        for (var q = d.towers[s.from].i; q < d.towers[s.to].i; q++) moved = Math.max(moved, Math.abs(s.S / N.S[q] - 1));
      });
      // A line with a limit broken for good gains nothing from more rounds.
      if (moved < 1e-6 || (moved < 0.05 && !d.breaks.length) || (sol.soft && it >= 2)) break;
      d.sections.forEach(function (s) {
        for (var q = d.towers[s.from].i; q < d.towers[s.to].i; q++) setTension(ctx, N, q, it < (opt.part ? 1 : 3) ? s.S : Math.min(N.S[q], s.S));
      });
    }
    return best;
  }

  /* ── Stage B: the angle points ─────────────────────────────────────────────
     The router placed the angle points by the cost a metre. With towers standing, a point is
     dropped, merged with the next, or moved (eight ways, by 160 m down to 20 m) wherever the
     stretch between its neighbours gets cheaper with its towers on it. A change is judged three
     times, each dearer to work out than the last: by the cost a metre, by the programme on places
     40 m apart, and by the programme on every place near that answer's towers. No change may take
     the line over more avoided land or out of the corridor. V: the line's points, design: its
     towers (place). Returns the new points; the two ends never move. */
  var MOVES = [160, 80, 40, 20], WAYS = 8, TRY = 4, NEAR = 1000;
  function reshape(ctx, V, design, hooks) {
    var M = 111194.93, tol = 0.01 * Math.max(1, ctx.o.cost), memo = new Map(), full = new Map(), coarse = new Map(), changed = 0;
    V = V.map(function (q) { return [q[0], q[1]]; });
    function key(q) { return q[0].toFixed(6) + ',' + q[1].toFixed(6); }
    function span(a, b) { var k = key(a) + ';' + key(b), v = memo.get(k); if (!v) { v = stretch(ctx, a, b); memo.set(k, v); } return v; }
    function sum(pts) {
      var r = { cost: 0, near: ctx.bend * (pts.length - 2), avoid: 0, out: 0, short: false };
      for (var i = 0; i + 1 < pts.length; i++) { var q = span(pts[i], pts[i + 1]); r.cost += q.cost; r.near += q.cost + q.near; r.avoid += q.avoid; r.out += q.out; if (q.L < ctx.o.spanMin) r.short = true; }
      return r;
    }
    // The stretch's cost with its towers, both of its ends standing as they are; Infinity where
    // no placement keeps every limit.
    function rough(pts) { var k = pts.map(key).join(';'), v = coarse.get(k); if (v === undefined) { v = place(ctx, pts, { step: 2 * STEP, tries: 1, part: true, strict: true }); coarse.set(k, v); } return v; }
    function price(pts, quick) {
      var k = quick + ':' + pts.map(key).join(';'), v = full.get(k);
      if (v == null) {
        var r = rough(pts), d = quick ? r : (r && place(ctx, pts, { near: r, tries: 4, part: true, strict: true })) || place(ctx, pts, { tries: 4, part: true, strict: true });
        v = d ? d.cost + sum(pts).cost : Infinity; full.set(k, v);
      }
      return v;
    }
    function stands(q) { return ctx.look(q[0], q[1]) && mayStand(ctx.flag); }
    // What lies past the stretch's ends still bears on their towers: up to NEAR metres of the next
    // straight on each side, cut at one of its places.
    function toward(a, b) {
      var L = ctx.dist(a, b); if (L <= NEAR + STEP) return a;
      var f = Math.floor((L - NEAR) / STEP) * STEP / L;
      return [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])];
    }
    function beyond(b, a) {
      var L = ctx.dist(b, a); if (L <= NEAR + STEP) return a;
      return [b[0] + NEAR / L * (a[0] - b[0]), b[1] + NEAR / L * (a[1] - b[1])];
    }
    function tryAll(from, to, cands, most) {
      var old = V.slice(from, to + 1), s0 = sum(old), slack = 0.6 * ctx.o.cost;
      var pre = from ? [toward(V[from - 1], V[from])] : [], post = to + 1 < V.length ? [beyond(V[to], V[to + 1])] : [];
      var whole = function (pts) { return pre.concat(pts, post); };
      var list = cands.map(function (mid) { var pts = [old[0]].concat(mid, [old[old.length - 1]]); return { pts: pts, s: sum(pts) }; })
        .filter(function (c) { return !(c.s.out > s0.out + 0.5) && (ctx.over || !(c.s.avoid > s0.avoid + 0.5)) && !c.s.short && c.pts.every(function (q, i) { return !i || i === c.pts.length - 1 || stands(q); }); });
      list.sort(function (a, b) { return a.s.near - b.s.near; });
      var was = whole(old), broken = !!most, quick = !broken;
      list = list.slice(0, most || TRY).filter(function (c) { return broken || c.s.near < s0.near + slack; });
      if (!list.length) return false;
      var q0 = price(was, quick), best = null, sound = 0;
      list.forEach(function (c) {
        if (sound >= TRY) return;       // the list runs from the cheapest a metre: a few that keep the limits are enough
        c.q = price(whole(c.pts), quick);
        if (broken && c.q < ctx.breakPrice) sound++;
        if (c.q < q0 - tol && (!best || c.q < best.q)) best = c;
      });
      if (!best || !(price(whole(best.pts), false) < price(was, false) - tol)) return false;
      Array.prototype.splice.apply(V, [from, to - from + 1].concat(best.pts));
      changed++;
      return true;
    }
    // The two points k and k + 1 as one: where their outer stretches would meet, half way, or either.
    function merged(k) {
      var a = V[k - 1], b = V[k], c = V[k + 1], d = V[k + 2], c1 = Math.cos(b[0] * Math.PI / 180), out = [[[(b[0] + c[0]) / 2, (b[1] + c[1]) / 2]], [b], [c]];
      var ux = (b[1] - a[1]) * c1, uy = b[0] - a[0], vx = (c[1] - d[1]) * c1, vy = c[0] - d[0], w = ux * vy - uy * vx;
      if (Math.abs(w) > 1e-14) { var t = (((d[1] - a[1]) * c1) * vy - (d[0] - a[0]) * vx) / w; if (t > 0 && t < 3) out.push([[a[0] + t * uy, a[1] + t * ux / c1]]); }
      return out;
    }
    function around(q, r) {
      var kx = M * Math.cos(q[0] * Math.PI / 180), out = [];
      for (var i = 0; i < WAYS; i++) { var an = 2 * Math.PI * i / WAYS; out.push([q[0] + r * Math.sin(an) / M, q[1] + r * Math.cos(an) / kx]); }
      return out;
    }
    var k, back = function () { k = Math.max(0, k - 2); };
    // First the angle points beside a broken limit: every way out at once, so the cheapest is
    // taken and not the first.
    var near = {}, some = design.breaks.length > 0, at = design.N.seg;
    design.breaks.forEach(function (b) { var i = design.towers[b.span != null ? b.span : b.tower].i; near[at[i]] = near[at[i] + 1] = 1; if (b.span == null && design.N.fix[i]) near[at[i] + 2] = 1; });
    for (var round = 0; round < 2 && some; round++) {
      some = false;
      for (k = V.length - 2; k > 0; k--) {
        if (!near[k]) continue;
        if (hooks && hooks.step) hooks.step(0.2 * (round + 1 - k / V.length) / 2);
        var pair = k + 2 < V.length, tail = pair ? [V[k + 1]] : [], ways = [tail].concat(pair ? merged(k) : []), n0 = V.length;
        MOVES.forEach(function (r) { around(V[k], r).forEach(function (q) { ways.push([q].concat(tail)); }); if (pair) around(V[k + 1], r).forEach(function (q) { ways.push([V[k], q]); }); });
        if (!tryAll(k - 1, pair ? k + 2 : k + 1, ways, 6 * TRY)) continue;
        some = true;
        // The points after this one are numbered anew.
        if (V.length < n0) { var moved = {}; Object.keys(near).forEach(function (q) { moved[+q > k ? q - 1 : q] = 1; }); near = moved; }
      }
    }
    for (var m = 0; m < MOVES.length; m++) {
      for (var pass = 0; pass < 3; pass++) {
        var any = false;
        for (k = 1; k + 1 < V.length; k++) {
          if (hooks && hooks.step) hooks.step(0.2 + 0.8 * (m + (pass + k / V.length) / 3) / MOVES.length);
          if (tryAll(k - 1, k + 1, [[]]) || (k + 2 < V.length && tryAll(k - 1, k + 2, merged(k)))) { any = true; back(); continue; }
          if (tryAll(k - 1, k + 1, around(V[k], MOVES[m]).map(function (q) { return [q]; }))) any = true;
        }
        if (!any) break;
      }
    }
    return { line: V, changed: changed };
  }

  /* ── Stage C: the route and the towers together ────────────────────────────
     Where a limit is still broken the line itself is wrong for towers: two bends closer than a
     span, or nowhere to stand between the houses. Between two good points of the line the way is
     then searched again, tower by tower, on a lattice of places PITCH metres apart. A step of the
     search is a whole span to the next tower: along one of the lattice's directions, as long as
     the spans allowed, with both ends standing on ground that may carry a tower, the wires clear
     of the ground at a height the towers have, and the tower between two spans within its limits
     (with SLACK, which the heights still have to give). It costs its wires and easement, its
     tower, an angle tower's extra where the direction changes, and the price of every metre of
     wire over avoided land. The state is a tower and the direction it was reached in, so a line
     that runs on straight pays no angle. The programme then places the towers for good. */
  var PITCH = 30, FINE = 3, RING = 5, SLACK = 75, OUT = 9, MAX_STATES = 8e6, AHEAD = 1.3, BAND = 6000;
  function lattice(ctx, V, from, to, hooks) {
    var o = ctx.o, A = V[from], B = V[to], P = TLR.makeProj((A[0] + B[0]) / 2, (A[1] + B[1]) / 2), pa = P.fwd(A[0], A[1]), pb = P.fwd(B[0], B[1]);
    var dirs = [], i, j, k, m, cc0, rr0;
    for (i = -RING; i <= RING; i++) for (j = -RING; j <= RING; j++) { if ((i || j) && gcd(i, j) === 1) dirs.push([i, j, Math.hypot(i, j) * PITCH]); }
    var ND = dirs.length, most = Math.floor(MAX_STATES / ND);
    var pts = V.slice(from, to + 1).map(function (q) { return P.fwd(q[0], q[1]); }), wide = BAND;
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
    // The start is a point of the lattice.
    var c0 = Math.ceil((pa[0] - x0 + wide) / PITCH), r0 = Math.ceil((pa[1] - y0 + wide) / PITCH), W = c0 + Math.ceil((x1 + wide - pa[0]) / PITCH) + 1, H = r0 + Math.ceil((y1 + wide - pa[1]) / PITCH) + 1;
    var ox = pa[0] - c0 * PITCH, oy = pa[1] - r0 * PITCH, fs = PITCH / FINE, FW = W * FINE, FH = H * FINE;
    var rate = new Float32Array(FW * FH), over = new Uint8Array(FW * FH), gz = new Float32Array(FW * FH), id = new Int32Array(W * H).fill(-1);
    var off = function (x, y) {
      var best = Infinity;
      for (var q = 1; q < pts.length; q++) {
        var ax = pts[q - 1][0], ay = pts[q - 1][1], dx = pts[q][0] - ax, dy = pts[q][1] - ay, L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)) : 0;
        best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
      }
      return best;
    };
    // The band searched: the whole corridor (BAND at most), or as far each side of the line as the
    // states allow, counting the places a tower may stand.
    var far = new Float32Array(W * H), count = new Int32Array(Math.ceil(BAND / 100) + 1), sum0 = 0;
    for (i = 0; i < W * H; i++) {
      cc0 = i % W; far[i] = off(ox + cc0 * PITCH, oy + (i - cc0) / W * PITCH);
      if (far[i] > BAND) continue;
      var q0 = P.inv(ox + cc0 * PITCH, oy + (i - cc0) / W * PITCH);
      if (ctx.look(q0[0], q0[1]) && mayStand(ctx.flag)) count[Math.ceil(far[i] / 100)]++;
    }
    for (i = 0; i < count.length; i++) { sum0 += count[i]; if (sum0 > most) { wide = Math.max(1, i - 1) * 100; break; } }
    var nodes = [], nf = [], low = Infinity, fMin = Infinity;
    // The fine grid under the lattice: what a metre of wire costs, how much of the land is
    // avoided (OUT where none may be crossed), and the ground. A lattice point is the fine cell FINE apart each way.
    for (var r = 0; r < H; r++) for (var c = 0; c < W; c++) {
      var inBand = far[r * W + c] <= wide;
      for (var fr = 0; fr < FINE; fr++) for (var fc = 0; fc < FINE; fc++) {
        var fi = (r * FINE + fr) * FW + c * FINE + fc;
        over[fi] = OUT;
        if (!inBand) continue;
        var ll = P.inv(ox + (c * FINE + fc) * fs, oy + (r * FINE + fr) * fs);
        if (!ctx.look(ll[0], ll[1])) continue;
        var e = ctx.wire * ctx.wireF[ctx.type] * ctx.mult + ctx.table[ctx.type].land, z = ctx.z(ll[0], ll[1]);
        if (z !== z) continue;
        rate[fi] = e; gz[fi] = z;
        if (e < low) low = e;
        var stands = mayStand(ctx.flag), typ = ctx.type, mul = ctx.mult;
        // How much of the fine cell is avoided, in quarters: a wire along a house's edge is priced.
        for (j = 0, k = 0; j < 4; j++) { var l2 = P.inv(ox + (c * FINE + fc + (j & 1 ? 0.25 : -0.25)) * fs, oy + (r * FINE + fr + (j & 2 ? 0.25 : -0.25)) * fs); if (ctx.look(l2[0], l2[1]) && ctx.flag & AVOID) k++; }
        over[fi] = k;
        if (!fr && !fc && (stands || (c === c0 && r === r0))) { var f = ctx.table[typ].factor * mul; id[r * W + c] = nodes.length; nodes.push(r * W + c); nf.push(f); if (f < fMin) fMin = f; }
      }
    }
    var n = nodes.length;
    if (!n) return null;
    // Towers: the lowest that keeps the clearance at its own foot, and what each metre of wire
    // height more costs (a span's need is shared by its two towers).
    var hs = o.heights.filter(function (h) { return h >= o.need - 1e-7; });
    if (!hs.length) return null;
    var base = towerCost(o, hs[0]), bend = ctx.bend, top = hs[hs.length - 1];
    var lift = function (h) { for (var q = 0; q < hs.length; q++) if (hs[q] >= h - 1e-6) return towerCost(o, hs[q]) - base; return Infinity; };
    // Every span of the lattice: its direction, how many steps, its length, the fine cells under
    // it and the sag at each.
    var KC = tensionAt(o, ctx.flat.span, o.cold), spans = dirs.map(function (d) {
      var out = [];
      for (var q = 1; q * d[2] <= o.spanMax + 1e-6; q++) {
        if (q * d[2] < o.spanMin - 1e-6) continue;
        var L = q * d[2], ns = Math.max(2, Math.round(L / fs)), at = new Int32Array(ns - 1), t = new Float64Array(ns - 1), sag = new Float64Array(ns - 1), kh = tensionAt(o, Math.min(L, ctx.flat.span), o.hot);
        for (var s = 1; s < ns; s++) { t[s - 1] = s / ns; at[s - 1] = Math.round(d[1] * q * FINE * s / ns) * FW + Math.round(d[0] * q * FINE * s / ns); sag[s - 1] = L * L * (s / ns) * (1 - s / ns) / (2 * kh); }
        out.push({ m: q, L: L, dl: L / ns, at: at, t: t, sag: sag });
      }
      return out;
    });
    var nSpan = 0; spans.forEach(function (l) { l.forEach(function (q) { q.id = nSpan++; }); });
    // What a span from each place costs, worked out once (NaN until then, Infinity where it cannot stand).
    var paid = new Array(n);
    function spanPrice(v, w, fi, fj, s) {
      var at = s.at, t = s.t, sag = s.sag, sum = (rate[fi] + rate[fj]) / 2, av = 0, need = 0, zv = gz[fi], dz = gz[fj] - zv;
      for (var y = 0; y < at.length; y++) {
        var x = fi + at[y], ov = over[x];
        if (ov) { if (ov === OUT) return Infinity; av += ov; }
        sum += rate[x];
        var hh = gz[x] + sag[y] - zv - dz * t[y];
        if (hh > need) need = hh;
      }
      need += o.need;
      return need > top + 1e-6 ? Infinity : sum * s.dl + av / 4 * s.dl * o.avoidWire + 0.5 * lift(need) * (nf[v] + nf[w]);
    }
    var g = new Float32Array(n * ND).fill(Infinity), prev = new Int32Array(n * ND).fill(-1), step = new Uint8Array(n * ND), turned = new Uint8Array(n), shut = new Uint8Array(n * ND);
    var lb = low + ctx.flat.perM * Math.min(1, fMin), endG = Infinity, endPrev = -1;
    // What is left to pay from each place, about: the cheapest path to the finish on the lattice's
    // own cells, wires, easement and towers a metre, angles left out. It steers the search.
    var coarse = new Float32Array(W * H), gB = { W: W, H: H, N: W * H, cell: PITCH }, at0 = function (q) { return Math.max(0, Math.min(W - 1, Math.round((q[0] - ox) / PITCH))) + W * Math.max(0, Math.min(H - 1, Math.round((q[1] - oy) / PITCH))); };
    for (i = 0; i < W * H; i++) {
      cc0 = i % W; rr0 = (i - cc0) / W; m = Infinity;
      for (j = 0; j < FINE * FINE; j++) { k = (rr0 * FINE + (j / FINE | 0)) * FW + cc0 * FINE + j % FINE; if (over[k] < OUT) m = Math.min(m, rate[k] + over[k] / 4 * o.avoidWire); }
      coarse[i] = m === Infinity ? m : m + ctx.flat.perM * (id[i] >= 0 ? nf[id[i]] : 1);
    }
    coarse[at0(pb)] = coarse[at0(pa)] = lb;
    var ahead = TLR.search(gB, coarse, 0, at0(pb), at0(pa), 2);
    if (!ahead.done) return null;
    var left = ahead.dist, hx = function (v) { var q = nodes[v]; return ahead.done[q] ? AHEAD * left[q] : Infinity; };
    var cap = 1 << 16, hf = new Float64Array(cap), hi = new Int32Array(cap), hn = 0;
    function push(f, v) {
      if (hn === cap) { cap *= 2; var a = new Float64Array(cap); a.set(hf); hf = a; var b = new Int32Array(cap); b.set(hi); hi = b; }
      var q = hn++;
      while (q > 0) { var p = (q - 1) >> 1; if (hf[p] <= f) break; hf[q] = hf[p]; hi[q] = hi[p]; q = p; }
      hf[q] = f; hi[q] = v;
    }
    function pop() {
      var best = hi[0], lf = hf[--hn], li = hi[hn], q = 0;
      for (;;) { var p = 2 * q + 1; if (p >= hn) break; if (p + 1 < hn && hf[p + 1] < hf[p]) p++; if (hf[p] >= lf) break; hf[q] = hf[p]; hi[q] = hi[p]; q = p; }
      hf[q] = lf; hi[q] = li;
      return best;
    }
    // One direction from tower v, reached by state st (-1 at the start) at cost g0: every span
    // along it. turn: the direction is a new one, so v is an angle tower.
    function along(v, st, g0, d, turn) {
      var cell = nodes[v], cc = cell % W, rr = (cell - cc) / W, fi = rr * FINE * FW + cc * FINE, zv = gz[fi], L1 = 0, half = 0;
      if (st >= 0) { var u = prev[st], pd = st % ND, uc, sp = spans[pd][step[st]]; L1 = sp.L; uc = cell - sp.m * (dirs[pd][1] * W + dirs[pd][0]); half = L1 / 2 + KC * (zv - gz[((uc - uc % W) / W) * FINE * FW + (uc % W) * FINE]) / L1; }
      var list = spans[d], windT = 2 * o.windT + 1e-6, windS = 2 * o.windS + 1e-6;
      for (var q = 0; q < list.length; q++) {
        var s = list[q], c2 = cc + s.m * dirs[d][0], r2 = rr + s.m * dirs[d][1];
        if (c2 < 0 || r2 < 0 || c2 >= W || r2 >= H) break;
        var w = id[r2 * W + c2];
        if (w < 0) continue;
        var to2 = w * ND + d;
        if (shut[to2]) continue;
        var zw = gz[r2 * FINE * FW + c2 * FINE], cost = g0 + base * nf[w], asT = turn;
        if (st >= 0) {
          var wt = half + s.L / 2 + KC * (zv - zw) / s.L, LL = L1 + s.L;
          if (!asT && (LL > windS || wt < o.wtMinS - SLACK || wt > o.wtMaxS + SLACK)) asT = true;
          if (asT && (LL > windT || wt < o.wtMinT - SLACK || wt > o.wtMaxT + SLACK)) continue;
          if (asT) cost += bend * nf[v];
        }
        if (cost >= g[to2]) continue;
        var mine = paid[v] || (paid[v] = new Float32Array(nSpan).fill(NaN)), e = mine[s.id];
        if (e !== e) e = mine[s.id] = spanPrice(v, w, fi, r2 * FINE * FW + c2 * FINE, s);
        cost += e;
        var hw = cost + hx(w);
        if (cost < g[to2] && hw < endG) { g[to2] = cost; prev[to2] = st; step[to2] = q; push(hw, to2); }
      }
    }
    // The last span: from tower v straight to the finish, whatever its direction.
    function finish(v, st, g0) {
      var cell = nodes[v], cc = cell % W, vx = ox + cc * PITCH, vy = oy + (cell - cc) / W * PITCH, L = Math.hypot(pb[0] - vx, pb[1] - vy);
      if (L < o.spanMin - 1e-6 || L > o.spanMax + 1e-6) return;
      var a = P.inv(vx, vy), q = stretch(ctx, a, B), zv = ctx.z(a[0], a[1]), zb = ctx.z(B[0], B[1]), kh = tensionAt(o, Math.min(L, ctx.flat.span), o.hot), need = 0;
      if (q.out > 0) return;
      for (var d = GROUND; d < L; d += GROUND) need = Math.max(need, ctx.z(a[0] + d / L * (B[0] - a[0]), a[1] + d / L * (B[1] - a[1])) + d * (L - d) / (2 * kh) - zv - (zb - zv) * d / L);
      if (need + o.need > top + 1e-6) return;
      var cost = g0 + bend * nf[v] + q.wires + q.land + q.avoid * o.avoidWire + base + bend + lift(need + o.need) * nf[v];
      if (cost < endG) { endG = cost; endPrev = st; }
    }
    var s0 = id[r0 * W + c0], total = Math.max(1, hx(s0)), done = 0, best = total;
    for (i = 0; i < ND; i++) along(s0, -1, 0, i, false);
    turned[s0] = 1;
    while (hn > 0) {
      var f1 = hf[0], st = pop();
      if (shut[st]) continue;
      if (f1 >= endG) break;
      shut[st] = 1; done++;
      var v = (st / ND) | 0, dd = st % ND;
      if (hooks && hooks.step && done % 20000 === 0) { best = Math.min(best, hx(v)); hooks.step(1 - best / total); }
      along(v, st, g[st], dd, false);
      if (!turned[v]) {
        turned[v] = 1;
        for (k = 0; k < ND; k++) if (k !== dd) along(v, st, g[st], k, true);
        finish(v, st, g[st]);
      }
    }
    if (endPrev < 0) return null;
    // Back from the finish: every tower, and of them the ones where the line turns.
    var sites = [], line = [B], lastD = -1;
    for (st = endPrev; st >= 0; st = prev[st]) {
      v = (st / ND) | 0; dd = st % ND;
      var q2 = nodes[v], ll2 = P.inv(ox + q2 % W * PITCH, oy + (q2 - q2 % W) / W * PITCH);
      sites.push(ll2);
      if (dd !== lastD) line.push(ll2);
      lastD = dd;
    }
    line.push(A);
    return { line: V.slice(0, from).concat(line.reverse(), V.slice(to + 1)), sites: sites, cost: endG, explored: done, nodes: n, wide: wide };
  }

  /* ── All three stages ──────────────────────────────────────────────────────
     line: the router's line ([lat, lon]). hooks.stage(name, frac): 'place', 'angles', 'search'.
     Returns the line with its towers: { line, design (assess), cost, stages (which ran), first (A alone) },
     or null where the ground's height is unknown.
     Whatever is still broken is on design.breaks: the line with the fewest broken limits is kept,
     and of those the cheapest. */
  function optimise(ctx, line, hooks) {
    hooks = hooks || {};
    var say = function (n) { return { step: function (f) { if (hooks.stage) hooks.stage(n, Math.max(0, Math.min(1, f))); } }; };
    say('place').step(0);
    function whole(V, over) {
      ctx.over = over || 0;
      var d = place(ctx, V);
      return d && { line: V, design: d, cost: d.cost + lineCost(ctx, V), over: ctx.over, sites: ctx.sites };
    }
    var best = whole(line), first = best;
    if (!best) return null;
    var stages = 'A';
    say('angles').step(0);
    var b = reshape(ctx, line, best.design, say('angles'));
    if (b.changed) { var w = whole(b.line); if (w && w.cost < best.cost) { best = w; stages = 'AB'; } }
    if (best.design.breaks.length) {
      // The stretches to search again: from a good point well before the first broken limit to one
      // well after the last, those that meet joined.
      var N = best.design.N, T = best.design.towers, V = best.line, at = [0], bad = [], wins = [], i;
      for (i = 0; i < N.n; i++) if (N.fix[i] === 1) at.push(N.x[i]);
      at.push(N.x[N.n - 1]);
      best.design.breaks.forEach(function (q) { var k = q.span != null ? q.span : q.tower; bad.push([T[k].x, T[q.span != null ? k + 1 : k].x]); });
      bad.sort(function (p, q) { return p[0] - q[0]; });
      bad.forEach(function (q) {
        var a = 0, z = V.length - 1;
        if (at[z] <= WHOLE) { if (!wins.length) wins.push([0, z]); return; }
        while (a + 1 < V.length - 1 && at[a + 1] <= q[0] - REACH && N.ok[place1(N, a + 1)]) a++;
        while (z - 1 > a && at[z - 1] >= q[1] + REACH && N.ok[place1(N, z - 1)]) z--;
        var last = wins[wins.length - 1];
        if (last && a < last[1]) last[1] = Math.max(last[1], z); else wins.push([a, z]);
      });
      say('search').step(0);
      var line2 = V, sites = [], found = 0;
      // From the far end back, so the points before a stretch keep their numbers.
      for (i = wins.length - 1; i >= 0; i--) {
        var k0 = wins.length - 1 - i, c = lattice(ctx, line2, wins[i][0], wins[i][1], { step: function (f) { say('search').step((k0 + f) / wins.length); } });
        if (c) { line2 = c.line; sites = sites.concat(c.sites); found++; }
      }
      if (found) {
        ctx.sites = sites;
        var c1 = whole(line2, ctx.o.avoidWire), c2 = null;
        if (c1) {
          say('angles').step(0);
          var r = reshape(ctx, line2, c1.design, say('angles'));
          if (r.changed) c2 = whole(r.line, ctx.o.avoidWire);
          if (c2 && c2.cost < c1.cost) c1 = c2;
          if (c1.cost < best.cost) { best = c1; stages += 'C'; }
        }
      }
      stages += found ? '' : 'c';
      ctx.over = best.over; ctx.sites = best.sites;
    }
    best.stages = stages; best.first = first;
    return best;
  }
  var REACH = 4000, WHOLE = 40000;    // metres; a line up to WHOLE is searched again from end to end
  // The place of the line's k-th point.
  function place1(N, k) { for (var i = 0, c = 0; i < N.n; i++) if (N.fix[i] && c++ === k) return i; return 0; }
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a; }

  /* ── The run's result ──────────────────────────────────────────────────────
     out: the router's (TLR.route or joinRoutes). Its line, length, angle points and costs become
     the line's with its towers, so everything the page shows is of one line, and out.towers
     holds the rest: the towers (list), the spans, the limits still broken, the ground along the
     line, the costs and the router's own figures (before). Everything in it is plain data. */
  var KINDS = ['straight', 'tension', 'angle', 'end'];
  function result(ctx, best, out, p, feats) {
    var V = best.line, D = best.design, o = ctx.o, NT = ctx.table.length, zero = function (n) { return new Array(n).fill(0); }, i, k;
    var by = { len: zero(NT), wire: zero(NT), slope: zero(NT), land: zero(NT), tower: zero(NT), pen: zero(NT), count: zero(NT) }, cls = zero(4), clsAdd = zero(4);
    var runs = [], run = null, sheer = 0, top = 0, over = 0, round6 = function (q) { return [+q[0].toFixed(6), +q[1].toFixed(6)]; };
    for (i = 0; i + 1 < V.length; i++) (function (a, b) {
      var at = function (f) { return round6([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]); }, fresh = true;
      by.add = function (t, dl, wire, add, land, f0, f1) {
        var c = ctx.flag >> 4 & 3;
        by.len[t] += dl; by.wire[t] += wire; by.slope[t] += add; by.land[t] += land;
        cls[c] += dl; clsAdd[c] += add; if (ctx.flag & SHEER) sheer += dl; if (ctx.pct > top) top = ctx.pct;
        if (ctx.flag & AVOID) {
          by.pen[t] += dl * TLR.AVOID_PENALTY; over += dl;
          if (!run) { run = [at(f0)]; runs.push(run); fresh = true; }
          if (fresh) run.push(at(f1)); else run[run.length - 1] = at(f1);
          fresh = false;
        } else run = null;
      };
      stretch(ctx, a, b, by);
    })(V[i], V[i + 1]);
    D.towers.forEach(function (t) { ctx.look(t.lat, t.lon); by.tower[ctx.type] += t.cost; by.count[ctx.type]++; });
    var sum = function (a) { return a.reduce(function (s, v) { return s + v; }, 0); };
    var wire = sum(by.wire) + sum(by.slope), land = sum(by.land), price = over * (ctx.over ? o.avoidWire : 0);
    var before = { length: out.length, cost: out.cost, angles: out.angles.count };
    out.line = V.map(round6); out.length = sum(by.len); out.blocked = 0;
    var turns = [];
    for (i = 1; i + 1 < V.length; i++) {
      var P = TLR.makeProj(V[i][0], V[i][1]), a = P.fwd(V[i - 1][0], V[i - 1][1]), b = P.fwd(V[i + 1][0], V[i + 1][1]);
      turns.push(Math.abs(((Math.atan2(b[1], b[0]) - Math.atan2(-a[1], -a[0])) * 180 / Math.PI + 540) % 360 - 180));
    }
    out.angles = { count: turns.length, max: turns.length ? Math.max.apply(null, turns) : 0 };
    out.byType = by.len; out.byBuild = by.wire; out.bySlope = by.slope; out.byLand = by.land; out.byPen = by.pen; out.byTower = by.tower;
    out.byCost = by.len.map(function (v, t) { return by.wire[t] + by.slope[t] + by.land[t] + by.tower[t]; });
    out.buildPart = wire; out.slopePart = sum(by.slope); out.landPart = land; out.towerPart = D.towerCost; out.overPart = price;
    out.penaltyPart = sum(by.pen); out.avoided = over; out.avoidPts = []; out.avoidRuns = runs;
    // The angle towers' extra is in the towers, so nothing is left to add for angle points.
    out.bendCost = 0; out.lineCost = wire + land + D.towerCost; out.cost = out.lineCost + price;

    // The ground under the line, for the profile: every few metres, in decimetres' precision.
    var G = D.N.G, jump = Math.max(2, Math.ceil(G.x.length / 6000)), gx = [], gz = [], d1 = function (v) { return Math.round(v * 10) / 10; };
    for (i = 0; i < G.x.length; i += jump) { gx.push(d1(G.x[i])); gz.push(d1(G.z[i])); }
    if (gx[gx.length - 1] < d1(G.x[G.x.length - 1])) { gx.push(d1(G.x[G.x.length - 1])); gz.push(d1(G.z[G.x.length - 1])); }
    var lines = (feats.f || []).filter(function (f) { return f[0] === 'powerline'; }), half = Math.max(0, +p.row || 0) / 2;
    var list = D.towers.map(function (t, k) {
      var near = half > 0 ? nearLine(t, lines, half) : null;
      return { lat: +t.lat.toFixed(6), lon: +t.lon.toFixed(6), x: d1(t.x), z: d1(t.z), h: t.h, kind: t.end ? 'end' : t.angle ? 'angle' : t.tension ? 'tension' : 'straight',
               wind: d1(t.wind), cold: d1(t.cold), hot: d1(t.hot), cost: Math.round(t.cost), near: near == null ? null : d1(near) };
    });
    var spans = D.spans.map(function (q) { return { L: d1(q.L), clear: Math.round(q.clear * 100) / 100, at: d1(q.at), k: d1(q.kh), S: d1(q.S) }; });
    out.towers = { status: 'ok', stages: best.stages, options: o, flat: ctx.flat, bend: ctx.bend, wire: ctx.wire, list: list, spans: spans, ground: { x: gx, z: gz },
                   breaks: D.breaks.map(function (q) { return { kind: q.kind, span: q.span == null ? null : q.span, tower: q.tower == null ? null : q.tower, by: Math.round(q.by * 100) / 100 }; }),
                   cost: { towers: D.towerCost, wires: wire, easement: land, over: price }, over: over, before: before, half: half };
    out.lineZ = V.map(function (q) { var e = ctx.z(q[0], q[1]); return e === e ? d1(e) : null; });
    var tr = out.terrain;
    if (tr && tr.profile) {
      var n = 200, climb = 0, prev = null, lo = Infinity, hi = -Infinity; tr.profile = { d: [], z: [] };
      for (i = 0, k = 0; i <= n; i++) {
        var want = i / n * G.x[G.x.length - 1]; while (k + 1 < G.x.length && G.x[k + 1] <= want) k++;
        var e = d1(G.z[k]); tr.profile.d.push(Math.round(want)); tr.profile.z.push(e);
        lo = Math.min(lo, e); hi = Math.max(hi, e); if (prev != null && e > prev) climb += e - prev; prev = e;
      }
      tr.zmin = lo; tr.zmax = hi; tr.climb = climb; tr.steep = sheer; tr.maxSlope = top;
      if (tr.byClass) { tr.byClass = cls.slice(0, tr.byClass.length); tr.byClassSlope = clsAdd.slice(0, tr.byClass.length); }
    }
    return out;
  }
  // How far a tower stands from the nearest of the mapped lines, or null where that is over `most`.
  function nearLine(t, lines, most) {
    var ky = 111194.93, kx = ky * Math.cos(t.lat * Math.PI / 180), best = Infinity, my = most / ky, mx = most / kx;
    lines.forEach(function (f) {
      f[2].forEach(function (r) {
        for (var i = 0; i + 3 < r.length; i += 2) {
          var ax = r[i], ay = r[i + 1], bx = r[i + 2], by = r[i + 3];
          if (Math.min(ax, bx) - mx > t.lon || Math.max(ax, bx) + mx < t.lon || Math.min(ay, by) - my > t.lat || Math.max(ay, by) + my < t.lat) continue;
          var x0 = (ax - t.lon) * kx, y0 = (ay - t.lat) * ky, dx = (bx - ax) * kx, dy = (by - ay) * ky, L2 = dx * dx + dy * dy, u = L2 ? Math.max(0, Math.min(1, -(x0 * dx + y0 * dy) / L2)) : 0;
          best = Math.min(best, Math.hypot(x0 + u * dx, y0 + u * dy));
        }
      });
    });
    return best <= most ? best : null;
  }

  /* ── The ground's height, and its picture ──────────────────────────────────
     A reader of elevation over tiles as they are ({ z, tiles }), so a long line needs no mosaic of
     its whole box: function (lat, lon) in metres, NaN where a tile is missing. A baked mosaic is
     read as it is. */
  function heights(dem) {
    if (dem.data) return function (lat, lon) { return TLR.elevation(dem, lat, lon); };
    var z = dem.z, wrap = Math.pow(2, z);
    function px(i, j) { var tx = Math.floor(i / 256), ty = Math.floor(j / 256), t = dem.tiles[((tx % wrap) + wrap) % wrap + '/' + ty]; return t ? t[(j - ty * 256) * 256 + i - tx * 256] : NaN; }
    return function (lat, lon) {
      var fx = TLR.lonPx(lon, z) - 0.5, fy = TLR.latPx(lat, z) - 0.5, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
      return (px(i, j) * (1 - u) + px(i + 1, j) * u) * (1 - v) + (px(i, j + 1) * (1 - u) + px(i + 1, j + 1) * u) * v;
    };
  }
  // The ground over the corridor, at most `most` pixels across: heights in metres, NaN outside.
  function relief(ctx, bbox, most) {
    var lat = (bbox[0] + bbox[2]) / 2, wm = (bbox[3] - bbox[1]) * 111320 * Math.cos(lat * Math.PI / 180), hm = (bbox[2] - bbox[0]) * 110540, s = Math.max(ctx.cell, Math.max(wm, hm) / most);
    var w = Math.max(1, Math.round(wm / s)), h = Math.max(1, Math.round(hm / s)), z = new Float32Array(w * h).fill(NaN), lo = Infinity, hi = -Infinity;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var la = bbox[2] - (y + 0.5) / h * (bbox[2] - bbox[0]), ln = bbox[1] + (x + 0.5) / w * (bbox[3] - bbox[1]);
      if (!ctx.look(la, ln)) continue;
      var e = ctx.z(la, ln);
      if (e === e) { z[y * w + x] = e; if (e < lo) lo = e; if (e > hi) hi = e; }
    }
    return { w: w, h: h, z: z, bounds: [[bbox[0], bbox[1]], [bbox[2], bbox[3]]], min: isFinite(lo) ? lo : null, max: isFinite(hi) ? hi : null };
  }
  function lineCost(ctx, V) { var c = 0; for (var i = 0; i + 1 < V.length; i++) c += stretch(ctx, V[i], V[i + 1]).cost; return c; }

  var TWR = { DEF: DEF, CLAMP: CLAMP, STEP: STEP, GROUND: GROUND, options: options, towerCost: towerCost, tensionAt: tensionAt, rulingSpan: rulingSpan, flatTower: flatTower, programme: programme,
    piece: piece, context: context, stretch: stretch, places: places, place: place, assess: assess, reshape: reshape, lattice: lattice, optimise: optimise, lineCost: lineCost,
    result: result, heights: heights, relief: relief, KINDS: KINDS };
  root.TWR = TWR;
  if (typeof module !== 'undefined' && module.exports) module.exports = TWR;
})(typeof self !== 'undefined' ? self : globalThis);
