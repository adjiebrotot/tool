/* Transmission Line Optimal Router: the engine.
 *
 * The method is pyorps's (github.com/marhofmann/pyorps, MIT), written again in plain
 * JavaScript so it runs in a browser tab:
 *
 *   1. Land use from OpenStreetMap is sorted into the land types of LAND (below).
 *   2. A search corridor around the straight line from start to finish is cut into square
 *      cells, and each cell takes the land type under its centre (rasterise).
 *   3. Each cell costs (construction cost a metre x the land type's build factor)
 *      + (land price a square metre x the easement width), and avoided land adds
 *      AVOID_PENALTY a metre on top (below): crossed only where nothing goes round it.
 *   4. Every cell is a node of a graph, joined to the cells a move of its neighbourhood
 *      reaches (8, 16 or 32 moves). A move costs its length times the mean cost of the
 *      cells it passes, the two end cells counting half; a cell outside the corridor blocks it.
 *   5. A least-cost search (A*, with a heuristic that never overestimates, so the answer is
 *      Dijkstra's) finds the cheapest chain of moves from start to finish.
 *   6. The grid path is straightened wherever a straight span costs no more, then measured
 *      on the land itself: its length, cost and length through each land type.
 *
 * One file, no dependencies: the page loads it, the worker (tlr-worker.js) imports it, and
 * Node reads it for the audit (_audit/run.mjs) and the Quick Start bake (_build/bake.mjs). */
(function (root) {
  'use strict';

  /* ── Land types ─────────────────────────────────────────────────────────────
     key is what saved state, links and the baked Quick Starts name: never change one.
     rank orders area types where two overlap (the higher wins). line: a linear feature,
     drawn over areas with its own width. bld: buildings, drawn last. Any type may keep a
     clearance (clearZones).
     factor and price are the defaults (price in the currency a square metre).
     Bare rock, scree and sand (the ground: OpenStreetMap's natural=bare_rock, scree, sand)
     rank lowest after open land, so every other area drawn over them wins, as it did when
     they counted as open land. */
  var LAND = [
    { key: 'open',      name: 'Open land',            kind: 'area', rank: 0, factor: 1.0, price: 3,  avoid: false },
    { key: 'crop',      name: 'Orchards and plantations', kind: 'area', rank: 4, factor: 1.1, price: 6,  avoid: false },
    { key: 'forest',    name: 'Forest',               kind: 'area', rank: 5, factor: 1.5, price: 2,  avoid: false },
    { key: 'wetland',   name: 'Wetland',              kind: 'area', rank: 6, factor: 2.0, price: 1,  avoid: false },
    { key: 'rock',      name: 'Bare rock',            kind: 'area', rank: 1, factor: 1.3, price: 1,  avoid: false },
    { key: 'scree',     name: 'Scree',                kind: 'area', rank: 2, factor: 1.5, price: 1,  avoid: false },
    { key: 'sand',      name: 'Sand',                 kind: 'area', rank: 3, factor: 1.2, price: 2,  avoid: false },
    { key: 'industrial',name: 'Industrial and commercial', kind: 'area', rank: 7, factor: 1.3, price: 40, avoid: false },
    { key: 'water',     name: 'Lakes and rivers',     kind: 'area', rank: 8, factor: 2.5, price: 0,  avoid: false },
    { key: 'residential', name: 'Residential',        kind: 'area', rank: 9, factor: 1.5, price: 60, avoid: true },
    { key: 'special',   name: 'Airports, military, cemeteries', kind: 'area', rank: 10, factor: 2.0, price: 20, avoid: true },
    { key: 'protected', name: 'Nature reserves',      kind: 'area', rank: 11, factor: 2.0, price: 5,  avoid: true },
    { key: 'minorroad', name: 'Minor roads',          kind: 'line', rank: 0, factor: 1.1, price: 5,  avoid: false },
    { key: 'majorroad', name: 'Major roads',          kind: 'line', rank: 1, factor: 1.3, price: 10, avoid: false },
    { key: 'railway',   name: 'Railways',             kind: 'line', rank: 2, factor: 1.6, price: 10, avoid: false },
    { key: 'river',     name: 'River channels',       kind: 'line', rank: 3, factor: 2.5, price: 0,  avoid: false },
    { key: 'powerline', name: 'Existing power lines', kind: 'line', rank: 4, factor: 0.9, price: 1,  avoid: false },
    { key: 'building',  name: 'Buildings',            kind: 'bld',  rank: 0, factor: 1.5, price: 60, avoid: true }
  ];
  var BY_KEY = {};
  LAND.forEach(function (t, i) { t.id = i; BY_KEY[t.key] = t; });
  var AREA_IDS = LAND.filter(function (t) { return t.kind === 'area'; }).map(function (t) { return t.id; });
  var LINE_IDS = LAND.filter(function (t) { return t.kind === 'line'; }).map(function (t) { return t.id; });
  var BLD_ID = BY_KEY.building.id;

  /* ── From OpenStreetMap tags to a land type ───────────────────────────────── */
  var AREA_TAGS = {
    landuse: {
      forest: 'forest', orchard: 'crop', vineyard: 'crop', plantation: 'crop', allotments: 'crop',
      residential: 'residential', farmyard: 'residential',
      commercial: 'industrial', retail: 'industrial', industrial: 'industrial', construction: 'industrial',
      quarry: 'industrial', landfill: 'industrial', garages: 'industrial', brownfield: 'industrial', railway: 'industrial',
      cemetery: 'special', military: 'special', reservoir: 'water', basin: 'water'
    },
    natural: { wood: 'forest', wetland: 'wetland', water: 'water', bay: 'water', bare_rock: 'rock', scree: 'scree', sand: 'sand' },
    waterway: { riverbank: 'water', dock: 'water' },
    leisure: { nature_reserve: 'protected', golf_course: 'special' },
    aeroway: { aerodrome: 'special' },
    amenity: { grave_yard: 'special' },
    military: {}
  };
  // A linear feature's corridor, in metres across.
  var LINE_W = {
    motorway: 32, motorway_link: 20, trunk: 28, trunk_link: 18, primary: 22, primary_link: 14,
    secondary: 14, secondary_link: 10, tertiary: 12, tertiary_link: 9
  };
  var MAJOR = { motorway: 1, motorway_link: 1, trunk: 1, trunk_link: 1, primary: 1, primary_link: 1 };

  // One OSM element's tags: [key, width (lines), closed (an area)] or null.
  function classify(tags) {
    if (!tags) return ['building', 0, true];          // the building statement prints no tags
    var v;
    if ((v = tags.highway) && LINE_W[v]) return [MAJOR[v] ? 'majorroad' : 'minorroad', LINE_W[v], false];
    if ((v = tags.railway) && (v === 'rail' || v === 'light_rail') && !tags.tunnel) return ['railway', 15, false];
    if ((v = tags.waterway) && (v === 'river' || v === 'canal') && !tags.tunnel) return ['river', v === 'river' ? 25 : 18, false];
    if (tags.power === 'line') return ['powerline', 40, false];
    if (tags.boundary === 'national_park') return ['protected', 0, true];
    if (tags.boundary === 'protected_area') {
      // Strict reserves only (IUCN classes 1 to 4): a protected landscape (5, 6) covers whole
      // districts that lines cross every day.
      var pc = parseInt(tags.protect_class, 10);
      return pc >= 1 && pc <= 4 ? ['protected', 0, true] : null;
    }
    if (tags.military) return ['special', 0, true];
    for (var k in AREA_TAGS) {
      if (tags[k] && AREA_TAGS[k][tags[k]]) return [AREA_TAGS[k][tags[k]], 0, true];
    }
    if (tags.building) return ['building', 0, true];
    return null;
  }

  /* ── The Overpass query for a box (south, west, north, east) ─────────────── */
  // b is one box [s, w, n, e], or a list of boxes asked for in one request: the statements
  // of every box in one union, so a feature in two boxes comes once.
  function overpassQuery(b, withBuildings) {
    var boxes = (Array.isArray(b[0]) ? b : [b]).map(function (x) {
      return '(' + [x[0], x[1], x[2], x[3]].map(function (v) { return (+v).toFixed(5); }).join(',') + ')';
    });
    var lu = 'forest|orchard|vineyard|plantation|allotments|residential|farmyard|commercial|retail|industrial|construction|quarry|landfill|garages|brownfield|railway|cemetery|military|reservoir|basin';
    var parts = [];
    boxes.forEach(function (bb) {
      parts.push(
        'way["landuse"~"^(' + lu + ')$"]' + bb, 'relation["landuse"~"^(' + lu + ')$"]["type"="multipolygon"]' + bb,
        'way["natural"~"^(wood|wetland|water|bay|bare_rock|scree|sand)$"]' + bb, 'relation["natural"~"^(wood|wetland|water|bay|bare_rock|scree|sand)$"]["type"="multipolygon"]' + bb,
        'way["waterway"~"^(riverbank|dock)$"]' + bb,
        'way["leisure"~"^(nature_reserve|golf_course)$"]' + bb, 'relation["leisure"~"^(nature_reserve|golf_course)$"]' + bb,
        'way["boundary"~"^(protected_area|national_park)$"]' + bb, 'relation["boundary"~"^(protected_area|national_park)$"]' + bb,
        'way["aeroway"="aerodrome"]' + bb, 'relation["aeroway"="aerodrome"]' + bb,
        'way["amenity"="grave_yard"]' + bb, 'way["military"]' + bb,
        'way["highway"~"^(motorway|trunk|primary|secondary|tertiary)(_link)?$"]' + bb,
        'way["railway"~"^(rail|light_rail)$"]' + bb,
        'way["waterway"~"^(river|canal)$"]' + bb,
        'way["power"="line"]' + bb);
    });
    var q = '[out:json][timeout:180][maxsize:536870912];(' + parts.join(';') + ';);out tags geom qt;';
    if (withBuildings) boxes.forEach(function (bb) { q += 'way["building"]' + bb + ';out skel geom qt;'; });
    return q;
  }

  /* ── Overpass JSON to the compact feature list ──────────────────────────────
     A feature is [key, width, rings], each ring a flat [lon, lat, lon, lat, ...]. Areas are
     closed rings (a multipolygon's outer and inner rings together: the fill is even-odd, so
     a hole stays a hole); lines are open. */
  function joinWays(ways) {
    // Join a relation's open member ways end to end into closed rings.
    var rings = [], open = [];
    ways.forEach(function (w) {
      if (w.length < 4) return;
      if (w[0] === w[w.length - 2] && w[1] === w[w.length - 1]) rings.push(w); else open.push(w.slice());
    });
    while (open.length) {
      var cur = open.shift(), grew = true;
      while (grew && !(cur[0] === cur[cur.length - 2] && cur[1] === cur[cur.length - 1])) {
        grew = false;
        for (var i = 0; i < open.length; i++) {
          var w = open[i], ex = cur[cur.length - 2], ey = cur[cur.length - 1];
          if (w[0] === ex && w[1] === ey) { cur = cur.concat(w.slice(2)); }
          else if (w[w.length - 2] === ex && w[w.length - 1] === ey) { cur = cur.concat(reversePts(w).slice(2)); }
          else if (w[w.length - 2] === cur[0] && w[w.length - 1] === cur[1]) { cur = w.concat(cur.slice(2)); }
          else if (w[0] === cur[0] && w[1] === cur[1]) { cur = reversePts(w).concat(cur.slice(2)); }
          else continue;
          open.splice(i, 1); grew = true; break;
        }
      }
      if (cur.length >= 8) rings.push(cur);   // an unclosed ring is closed by the fill
    }
    return rings;
  }
  function reversePts(w) {
    var out = new Array(w.length);
    for (var i = 0; i < w.length; i += 2) { out[w.length - 2 - i] = w[i]; out[w.length - 1 - i] = w[i + 1]; }
    return out;
  }
  function flat(geom) {
    var out = new Array(geom.length * 2);
    for (var i = 0; i < geom.length; i++) { out[2 * i] = geom[i].lon; out[2 * i + 1] = geom[i].lat; }
    return out;
  }
  function parseOverpass(json) {
    var feats = [], els = (json && json.elements) || [];
    for (var i = 0; i < els.length; i++) {
      var e = els[i], c = classify(e.tags);
      if (!c) continue;
      if (e.type === 'way' && e.geometry && e.geometry.length > 1) {
        var pts = flat(e.geometry);
        var closed = pts[0] === pts[pts.length - 2] && pts[1] === pts[pts.length - 1];
        if (c[2] && !closed) continue;               // an area drawn as an open way is a boundary line
        feats.push([c[0], c[1], [pts]]);
      } else if (e.type === 'relation' && e.members && c[2]) {
        var ways = [];
        e.members.forEach(function (m) { if (m.type === 'way' && m.geometry && m.geometry.length > 1 && m.role !== 'subarea') ways.push(flat(m.geometry.filter(Boolean))); });
        var rings = joinWays(ways);
        if (rings.length) feats.push([c[0], 0, rings]);
      }
    }
    return toPoints(feats);
  }
  // Buildings travel as points with a radius (the circle of the same area): a village of
  // thousands of houses is then a short list, and the clearance around each is what counts.
  // Returns { f: areas and lines, b: [lon, lat, radius m, ...] }.
  function toPoints(feats) {
    var f = [], b = [];
    feats.forEach(function (x) {
      if (x[0] !== 'building') { f.push(x); return; }
      var r = x[2][0], n = r.length / 2, cx = 0, cy = 0, a = 0;
      if (n < 3) return;
      var k = Math.cos(r[1] * Math.PI / 180) * 111320, m = 110540;
      for (var i = 0; i < n; i++) {
        var j = (i + 1) % n, xi = r[2 * i] * k, yi = r[2 * i + 1] * m, xj = r[2 * j] * k, yj = r[2 * j + 1] * m;
        a += xi * yj - xj * yi;
      }
      for (i = 0; i < r.length; i += 2) { cx += r[i]; cy += r[i + 1]; }
      var rad = Math.max(2, Math.min(60, Math.sqrt(Math.abs(a / 2) / Math.PI)));
      b.push(cx / n, cy / n, Math.round(rad));
    });
    return { f: f, b: b };
  }

  /* ── Compact storage (baked Quick Starts): 1e-5 degrees, delta coded ───────── */
  function encode(data, bbox) {
    // Buildings sorted in 0.01 degree bands, so each point's step from the last is short.
    var pts = [], b = data.b || [];
    for (var i = 0; i < b.length; i += 3) pts.push([Math.round(b[i] * 1e5), Math.round(b[i + 1] * 1e5), b[i + 2]]);
    pts.sort(function (p, q) { return Math.floor(p[1] / 1000) - Math.floor(q[1] / 1000) || p[0] - q[0]; });
    var bo = [], px = 0, py = 0;
    pts.forEach(function (p) { bo.push(p[0] - px, p[1] - py, p[2]); px = p[0]; py = p[1]; });
    return { v: 1, bbox: bbox, f: data.f.map(function (f) {
      return [f[0], f[1], f[2].map(function (r) {
        var out = [], px = 0, py = 0;
        for (var i = 0; i < r.length; i += 2) {
          var x = Math.round(r[i] * 1e5), y = Math.round(r[i + 1] * 1e5);
          if (i && x === px && y === py) continue;
          out.push(x - px, y - py); px = x; py = y;
        }
        return out;
      })];
    }), b: bo };
  }
  function decode(obj) {
    var f = (obj.f || []).map(function (f) {
      return [f[0], f[1], f[2].map(function (r) {
        var out = new Array(r.length), x = 0, y = 0;
        for (var i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; out[i] = x / 1e5; out[i + 1] = y / 1e5; }
        return out;
      })];
    });
    var bi = obj.b || [], b = new Array(bi.length), x = 0, y = 0;
    for (var i = 0; i + 2 < bi.length; i += 3) { x += bi[i]; y += bi[i + 1]; b[i] = x / 1e5; b[i + 1] = y / 1e5; b[i + 2] = bi[i + 2]; }
    return { f: f, b: b };
  }
  // Douglas-Peucker on a flat lon/lat ring, in degrees scaled by cos(lat) (for the bake).
  function simplify(r, tolM) {
    var n = r.length / 2;
    if (n <= 4) return r;
    var k = Math.cos(r[1] * Math.PI / 180), tol = tolM / 111320, keep = new Uint8Array(n);
    keep[0] = keep[n - 1] = 1;
    var stack = [[0, n - 1]];
    while (stack.length) {
      var s = stack.pop(), a = s[0], b = s[1], best = 0, at = -1;
      var ax = r[2 * a] * k, ay = r[2 * a + 1], bx = r[2 * b] * k, by = r[2 * b + 1];
      var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      for (var i = a + 1; i < b; i++) {
        var px = r[2 * i] * k, py = r[2 * i + 1], d;
        if (L2 === 0) d = Math.hypot(px - ax, py - ay);
        else {
          var t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2));
          d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
        }
        if (d > best) { best = d; at = i; }
      }
      if (best > tol && at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
    }
    var out = [];
    for (var j = 0; j < n; j++) if (keep[j]) out.push(r[2 * j], r[2 * j + 1]);
    return out;
  }

  /* ── Geometry: a local plane in metres around the corridor's middle ───────── */
  var R_EARTH = 6371008.8;
  // rot (radians, optional) turns the plane so a long corridor runs along x: its grid then
  // covers the corridor and not the whole box around a diagonal line.
  function makeProj(lat0, lon0, rot) {
    var ky = R_EARTH * Math.PI / 180, kx = ky * Math.cos(lat0 * Math.PI / 180);
    var c = Math.cos(rot || 0), s = Math.sin(rot || 0);
    if (!rot) return {
      lat0: lat0, lon0: lon0, kx: kx, ky: ky, rot: 0,
      fwd: function (lat, lon) { return [(lon - lon0) * kx, (lat - lat0) * ky]; },
      inv: function (x, y) { return [lat0 + y / ky, lon0 + x / kx]; }
    };
    return {
      lat0: lat0, lon0: lon0, kx: kx, ky: ky, rot: rot,
      fwd: function (lat, lon) { var x = (lon - lon0) * kx, y = (lat - lat0) * ky; return [x * c + y * s, y * c - x * s]; },
      inv: function (x, y) { return [lat0 + (x * s + y * c) / ky, lon0 + (x * c - y * s) / kx]; }
    };
  }
  // Great-circle distance in metres.
  function haversine(a, b) {
    var r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(s)));
  }

  /* ── The search corridor and its grid ──────────────────────────────────────
     The corridor is every point within `buffer` metres of the straight line (pyorps buffers
     the hull of the start and finish the same way). The grid covers its box. */
  var CELL_STEPS = [5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300, 500];
  var AUTO_CELLS = 2000000;      // Auto picks the finest cell that keeps the corridor under this
  var MAX_CELLS = 6000000;       // and no setting may go past this
  // A corridor longer than ROT_KM whose box is more than ROT_WASTE times its own area turns
  // the plane (makeProj's rot) to lie along the line. Shorter ones, the Quick Starts among
  // them, keep the plane north up.
  var ROT_KM = 40, ROT_WASTE = 2;
  function corridor(start, finish, bufferM) {
    var lat0 = (start[0] + finish[0]) / 2, lon0 = (start[1] + finish[1]) / 2;
    var P = makeProj(lat0, lon0);
    var a = P.fwd(start[0], start[1]), b = P.fwd(finish[0], finish[1]);
    var L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    var area = 2 * bufferM * L + Math.PI * bufferM * bufferM;   // the corridor itself, m²
    var box = (Math.abs(b[0] - a[0]) + 2 * bufferM) * (Math.abs(b[1] - a[1]) + 2 * bufferM);
    if (L > ROT_KM * 1000 && box > ROT_WASTE * (L + 2 * bufferM) * 2 * bufferM) {
      P = makeProj(lat0, lon0, Math.atan2(b[1] - a[1], b[0] - a[0]));
      a = P.fwd(start[0], start[1]); b = P.fwd(finish[0], finish[1]);
    }
    var minX = Math.min(a[0], b[0]) - bufferM, maxX = Math.max(a[0], b[0]) + bufferM;
    var minY = Math.min(a[1], b[1]) - bufferM, maxY = Math.max(a[1], b[1]) + bufferM;
    // The box in latitude and longitude holds all four corners of the plane's rectangle.
    var corners = [P.inv(minX, minY), P.inv(maxX, minY), P.inv(maxX, maxY), P.inv(minX, maxY)];
    var bbox = [Infinity, Infinity, -Infinity, -Infinity];
    corners.forEach(function (q) { bbox[0] = Math.min(bbox[0], q[0]); bbox[1] = Math.min(bbox[1], q[1]); bbox[2] = Math.max(bbox[2], q[0]); bbox[3] = Math.max(bbox[3], q[1]); });
    return { P: P, a: a, b: b, buffer: bufferM, minX: minX, minY: minY, maxX: maxX, maxY: maxY,
             length: L, area: area, bbox: bbox };
  }
  // The land use of a long corridor comes in parts: boxes along the line, each at most
  // maxKm2, so the download covers the corridor and not the whole box around it.
  function boxKm2(b) { return (b[2] - b[0]) * 111.32 * (b[3] - b[1]) * 111.32 * Math.cos((b[0] + b[2]) / 2 * Math.PI / 180); }
  function tiles(cor, maxKm2, maxN) {
    var P = cor.P, a = cor.a, b = cor.b, r = cor.buffer * 1.04, dx = b[0] - a[0], dy = b[1] - a[1];
    for (var n = 1; n <= maxN; n++) {
      var out = [], total = 0, worst = 0;
      for (var i = 0; i < n; i++) {
        var t0 = i / n, t1 = (i + 1) / n;
        var x0 = a[0] + dx * t0, y0 = a[1] + dy * t0, x1 = a[0] + dx * t1, y1 = a[1] + dy * t1;
        var pts = [P.inv(Math.min(x0, x1) - r, Math.min(y0, y1) - r), P.inv(Math.max(x0, x1) + r, Math.min(y0, y1) - r),
                   P.inv(Math.max(x0, x1) + r, Math.max(y0, y1) + r), P.inv(Math.min(x0, x1) - r, Math.max(y0, y1) + r)];
        var bb = [Infinity, Infinity, -Infinity, -Infinity];
        pts.forEach(function (q) { bb[0] = Math.min(bb[0], q[0]); bb[1] = Math.min(bb[1], q[1]); bb[2] = Math.max(bb[2], q[0]); bb[3] = Math.max(bb[3], q[1]); });
        bb = bb.map(function (x) { return +x.toFixed(5); });
        var k = boxKm2(bb);
        total += k; worst = Math.max(worst, k);
        out.push(bb);
      }
      if (worst <= maxKm2) return { boxes: out, km2: total };
    }
    return null;
  }
  function autoCell(cor) {
    for (var i = 0; i < CELL_STEPS.length; i++) if (cor.area / (CELL_STEPS[i] * CELL_STEPS[i]) <= AUTO_CELLS) return CELL_STEPS[i];
    return CELL_STEPS[CELL_STEPS.length - 1];
  }
  function makeGrid(cor, cell) {
    var W = Math.max(2, Math.ceil((cor.maxX - cor.minX) / cell)), H = Math.max(2, Math.ceil((cor.maxY - cor.minY) / cell));
    return { cor: cor, cell: cell, W: W, H: H, N: W * H, x0: cor.minX, y0: cor.minY };
  }
  // Cell (column, row) of a plane point; row 0 is the south edge.
  function cellOf(g, x, y) {
    var c = Math.floor((x - g.x0) / g.cell), r = Math.floor((y - g.y0) / g.cell);
    return [Math.max(0, Math.min(g.W - 1, c)), Math.max(0, Math.min(g.H - 1, r))];
  }
  function centre(g, idx) { var c = idx % g.W, r = (idx - c) / g.W; return [g.x0 + (c + 0.5) * g.cell, g.y0 + (r + 0.5) * g.cell]; }

  // Even-odd scanline fill of rings (grid units) on a grid W x H, calling paint(idx) for each
  // covered cell centre.
  function scanFill(W, H, rings, paint) {
    var yMin = Infinity, yMax = -Infinity, i, r;
    for (i = 0; i < rings.length; i++) { r = rings[i]; for (var j = 1; j < r.length; j += 2) { if (r[j] < yMin) yMin = r[j]; if (r[j] > yMax) yMax = r[j]; } }
    var row0 = Math.max(0, Math.ceil(yMin - 0.5)), row1 = Math.min(H - 1, Math.floor(yMax - 0.5));
    var xs = [];
    for (var row = row0; row <= row1; row++) {
      var yc = row + 0.5; xs.length = 0;
      for (i = 0; i < rings.length; i++) {
        r = rings[i]; var n = r.length;
        for (var k = 0; k < n; k += 2) {
          var k2 = (k + 2) % n, ay = r[k + 1], by = r[k2 + 1];
          if ((ay <= yc) !== (by <= yc)) xs.push(r[k] + (yc - ay) / (by - ay) * (r[k2] - r[k]));
        }
      }
      if (xs.length < 2) continue;
      xs.sort(function (p, q) { return p - q; });
      for (i = 0; i + 1 < xs.length; i += 2) {
        var c0 = Math.max(0, Math.ceil(xs[i] - 0.5)), c1 = Math.min(W - 1, Math.floor(xs[i + 1] - 0.5));
        for (var c = c0; c <= c1; c++) paint(row * W + c);
      }
    }
  }
  // A thick polyline (grid units): every cell whose centre lies within half the width of it.
  // At least 0.75 of a cell, so the cells it covers always touch by an edge and no diagonal
  // move can slip between two of them.
  function strokeRing(W, H, r, halfW, closed, paint) {
    var hw = Math.max(0.75, halfW), n = r.length / 2, segs = closed ? n : n - 1;
    for (var s = 0; s < segs; s++) {
      var ax = r[2 * s], ay = r[2 * s + 1], bx = r[2 * ((s + 1) % n)], by = r[2 * ((s + 1) % n) + 1];
      var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      var c0 = Math.max(0, Math.floor(Math.min(ax, bx) - hw)), c1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + hw));
      var r0 = Math.max(0, Math.floor(Math.min(ay, by) - hw)), r1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + hw));
      if (c0 > c1 || r0 > r1) continue;
      for (var row = r0; row <= r1; row++) for (var c = c0; c <= c1; c++) {
        var px = c + 0.5 - ax, py = row + 0.5 - ay;
        var t = L2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / L2)) : 0;
        var ex = px - t * dx, ey = py - t * dy;
        if (ex * ex + ey * ey <= hw * hw) paint(row * W + c);
      }
    }
  }

  /* ── Rasterise ─────────────────────────────────────────────────────────────
     Three layers of one byte a cell: area (the highest-ranked area type over the cell's
     centre, open land where none), line (the last linear feature drawn over it, 255 for
     none) and building (1 where a building stands on the cell). The costs, and the clearance
     kept round each land type, come later (costs()), so a change of price or clearance reuses
     the layers. opts.clearance is read no more: buildings get their clearance as every land
     type does. */
  function rasterise(g, data, opts, onProgress) {
    opts = opts || {};
    var feats = data.f || [], bpts = data.b || [];
    var P = g.cor.P, W = g.W, H = g.H, cell = g.cell;
    var area = new Uint8Array(g.N), line = new Uint8Array(g.N).fill(255), bld = new Uint8Array(g.N);
    var rankOf = new Int16Array(LAND.length); LAND.forEach(function (t) { rankOf[t.id] = t.rank; });
    var areaRank = new Int8Array(g.N);         // the rank painted so far (open land is 0)
    // Project once to grid units (cell centres at integer + 0.5).
    function toGrid(r) {
      var out = new Float64Array(r.length);
      for (var i = 0; i < r.length; i += 2) {
        var p = P.fwd(r[i + 1], r[i]);
        out[i] = (p[0] - g.x0) / cell; out[i + 1] = (p[1] - g.y0) / cell;
      }
      return out;
    }
    function fill(rings, paint) { scanFill(W, H, rings, paint); }
    function stroke(r, halfW, closed, paint) { strokeRing(W, H, r, halfW, closed, paint); }
    var gx0 = -2, gy0 = -2, gx1 = W + 2, gy1 = H + 2;
    function outside(r) {
      var a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
      for (var i = 0; i < r.length; i += 2) { if (r[i] < a) a = r[i]; if (r[i] > b) b = r[i]; if (r[i + 1] < c) c = r[i + 1]; if (r[i + 1] > d) d = r[i + 1]; }
      return b < gx0 || a > gx1 || d < gy0 || c > gy1;
    }
    // Areas by rank, then lines by rank, then buildings, so the order of the data never matters.
    var order = feats.map(function (f, i) { return i; }).filter(function (i) { return BY_KEY[feats[i][0]]; });
    var kindRank = function (f) { var t = BY_KEY[f[0]]; return (t.kind === 'area' ? 0 : t.kind === 'line' ? 100 : 200) + t.rank; };
    order.sort(function (i, j) { return kindRank(feats[i]) - kindRank(feats[j]) || i - j; });
    var total = order.length, step = Math.max(1, Math.floor(total / 50));
    for (var oi = 0; oi < total; oi++) {
      var f = feats[order[oi]], t = BY_KEY[f[0]], id = t.id, rk = t.rank;
      var rings = f[2].map(toGrid).filter(function (r) { return r.length >= 4 && !outside(r); });
      if (rings.length) {
        if (t.kind === 'area') {
          fill(rings, function (i) { if (rk >= areaRank[i]) { area[i] = id; areaRank[i] = rk; } });
        } else if (t.kind === 'line') {
          var hw = (f[1] || 10) / 2 / cell;
          rings.forEach(function (r) { stroke(r, hw, false, function (i) { line[i] = id; }); });
        } else {
          fill(rings, function (i) { bld[i] = 1; });
          rings.forEach(function (r) { stroke(r, 0.5, true, function (i) { bld[i] = 1; }); });
        }
      }
      if (onProgress && (oi % step === 0)) onProgress(0.8 * oi / total);
    }
    // Buildings: a disc of the building's radius round its middle.
    var nb = bpts.length / 3, bstep = Math.max(1, Math.floor(nb / 20));
    for (var bi = 0; bi < nb; bi++) {
      var bp = P.fwd(bpts[3 * bi + 1], bpts[3 * bi]);
      var bx = (bp[0] - g.x0) / cell, by = (bp[1] - g.y0) / cell, br = Math.max(0.5, bpts[3 * bi + 2] / cell);
      if (bx < -br || by < -br || bx > W + br || by > H + br) continue;
      var bc0 = Math.max(0, Math.floor(bx - br)), bc1 = Math.min(W - 1, Math.floor(bx + br));
      var br0 = Math.max(0, Math.floor(by - br)), br1 = Math.min(H - 1, Math.floor(by + br));
      var hit = false;
      for (var rr = br0; rr <= br1; rr++) for (var cc = bc0; cc <= bc1; cc++) {
        var ddx = cc + 0.5 - bx, ddy = rr + 0.5 - by;
        if (ddx * ddx + ddy * ddy <= br * br) { bld[rr * W + cc] = 1; hit = true; }
      }
      // A building smaller than a cell still marks the cell it stands in.
      if (!hit && bx >= 0 && by >= 0 && bx < W && by < H) bld[Math.floor(by) * W + Math.floor(bx)] = 1;
      if (onProgress && bi % bstep === 0) onProgress(0.8 + 0.15 * bi / nb);
    }
    // The corridor: cells whose centre is more than the buffer from the straight line are out.
    var inside = new Uint8Array(g.N), cor = g.cor;
    var ax = cor.a[0], ay = cor.a[1], dx = cor.b[0] - ax, dy = cor.b[1] - ay, L2 = dx * dx + dy * dy, B2 = cor.buffer * cor.buffer;
    for (var row = 0; row < H; row++) for (var c = 0; c < W; c++) {
      var px = g.x0 + (c + 0.5) * cell - ax, py = g.y0 + (row + 0.5) * cell - ay;
      var tt = L2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / L2)) : 0;
      var ex = px - tt * dx, ey = py - tt * dy;
      if (ex * ex + ey * ey <= B2) inside[row * W + c] = 1;
    }
    if (onProgress) onProgress(1);
    return { area: area, line: line, bld: bld, inside: inside };
  }

  /* ── The reader's own land types ───────────────────────────────────────────
     custom: [{ name, factor, price, avoid, polys: [[[lat, lon], ...], ...] }], in the page's
     order. Custom type j is type LAND.length + j. Each polygon takes every cell whose centre
     it holds and every cell its outline passes through, so an area narrower than a cell, or a
     thin strip, still stands in the way. Where two of the reader's types overlap, the later
     one wins. Returns a layer of one byte a cell (255 where no area is drawn), or null when
     nothing drawn reaches the grid. */
  var MAX_CUSTOM = 20, MAX_CUSTOM_CORNERS = 400;
  function paintCustom(g, custom) {
    if (!custom || !custom.length) return null;
    var P = g.cor.P, W = g.W, H = g.H, cell = g.cell, out = null;
    custom.slice(0, MAX_CUSTOM).forEach(function (c, j) {
      var id = LAND.length + j;
      ((c && c.polys) || []).forEach(function (poly) {
        if (!Array.isArray(poly) || poly.length < 3) return;
        var r = new Float64Array(2 * Math.min(poly.length, MAX_CUSTOM_CORNERS)), ok = true;
        for (var k = 0; k < r.length / 2; k++) {
          var q = poly[k];
          if (!q || !isFinite(+q[0]) || !isFinite(+q[1])) { ok = false; break; }
          var xy = P.fwd(+q[0], +q[1]);
          r[2 * k] = (xy[0] - g.x0) / cell; r[2 * k + 1] = (xy[1] - g.y0) / cell;
        }
        if (!ok) return;
        var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (k = 0; k < r.length; k += 2) { x0 = Math.min(x0, r[k]); x1 = Math.max(x1, r[k]); y0 = Math.min(y0, r[k + 1]); y1 = Math.max(y1, r[k + 1]); }
        if (x1 < -1 || y1 < -1 || x0 > W + 1 || y0 > H + 1) return;
        if (!out) out = new Uint8Array(g.N).fill(255);
        var paint = function (i) { out[i] = id; };
        scanFill(W, H, [r], paint);
        strokeRing(W, H, r, 0.5, true, paint);
      });
    });
    return out;
  }

  /* ── Costs ─────────────────────────────────────────────────────────────────
     land: { key: { factor, price, avoid } } (missing keys take LAND's defaults),
     buildCost: construction a metre of line, row: easement width in metres.
     A cell's type: a building over everything; else a line over an area,
     unless the area is avoided (a road through a town does not open the town); else the area.
     Then each avoided type's clearance reaches past its edge over cheaper land (clearZones).
     Returns the type of each cell (Uint8), its cost a metre (Float32, Infinity outside the
     corridor) and what it is penalised for (pen: 0 nothing, 1 avoided land, 2 too steep).

     Avoid is a soft rule. A metre of avoided land (or of ground over Too steep) costs its own
     construction and easement plus AVOID_PENALTY, one figure in every currency. 10^15 a metre
     is some 25,000 times the dearest metre of line in rials (a 765 kV line at factor 2.5 on
     mountainous ground, at 1.5 million rials to the dollar, is about 4 x 10^10), so no detour
     a corridor allows costs as much as a metre across avoided land: the route crosses it only
     where nothing goes round, at the shortest place. The penalty steers the search only: the
     route's cost is what the line costs to build (measure() leaves the penalty out), and the
     crossing is marked on the map. */
  var AVOID_PENALTY = 1e15;
  // custom (optional): the reader's own land types (paintCustom), each a row after LAND's,
  // with its name, its colour (col) and custom: true.
  // Each row's clear is its clearance in metres (0 to MAX_CLEAR, 0 when left out): land.<key>.clear,
  // a custom type's clear, and for buildings the run's clearance (bldClear, the field it always had).
  var MAX_CLEAR = 1000;
  function clearOf(v) { var x = +v; return isFinite(x) && x > 0 ? Math.min(MAX_CLEAR, x) : 0; }
  function landTable(land, buildCost, row, custom, bldClear) {
    var one = function (key, u, d) {
      var factor = isFinite(+u.factor) ? Math.max(0, +u.factor) : d.factor;
      var price = isFinite(+u.price) ? Math.max(0, +u.price) : d.price;
      var avoid = typeof u.avoid === 'boolean' ? u.avoid : d.avoid;
      var build = buildCost * factor, landM = price * row, open = build + landM, pen = avoid ? AVOID_PENALTY : 0;
      return { key: key, factor: factor, price: price, avoid: avoid, build: build, land: landM, open: open, pen: pen, perM: open + pen,
               clear: clearOf(key === 'building' && bldClear != null ? bldClear : u.clear) };
    };
    var out = LAND.map(function (t) { return one(t.key, (land && land[t.key]) || {}, t); });
    (custom || []).slice(0, MAX_CUSTOM).forEach(function (c, j) {
      var r = one('custom' + j, c || {}, { factor: 1, price: 0, avoid: false });
      r.custom = true; r.name = String((c && c.name) || 'Custom land ' + (j + 1)).slice(0, 60); r.col = (c && c.col) | 0;
      out.push(r);
    });
    return out;
  }
  // terr (optional): { slope: Float32Array (rise over run, each cell), classes, max } from
  // terrainOpts(): the construction part of a cell's cost is multiplied by the factor of its
  // terrain class (flat ground is 1), and a cell steeper than max (rise over run, 0 for no
  // limit) is avoided. Lakes and rivers keep no slope: the line spans them.
  // cust (optional): the reader's own areas (paintCustom), over every other land type, line
  // and building.
  // g (optional): the grid ({ W, H, cell }); without it no clearance is kept (see clearZones).
  function costs(layers, table, terr, cust, g) {
    var N = layers.area.length, type = new Uint8Array(N), cost = new Float32Array(N), pen = new Uint8Array(N);
    var slope = terr && terr.slope, max = slope ? terr.max : 0, cls = slope ? terr.classes : null;
    var mult = slope ? new Float32Array(N) : null, steep = slope ? new Uint8Array(N) : null;
    var minCost = Infinity, i;
    for (i = 0; i < N; i++) {
      var a = layers.area[i], l = layers.line[i], ty;
      if (cust && cust[i] !== 255) ty = cust[i];
      else if (layers.bld[i]) ty = BLD_ID;
      else if (l !== 255 && !table[a].avoid) ty = l;
      else ty = a;
      type[i] = ty;
    }
    if (g) clearZones(g, type, table);
    for (i = 0; i < N; i++) {
      var ty = type[i];
      var t = table[ty], c, m = 1;
      if (slope) {
        var sl = NO_SLOPE[ty] ? 0 : slope[i];
        for (var q = 0; q < cls.length; q++) if (sl >= cls[q].from) m = cls[q].factor;
        mult[i] = m;
        if (max > 0 && sl > max) steep[i] = 1;
      }
      if (!layers.inside[i]) c = Infinity;
      else {
        c = slope ? t.build * m + t.land : t.open;
        if (t.avoid) pen[i] = 1; else if (steep && steep[i]) pen[i] = 2;
        if (pen[i]) c += AVOID_PENALTY;
      }
      cost[i] = c;
      if (c < minCost) minCost = c;
    }
    return { type: type, cost: cost, pen: pen, minCost: minCost, table: table, mult: mult, steep: steep, slope: slope || null, classes: cls };
  }

  /* ── Clearance ─────────────────────────────────────────────────────────────
     A margin round avoided land: an avoided land type with a clearance (table[t].clear, metres)
     reaches that far past its edge as the
     map shows it: a cell whose centre is within clear of the edge of that type's cells (as
     near as the cells can say: see D below) counts as that land, so it is avoided too. Land
     that is not avoided keeps no clearance (its clear is read and ignored). A zone takes the
     place only of cheaper land (by table's perM, the penalty of avoided land included), so it
     never opens other avoided land, and where the zones of two types meet the dearer one holds. Distances are measured from the land as the cell types say before any
     clearance (type, changed in place), so one zone never grows another. A clearance under half
     a cell keeps nothing: the first pass of a long line, on its coarse cells, ignores small ones. */
  function clearZones(g, type, table) {
    var W = g.W, H = g.H, N = W * H, cell = g.cell, base = null, dist = null;
    var present = new Uint8Array(table.length), i, k;
    for (i = 0; i < N; i++) present[type[i]] = 1;
    var todo = [];
    for (k = 0; k < table.length; k++) {
      // The edge of land lies up to a cell past the centres of its outermost cells: half a
      // cell more errs on the side of the clearance, never short of it.
      var D = table[k].clear / cell + 0.5;
      if (present[k] && table[k].avoid && table[k].clear > 0 && D >= 1) todo.push({ t: k, D: D });
    }
    if (!todo.length) return;
    base = type.slice();
    todo.forEach(function (z) {
      var t = z.t, D = z.D, R = Math.ceil(D), perM = table[t].perM;
      // The box of this type's cells, grown by the clearance: the distances are worked out there only.
      var c0 = W, c1 = -1, r0 = H, r1 = -1, r, c;
      for (r = 0; r < H; r++) {
        var o = r * W;
        for (c = 0; c < W; c++) if (base[o + c] === t) { if (c < c0) c0 = c; if (c > c1) c1 = c; if (r < r0) r0 = r; if (r > r1) r1 = r; }
      }
      c0 = Math.max(0, c0 - R); c1 = Math.min(W - 1, c1 + R); r0 = Math.max(0, r0 - R); r1 = Math.min(H - 1, r1 + R);
      var bw = c1 - c0 + 1, bh = r1 - r0 + 1, n = bw * bh;
      if (!dist || dist.length < n) dist = new Float64Array(n);
      for (r = 0; r < bh; r++) for (c = 0; c < bw; c++) dist[r * bw + c] = base[(r + r0) * W + c + c0] === t ? 0 : 1e20;
      edt2(dist, bw, bh);
      var D2 = D * D;
      for (r = 0; r < bh; r++) for (c = 0; c < bw; c++) {
        var d2 = dist[r * bw + c];
        if (d2 === 0 || d2 > D2) continue;
        var ii = (r + r0) * W + c + c0;
        if (perM > table[type[ii]].perM) type[ii] = t;
      }
    });
  }
  // The squared Euclidean distance transform of a w x h block, in place (Felzenszwalb and
  // Huttenlocher): 0 at the sources, a large number elsewhere, in cells squared.
  var edtBuf = null;
  function edt2(f, w, h) {
    var n = Math.max(w, h);
    if (!edtBuf || edtBuf.d.length < n) edtBuf = { d: new Float64Array(n), g: new Float64Array(n), v: new Int32Array(n), z: new Float64Array(n + 1) };
    var B = edtBuf, x, y;
    for (x = 0; x < w; x++) {
      for (y = 0; y < h; y++) B.g[y] = f[y * w + x];
      edt1(B, h);
      for (y = 0; y < h; y++) f[y * w + x] = B.d[y];
    }
    for (y = 0; y < h; y++) {
      var o = y * w;
      for (x = 0; x < w; x++) B.g[x] = f[o + x];
      edt1(B, w);
      for (x = 0; x < w; x++) f[o + x] = B.d[x];
    }
  }
  function edt1(B, n) {
    var g = B.g, d = B.d, v = B.v, z = B.z, k = 0, q, s;
    v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (q = 1; q < n; q++) {
      s = ((g[q] + q * q) - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = ((g[q] + q * q) - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0;
    for (q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + g[v[k]]; }
  }

  /* ── The ground: elevation and slope ───────────────────────────────────────
     Elevation comes as Web Mercator tiles of 256 x 256 pixels in Mapzen's Terrarium encoding
     (AWS Terrain Tiles: elevation = R x 256 + G + B / 256 - 32768 metres), or, for a Quick
     Start, the same pixels baked into qs/<key>-dem.bin. A mosaic is one block of them:
     { z, x0, y0, w, h, data } with x0, y0 the global pixel of its first pixel.
     A cell's slope is the steepness of the ground under its centre in any direction: the
     elevation gradient by central differences one pixel either side (bilinear), the way a
     GIS slope map reads it. An overhead line spans a gully, so what costs is a tower and
     its access road on steep ground, not the rise along the route. */
  var DEM_ZMIN = 5, DEM_ZMAX = 12, EARTH_C = 40075016.686;
  var NO_SLOPE = LAND.map(function (t) { return t.key === 'water' || t.key === 'river'; });
  var DEM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
  function lonPx(lon, z) { return (lon + 180) / 360 * 256 * Math.pow(2, z); }
  function latPx(lat, z) {
    var s = Math.sin(Math.max(-85.05, Math.min(85.05, lat)) * Math.PI / 180);
    return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * Math.pow(2, z);
  }
  function pixelM(lat, z) { return EARTH_C * Math.cos(lat * Math.PI / 180) / (256 * Math.pow(2, z)); }
  // The zoom whose pixel is about a grid cell (no finer than z12, about 30 m, SRTM's own).
  function demZoom(lat, cell) {
    var z = Math.floor(Math.log(EARTH_C * Math.cos(lat * Math.PI / 180) / (256 * Math.max(1, cell))) / Math.LN2);
    return Math.max(DEM_ZMIN, Math.min(DEM_ZMAX, z));
  }
  // The tiles [x, y] that cover a box [s, w, n, e] (with a pixel to spare for the gradient).
  function demTiles(bbox, z) {
    var n = Math.pow(2, z), out = [];
    var x0 = Math.floor((lonPx(bbox[1], z) - 2) / 256), x1 = Math.floor((lonPx(bbox[3], z) + 2) / 256);
    var y0 = Math.max(0, Math.floor((latPx(bbox[2], z) - 2) / 256)), y1 = Math.min(n - 1, Math.floor((latPx(bbox[0], z) + 2) / 256));
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) out.push([((x % n) + n) % n, y]);
    return out;
  }
  // RGBA bytes of a Terrarium tile to metres.
  function terrarium(px) {
    var n = px.length / 4, out = new Float32Array(n);
    for (var i = 0; i < n; i++) out[i] = px[4 * i] * 256 + px[4 * i + 1] + px[4 * i + 2] / 256 - 32768;
    return out;
  }
  // The mosaic for a box: src is a mosaic already (used as it is) or { z, tiles: { 'x/y':
  // Float32Array } }. A pixel with no tile is NaN.
  function demMosaic(src, bbox) {
    if (!src) return null;
    if (src.data) return src;
    var z = src.z, x0 = Math.floor(lonPx(bbox[1], z)) - 2, x1 = Math.ceil(lonPx(bbox[3], z)) + 2;
    var y0 = Math.floor(latPx(bbox[2], z)) - 2, y1 = Math.ceil(latPx(bbox[0], z)) + 2;
    var w = x1 - x0, h = y1 - y0, data = new Float32Array(w * h).fill(NaN), n = Math.pow(2, z) * 256;
    for (var r = 0; r < h; r++) {
      var py = y0 + r;
      if (py < 0 || py >= n) continue;
      var ty = Math.floor(py / 256), oy = py - ty * 256;
      for (var c = 0; c < w; c++) {
        var px = ((x0 + c) % n + n) % n, tx = Math.floor(px / 256), t = src.tiles[tx + '/' + ty];
        if (t) data[r * w + c] = t[oy * 256 + (px - tx * 256)];
      }
    }
    return { z: z, x0: x0, y0: y0, w: w, h: h, data: data };
  }
  // Elevation at a global pixel position (bilinear between pixel centres), NaN where unknown.
  function demAt(d, fx, fy) {
    fx -= d.x0 + 0.5; fy -= d.y0 + 0.5;
    var i = Math.floor(fx), j = Math.floor(fy);
    if (i < 0 || j < 0 || i + 1 >= d.w || j + 1 >= d.h) return NaN;
    var u = fx - i, v = fy - j, k = j * d.w + i, D = d.data;
    return (D[k] * (1 - u) + D[k + 1] * u) * (1 - v) + (D[k + d.w] * (1 - u) + D[k + d.w + 1] * u) * v;
  }
  function elevation(d, lat, lon) { return demAt(d, lonPx(lon, d.z), latPx(lat, d.z)); }
  // The slope (rise over run) under each cell's centre inside the corridor; 0 where unknown.
  function cellSlopes(g, d, inside) {
    var out = new Float32Array(g.N), P = g.cor.P, z = d.z, missing = 0, STEP = 32;
    // The cell's place on the elevation grid is exact every STEP cells along a row and linear
    // between: over 32 cells the projection bends by far less than a millimetre.
    function at(r, c) {
      var ll = P.inv(g.x0 + (c + 0.5) * g.cell, g.y0 + (r + 0.5) * g.cell);
      return [lonPx(ll[1], z), latPx(ll[0], z), 2 * pixelM(ll[0], z)];
    }
    for (var r = 0; r < g.H; r++) {
      var row = r * g.W, c0 = 0;
      while (c0 < g.W) {
        var c1 = Math.min(g.W - 1, c0 + STEP), any = false, c;
        for (c = c0; c <= c1; c++) if (!inside || inside[row + c]) { any = true; break; }
        if (any) {
          var A = at(r, c0), B = c1 > c0 ? at(r, c1) : A, n = Math.max(1, c1 - c0);
          for (c = c0; c <= c1; c++) {
            var i = row + c;
            if (inside && !inside[i]) continue;
            var f = (c - c0) / n, fx = A[0] + f * (B[0] - A[0]), fy = A[1] + f * (B[1] - A[1]), m2 = A[2] + f * (B[2] - A[2]);
            var gx = (demAt(d, fx + 1, fy) - demAt(d, fx - 1, fy)) / m2, gy = (demAt(d, fx, fy + 1) - demAt(d, fx, fy - 1)) / m2;
            var sl = Math.sqrt(gx * gx + gy * gy);
            if (sl === sl) out[i] = sl; else missing++;
          }
        }
        c0 = c1 + 1;
      }
    }
    out.missing = missing;
    return out;
  }
  // A baked mosaic (qs/<key>-dem.bin): 8 Int32 (TDEM, version, z, x0, y0, w, h, base in
  // decimetres), then w x h Uint16 decimetres above the base, little-endian; 65535 unknown.
  function decodeDem(buf) {
    var dv = new DataView(buf.buffer ? buf.buffer : buf, buf.byteOffset || 0, buf.byteLength);
    if (dv.getInt32(0, true) !== 0x4d454454) throw new Error('not a TDEM file');
    var z = dv.getInt32(8, true), x0 = dv.getInt32(12, true), y0 = dv.getInt32(16, true), w = dv.getInt32(20, true), h = dv.getInt32(24, true), base = dv.getInt32(28, true);
    var data = new Float32Array(w * h);
    for (var i = 0; i < w * h; i++) { var v = dv.getUint16(32 + 2 * i, true); data[i] = v === 65535 ? NaN : (base + v) / 10; }
    return { z: z, x0: x0, y0: y0, w: w, h: h, data: data };
  }
  function encodeDem(d) {
    var base = Infinity, i;
    for (i = 0; i < d.data.length; i++) if (d.data[i] === d.data[i]) base = Math.min(base, Math.floor(d.data[i] * 10));
    if (!isFinite(base)) base = 0;
    var buf = new ArrayBuffer(32 + 2 * d.w * d.h), dv = new DataView(buf);
    [0x4d454454, 1, d.z, d.x0, d.y0, d.w, d.h, base].forEach(function (v, k) { dv.setInt32(4 * k, v, true); });
    for (i = 0; i < d.w * d.h; i++) {
      var e = d.data[i];
      dv.setUint16(32 + 2 * i, e === e ? Math.max(0, Math.min(65534, Math.round(e * 10) - base)) : 65535, true);
    }
    return new Uint8Array(buf);
  }
  // Elevation along a line (lat/lon points): every vertex, and a profile of about n samples.
  function profile(d, line, n) {
    var seg = [], total = 0, k;
    for (k = 1; k < line.length; k++) { var L = haversine(line[k - 1], line[k]); seg.push(L); total += L; }
    var vz = line.map(function (q) { var e = elevation(d, q[0], q[1]); return e === e ? Math.round(e * 10) / 10 : null; });
    var dist = [], z = [], step = total / Math.max(1, n), at = 0, si = 0, acc = 0;
    for (var s = 0; s <= n; s++) {
      var want = Math.min(total, s * step);
      while (si < seg.length - 1 && acc + seg[si] < want) { acc += seg[si]; si++; }
      var f = seg[si] ? (want - acc) / seg[si] : 0, a = line[si], b = line[si + 1] || a;
      var e = elevation(d, a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]));
      dist.push(Math.round(want)); z.push(e === e ? Math.round(e * 10) / 10 : null);
    }
    var lo = Infinity, hi = -Infinity, climb = 0, prev = null;
    z.forEach(function (e) { if (e == null) return; lo = Math.min(lo, e); hi = Math.max(hi, e); if (prev != null && e > prev) climb += e - prev; prev = e; });
    return { vertexZ: vz, d: dist, z: z, min: isFinite(lo) ? lo : null, max: isFinite(hi) ? hi : null, climb: climb };
  }
  /* Terrain classes, the way transmission cost guides price the ground: flat, rolling, hilly
     and mountainous by the slope of the ground, each with a factor on construction. A class
     runs from its own slope (percent, rise over run) to the next class's; flat ground, below
     rolling, is 1. key names the fields (slope<Key>, factor<Key>): never change one. The
     defaults are placeholders for the reader to set, in the range of ESMAP's 1.2 for difficult
     and 1.5 for mountainous ground. */
  var TERRAIN = [
    { key: 'Rolling',  name: 'Rolling',     from: 8,  factor: 1.2 },
    { key: 'Hilly',    name: 'Hilly',       from: 15, factor: 1.35 },
    { key: 'Mountain', name: 'Mountainous', from: 25, factor: 1.5 }
  ];
  var SLOPE_MAX = 40;
  // The terrain for a run, or null for flat ground: p.slope ('on' or 'off'), p.slope<Key> and
  // p.factor<Key> for each class (missing ones take the defaults), p.maxSlope (percent, 0 for
  // no limit). A class that starts below the one before starts where it does, so the one
  // before has no width and the later class wins, as the page's From and Up to columns show.
  function terrainOpts(p) {
    if (p.slope === 'off') return null;
    function num(v, d) { var x = parseFloat(v); return isFinite(x) ? Math.max(0, x) : d; }
    var classes = [], last = 0;
    TERRAIN.forEach(function (t) {
      var from = Math.max(last, num(p['slope' + t.key], t.from)), f = num(p['factor' + t.key], t.factor);
      // from is a 32-bit float, as the slopes are, so a cell at exactly 8% is rolling.
      classes.push({ key: t.key, from: Math.fround(from / 100), pct: from, factor: f });
      last = from;
    });
    return { classes: classes, max: num(p.maxSlope, 0) / 100 };
  }

  /* A line has to reach its substation, and substations stand among buildings and in
     industrial land. Within TERMINAL metres of the start and of the finish, avoided land is
     crossed at its own cost, without the penalty (as if it were not avoided), and so is a
     cell no line may cross (the first pass's sea); the corridor's edge still holds. */
  var TERMINAL = 300;
  function openEnds(g, cst, layers, table, ends, radius) {
    var rc = radius / g.cell;
    ends.forEach(function (e) {
      var cx = (e[0] - g.x0) / g.cell, cy = (e[1] - g.y0) / g.cell;
      for (var r = Math.max(0, Math.floor(cy - rc)); r <= Math.min(g.H - 1, Math.ceil(cy + rc)); r++)
        for (var c = Math.max(0, Math.floor(cx - rc)); c <= Math.min(g.W - 1, Math.ceil(cx + rc)); c++) {
          var dx = c + 0.5 - cx, dy = r + 0.5 - cy, i = r * g.W + c;
          if (dx * dx + dy * dy > rc * rc || !layers.inside[i] || (cst.cost[i] !== Infinity && !cst.pen[i])) continue;
          var t = table[cst.type[i]];
          cst.cost[i] = cst.mult ? t.build * cst.mult[i] + t.land : t.open;
          cst.pen[i] = 0;
        }
    });
  }

  /* ── The neighbourhood ─────────────────────────────────────────────────────
     pyorps's R_k: R0 the 4 edge moves, R1 adds the 4 diagonals, and R_k adds every (x, y)
     on the square ring max(|x|,|y|) = k with x, y both non-zero and no smaller step in the
     same direction. R1 = 8 moves, R2 = 16, R3 = 32. Each move lists the cells its straight
     segment passes through between its two ends (pyorps's intermediate cells). */
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a; }
  function moves(k) {
    var out = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    for (var r = 1; r <= k; r++) {
      for (var x = -r; x <= r; x++) for (var y = -r; y <= r; y++) {
        if (Math.max(Math.abs(x), Math.abs(y)) !== r || x === 0 || y === 0) continue;
        if (gcd(x, y) !== 1) continue;
        out.push([x, y]);
      }
    }
    return out.map(function (m) {
      var dx = m[0], dy = m[1], seen = {}, mid = [];
      var n = 64 * Math.max(Math.abs(dx), Math.abs(dy));
      for (var s = 1; s < n; s++) {
        // Sampled between the steps, so never on a cell corner: a segment that only touches a
        // corner has no length in those cells and leaves them out, the same in every direction.
        var t = (s + 0.5) / n, px = Math.round(t * dx), py = Math.round(t * dy);
        if ((px === 0 && py === 0) || (px === dx && py === dy)) continue;
        var key = px + ',' + py;
        if (!seen[key]) { seen[key] = 1; mid.push([px, py]); }
      }
      return { dx: dx, dy: dy, len: Math.hypot(dx, dy), mid: mid };
    });
  }

  /* ── The search: A* on the cell graph ──────────────────────────────────────
     The heuristic is the cheapest cell's cost times the straight distance left. No move is
     cheaper than that, so the first time the finish is taken off the heap its cost is the
     least cost (the same answer Dijkstra gives, after exploring fewer cells).
     onProgress(explored, reach, mask) runs every `every` cells: reach is how far, from 0
     to 1, the search front has come toward the finish. */
  function search(g, cost, minCost, s, t, k, onProgress, every) {
    var W = g.W, H = g.H, N = g.N, cell = g.cell;
    var mv = moves(k), M = mv.length;
    var mdx = new Int32Array(M), mdy = new Int32Array(M), mlen = new Float64Array(M), moff = new Int32Array(M);
    var midStart = new Int32Array(M + 1), midDx = [], midDy = [];
    for (var m = 0; m < M; m++) {
      mdx[m] = mv[m].dx; mdy[m] = mv[m].dy; mlen[m] = mv[m].len * cell; moff[m] = mv[m].dy * W + mv[m].dx;
      midStart[m] = midDx.length;
      mv[m].mid.forEach(function (p) { midDx.push(p[0]); midDy.push(p[1]); });
    }
    midStart[M] = midDx.length;
    var MIDX = Int32Array.from(midDx), MIDY = Int32Array.from(midDy);
    var dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    var tc = t % W, tr = (t - tc) / W;
    // Where some land costs nothing (every price at 0), paths of different lengths tie and the
    // heap would return whichever wander it meets first. TIE, a millionth of a cost unit a metre
    // on every step, then breaks the tie toward the shorter path. Where every cell costs
    // something, a longer path already costs more and TIE stays 0.
    var TIE = isFinite(minCost) && minCost > 0 ? 0 : 1e-6, hk = isFinite(minCost) && minCost >= 0 ? (minCost + TIE) * cell : 0;
    function h(i) { var c = i % W, r = (i - c) / W; return hk * Math.hypot(c - tc, r - tr); }
    // A binary heap of (f, cell), grown as needed; stale entries are skipped when popped.
    var cap = 1 << 16, hf = new Float64Array(cap), hi = new Int32Array(cap), hn = 0;
    function push(f, i) {
      if (hn === cap) { cap *= 2; var nf = new Float64Array(cap); nf.set(hf); hf = nf; var ni = new Int32Array(cap); ni.set(hi); hi = ni; }
      var j = hn++;
      while (j > 0) { var p = (j - 1) >> 1; if (hf[p] <= f) break; hf[j] = hf[p]; hi[j] = hi[p]; j = p; }
      hf[j] = f; hi[j] = i;
    }
    function pop() {
      var top = hi[0], lf = hf[--hn], li = hi[hn], j = 0;
      for (;;) {
        var c = 2 * j + 1; if (c >= hn) break;
        if (c + 1 < hn && hf[c + 1] < hf[c]) c++;
        if (hf[c] >= lf) break;
        hf[j] = hf[c]; hi[j] = hi[c]; j = c;
      }
      hf[j] = lf; hi[j] = li;
      return top;
    }
    if (!isFinite(cost[s]) || !isFinite(cost[t])) return { found: false, reason: !isFinite(cost[s]) ? 'start' : 'finish', explored: 0 };
    dist[s] = 0; push(h(s), s);
    var explored = 0, h0 = Math.max(1e-9, Math.hypot(s % W - tc, (s - s % W) / W - tr)), best = h0;
    every = every || 200000;
    while (hn > 0) {
      var u = pop();
      if (done[u]) continue;
      done[u] = 1; explored++;
      if (u === t) break;
      var uc = u % W, ur = (u - uc) / W, du = dist[u], cu = cost[u];
      var dd = Math.hypot(uc - tc, ur - tr); if (dd < best) best = dd;
      if (onProgress && explored % every === 0) onProgress(explored, 1 - best / h0, done);
      for (m = 0; m < M; m++) {
        var vc = uc + mdx[m], vr = ur + mdy[m];
        if (vc < 0 || vr < 0 || vc >= W || vr >= H) continue;
        var v = u + moff[m];
        if (done[v]) continue;
        var cv = cost[v];
        if (cv === Infinity) continue;
        var sum = 0.5 * (cu + cv), n = 1, blocked = false;
        for (var q = midStart[m]; q < midStart[m + 1]; q++) {
          var cc = cost[u + MIDY[q] * W + MIDX[q]];
          if (cc === Infinity) { blocked = true; break; }
          sum += cc; n++;
        }
        if (blocked) continue;
        var nd = du + mlen[m] * (sum / n + TIE);
        if (nd < dist[v]) { dist[v] = nd; prev[v] = u; push(nd + h(v), v); }
      }
    }
    if (!done[t]) return { found: false, reason: 'blocked', explored: explored, done: done };
    var path = [];
    for (var at = t; at !== -1; at = prev[at]) path.push(at);
    path.reverse();
    return { found: true, path: path, cost: dist[t], explored: explored, done: done, dist: dist };
  }

  /* ── Measure a polyline (plane metres) on the cost grid ────────────────────
     Sampled every quarter of a cell: the length in each land type, the cost, and the length
     through cells outside the corridor (blocked) and through penalised cells (avoided).
     With the cost table, each sample's cost is built from its parts, so the parts add up to
     the cost: construction on flat ground (build), the slope's extra construction (slope),
     the easement (land) and the penalty for avoided land or too-steep ground (pen), each by
     land type (byBuild, bySlope, byLand, byPen) and the slope's extra by terrain class
     (byClassSlope). The cost is what the line costs to build: construction and easement, not the
     penalty, which only steers the search (penalty, byPen, for choosing between tries).
     hits: points on avoided land (not too-steep ground), two cells apart or more (at most 400 of
     them), for the first pass to learn from. runs: the stretches of the line on penalised
     cells, each a polyline in plane metres, for the map. */
  function measure(g, cst, pts) {
    var NL = cst.table ? cst.table.length : LAND.length, byType = new Float64Array(NL), costSum = 0, blocked = 0, length = 0, W = g.W, H = g.H;
    var byCost = new Float64Array(NL), byBuild = new Float64Array(NL), bySlope = new Float64Array(NL), byLand = new Float64Array(NL), byPen = new Float64Array(NL);
    var maxSlope = 0, steep = 0, avoided = 0, hits = [], lastHit = -Infinity, hitStep = 2 * g.cell, runs = [], run = null;
    var table = cst.table, mult = cst.mult, slope = cst.slope, pen = cst.pen, cls = cst.classes;
    var byClass = cls ? new Float64Array(cls.length + 1) : null, byClassSlope = cls ? new Float64Array(cls.length + 1) : null;
    for (var i = 0; i + 1 < pts.length; i++) {
      var ax = pts[i][0], ay = pts[i][1], bx = pts[i + 1][0], by = pts[i + 1][1];
      var L = Math.hypot(bx - ax, by - ay);
      if (!L) continue;
      var n = Math.max(1, Math.ceil(L / (g.cell / 4))), dl = L / n;
      for (var s = 0; s < n; s++) {
        var f = (s + 0.5) / n, x = ax + f * (bx - ax), y = ay + f * (by - ay), along = length + f * L;
        var c = Math.floor((x - g.x0) / g.cell), r = Math.floor((y - g.y0) / g.cell);
        var onPen = c >= 0 && r >= 0 && c < W && r < H && pen && pen[r * W + c] && cst.cost[r * W + c] !== Infinity;
        if (onPen) {
          var e0 = [ax + s / n * (bx - ax), ay + s / n * (by - ay)], e1 = [ax + (s + 1) / n * (bx - ax), ay + (s + 1) / n * (by - ay)];
          if (!run) { run = [e0]; runs.push(run); }
          if (run.length > 1 && run.seg === i) run[run.length - 1] = e1; else run.push(e1);
          run.seg = i;
        } else run = null;
        if (c < 0 || r < 0 || c >= W || r >= H) { blocked += dl; continue; }
        var idx = r * W + c, cc = cst.cost[idx], ty = cst.type[idx], ci = 0;
        byType[ty] += dl;
        if (slope) {
          var sv = NO_SLOPE[ty] ? 0 : slope[idx];
          if (sv > maxSlope) maxSlope = sv;
          if (cst.steep[idx]) steep += dl;
          for (var q = 0; q < cls.length; q++) if (sv >= cls[q].from) ci = q + 1;
          byClass[ci] += dl;
        }
        if (cc === Infinity) { blocked += dl; continue; }
        var part;
        if (table) {
          var t = table[ty], m = mult ? mult[idx] : 1, pk = pen ? pen[idx] : 0;
          var b0 = t.build * dl, sx = t.build * (m - 1) * dl, ld = t.land * dl, pn = pk ? AVOID_PENALTY * dl : 0;
          byBuild[ty] += b0; bySlope[ty] += sx; byLand[ty] += ld; byPen[ty] += pn;
          if (byClassSlope) byClassSlope[ci] += sx;
          part = b0 + sx + ld;
          if (pk) {
            avoided += dl;
            if (pk === 1 && along - lastHit >= hitStep) {
              hits.push([x, y]); lastHit = along;
              // Past 400 points, every other one goes and the step doubles: a long crossing keeps points all along.
              if (hits.length >= 400) { hits = hits.filter(function (h, k) { return k % 2 === 0; }); hitStep *= 2; }
            }
          }
        } else part = (pen && pen[idx] ? cc - AVOID_PENALTY : cc) * dl;
        costSum += part; byCost[ty] += part;
      }
      length += L;
    }
    var sum = function (a) { var t = 0; for (var k = 0; k < a.length; k++) t += a[k]; return t; };
    var build = sum(byBuild), slopeX = sum(bySlope), land = sum(byLand), penalty = sum(byPen);
    return { length: length, cost: costSum, byType: byType, byCost: byCost, byBuild: byBuild, bySlope: bySlope, byLand: byLand, byPen: byPen,
             blocked: blocked, avoided: avoided, hits: hits, runs: runs.filter(function (q) { return q.length > 1; }),
             build: build + slopeX, slope: slopeX, land: land, penalty: penalty, maxSlope: maxSlope, steep: steep,
             byClass: byClass ? Array.prototype.slice.call(byClass) : null, byClassSlope: byClassSlope ? Array.prototype.slice.call(byClassSlope) : null };
  }
  // Whether a straight span touches a cell outside the corridor or a penalised one.
  function spanHits(g, cst, ax, ay, bx, by) {
    var L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / (g.cell / 4))), W = g.W, H = g.H;
    for (var s = 0; s < n; s++) {
      var f = (s + 0.5) / n, c = Math.floor((ax + f * (bx - ax) - g.x0) / g.cell), r = Math.floor((ay + f * (by - ay) - g.y0) / g.cell);
      if (c < 0 || r < 0 || c >= W || r >= H) return true;
      var i = r * W + c;
      if (cst.cost[i] === Infinity || cst.pen[i]) return true;
    }
    return false;
  }
  // The cost of a straight span, or Infinity if it touches a cell outside the corridor.
  function spanCost(g, cost, ax, ay, bx, by) {
    var L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / (g.cell / 4))), dl = L / n, sum = 0, W = g.W, H = g.H;
    for (var s = 0; s < n; s++) {
      var f = (s + 0.5) / n, c = Math.floor((ax + f * (bx - ax) - g.x0) / g.cell), r = Math.floor((ay + f * (by - ay) - g.y0) / g.cell);
      if (c < 0 || r < 0 || c >= W || r >= H) return Infinity;
      var cc = cost[r * W + c];
      if (cc === Infinity) return Infinity;
      sum += cc * dl;
    }
    return sum;
  }

  /* ── Straighten ────────────────────────────────────────────────────────────
     A grid path turns only at the neighbourhood's angles, in many small steps. Its corners
     (where the move changes) are the candidate bends. A short dynamic programme picks the
     bends that make the cheapest line: the cost of each straight span between two kept
     corners (sampled on the land, the penalty in it, impossible outside the corridor) plus `bendCost` for
     every bend kept. Keeping every corner gives the grid path back, so the result is never
     dearer than it. Past MAX_CAND corners (a long path, or 8 moves and its staircases), each
     corner first looks back over its nearest few only, and the programme runs again on the
     corners that pass kept, until few enough are left to compare every pair. */
  var MAX_CAND = 450;
  function pickBends(g, cost, pts, cand, bc, win) {
    var m = cand.length, best = new Float64Array(m).fill(Infinity), from = new Int32Array(m).fill(-1);
    best[0] = 0;
    for (var j = 1; j < m; j++) {
      var pj = pts[cand[j]];
      for (var k = j - 1; k >= 0 && j - k <= win; k--) {
        if (best[k] === Infinity) continue;
        var pk = pts[cand[k]];
        // A bend that costs nothing still loses a tie (a millionth), so two equal ways keep the
        // one with fewer angle points.
        var c = best[k] + (k > 0 ? bc || 1e-6 : 0);
        if (c >= best[j]) continue;
        var sc = spanCost(g, cost, pk[0], pk[1], pj[0], pj[1]);
        // Two neighbouring corners are a run of the grid path itself, so always joined.
        if (sc === Infinity && k === j - 1) sc = 1e30;
        if (c + sc < best[j]) { best[j] = c + sc; from[j] = k; }
      }
    }
    var keep = [];
    for (var at = m - 1; at !== -1; at = from[at]) keep.push(cand[at]);
    return keep.reverse();
  }
  function straighten(g, cost, path, bendCost) {
    var pts = path.map(function (i) { return centre(g, i); });
    var n = pts.length;
    if (n <= 2) return pts;
    var cand = [0];
    for (var i = 1; i < n - 1; i++) {
      if (path[i] - path[i - 1] !== path[i + 1] - path[i]) cand.push(i);
    }
    cand.push(n - 1);
    var bc = Math.max(0, +bendCost || 0);
    while (cand.length > MAX_CAND) {
      var win = Math.max(6, Math.floor(MAX_CAND * MAX_CAND / (2 * cand.length)));
      var next = pickBends(g, cost, pts, cand, bc, win);
      if (next.length >= cand.length) break;
      cand = next;
    }
    if (cand.length <= MAX_CAND) cand = pickBends(g, cost, pts, cand, bc, Infinity);
    return cand.map(function (i) { return pts[i]; });
  }
  // Angle points: the bends kept (each one an angle tower).
  function anglePoints(pts) {
    var n = 0, turns = [];
    for (var i = 1; i + 1 < pts.length; i++) {
      var a = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
      var b = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
      var d = Math.abs(((b - a) * 180 / Math.PI + 540) % 360 - 180);
      if (d > 0.01) { n++; turns.push(d); }
    }
    return { count: n, max: turns.length ? Math.max.apply(null, turns) : 0 };
  }

  /* ── The land and the sea (land/, baked by _build/landmask.mjs) ──────────────
     OpenStreetMap draws no sea: the coast is a line, so the sea is whatever lies outside the
     land. The land/ tiles hold the land, the sea and the big lakes of the whole world at 1/60
     of a degree, from OpenStreetMap's coastline and lakes simplified to 1 km. A mask is
     { get(lat, lon) }: 0 sea, 1 land, 2 lake. */
  var MASK_SEA = 0, MASK_LAND = 1, MASK_LAKE = 2;
  function maskKey(lat, lon, tile) {
    var n = tile * Math.floor(lat / tile) + tile, w = tile * Math.floor(lon / tile);
    return (n >= 0 ? 'n' : 's') + Math.abs(n) + (w >= 0 ? 'e' : 'w') + Math.abs(w);
  }
  // The tiles a box [s, w, n, e] needs: keys of tiles with land (the rest is all sea).
  function maskTiles(index, bbox) {
    var t = index.tile, out = [];
    for (var lat = t * Math.floor(bbox[0] / t); lat < bbox[2]; lat += t)
      for (var lon = t * Math.floor(bbox[1] / t); lon < bbox[3]; lon += t) {
        var k = maskKey(lat + t / 2, ((lon + t / 2 + 540) % 360) - 180, t);
        if (index.tiles[k] && out.indexOf(k) < 0) out.push(k);
      }
    return out;
  }
  function decodeMaskTile(bytes, side) {
    var a = new Uint8Array(side * side), i = 0;
    for (var j = 0; j < bytes.length && i < a.length; j++) {
      var c = bytes[j] >> 6, n = (bytes[j] & 63) + 1;
      a.fill(c, i, Math.min(a.length, i + n)); i += n;
    }
    return a;
  }
  // index: land/index.json; tiles: { key: bytes (Uint8Array) } for the tiles maskTiles named.
  function makeMask(index, tiles) {
    var res = index.res, t = index.tile, side = res * t, dec = {};
    return {
      res: res,
      get: function (lat, lon) {
        lon = ((lon + 540) % 360) - 180;
        var k = maskKey(lat, lon, t), v = index.tiles[k];
        if (!v) return MASK_SEA;
        if (v === 'L') return MASK_LAND;
        var a = dec[k];
        if (!a) { if (!tiles[k]) return MASK_LAND; a = dec[k] = decodeMaskTile(tiles[k], side); }
        var n = t * Math.floor(lat / t) + t, w = t * Math.floor(lon / t);
        var r = Math.min(side - 1, Math.floor((n - lat) * res)), c = Math.min(side - 1, Math.floor((lon - w) * res));
        return a[r * side + c];
      }
    };
  }
  // A section of a long line: cells of open land with nothing mapped that the mask calls sea
  // become water (Lakes and rivers), so the detailed search does not take the sea for cheap
  // open land.
  function paintSea(g, layers, mask) {
    var P = g.cor.P, open = BY_KEY.open.id, water = BY_KEY.water.id;
    for (var r = 0; r < g.H; r++) for (var c = 0; c < g.W; c++) {
      var i = r * g.W + c;
      if (!layers.inside[i] || layers.area[i] !== open || layers.line[i] !== 255 || layers.bld[i]) continue;
      var ll = P.inv(g.x0 + (c + 0.5) * g.cell, g.y0 + (r + 0.5) * g.cell);
      if (mask.get(ll[0], ll[1]) === MASK_SEA) layers.area[i] = water;
    }
  }
  // The centre of the nearest cell the line may cross without a penalty, within maxM of a
  // point (plane metres), or the point itself where it already may, or none is near.
  // pen (optional): the cells' penalties (costs().pen).
  function snapEnd(g, cost, pt, maxM, pen) {
    var bad = function (i) { return cost[i] === Infinity || (pen && pen[i]); };
    var c0 = cellOf(g, pt[0], pt[1]);
    if (!bad(c0[1] * g.W + c0[0])) return pt;
    var R = Math.ceil(maxM / g.cell), best = null, bd = Infinity;
    for (var r = 1; r <= R && !best; r++) {
      for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        var c = c0[0] + dx, w = c0[1] + dy;
        if (c < 0 || w < 0 || c >= g.W || w >= g.H || bad(w * g.W + c)) continue;
        var q = centre(g, w * g.W + c), d = Math.hypot(q[0] - pt[0], q[1] - pt[1]);
        if (d < bd) { bd = d; best = q; }
      }
    }
    return best || pt;
  }

  /* ── The first pass for a long line ────────────────────────────────────────
     A straight corridor a few kilometres wide cannot go round a sea, a bay or a national park
     that lies across it. So a long line is searched twice. First on a very wide corridor
     (a quarter of the line's length either side) in large cells, where the only land types are
     the sea (never crossed), the big lakes (Lakes and rivers) and the large protected areas
     (Nature reserves, avoided), with everything else open land; the path it finds is
     straightened at a high cost a bend, so it keeps only the turns that matter. Then each
     straight span of that path is a section, searched in detail in its own corridor of the
     reader's width, and the sections are joined end to end. parks: features ([key, width,
     rings]) of large protected areas, or none. hooks.learned: avoided areas the detailed search
     ran into on an earlier try (learnAvoided), which the first pass now goes round as well. */
  var COARSE_KM = 60;            // Auto runs the first pass for a line longer than this
  var COARSE_CELLS = 1500000;    // the first pass's grid is about this many cells
  function coarseBuffer(L) { return Math.max(10000, Math.min(800000, L / 4)); }
  function coarsePlan(start, finish) {
    var L = haversine(start, finish), B = coarseBuffer(L);
    var cor = corridor(start, finish, B);
    var cell = Math.max(250, Math.ceil(Math.sqrt(cor.area / COARSE_CELLS) / 50) * 50);
    var g = makeGrid(cor, cell);
    while (g.N > MAX_CELLS) { cell = Math.ceil(cell * 1.25 / 50) * 50; g = makeGrid(cor, cell); }
    return g;
  }
  // The large protected areas worth asking for: a boundary at least this long, in metres.
  function parkMinLength(g) { return Math.max(20000, 8 * g.cell); }
  // IUCN classes 1 to 4 as OpenStreetMap writes them (classify() reads 1a and 1b as 1).
  var PROTECT_CLASSES = '^(1|1a|1b|2|3|4)$';
  function parksQuery(boxes, minLen) {
    var bs = (Array.isArray(boxes[0]) ? boxes : [boxes]).map(function (x) {
      return '(' + [x[0], x[1], x[2], x[3]].map(function (v) { return (+v).toFixed(4); }).join(',') + ')';
    });
    var f = '(if:length()>' + Math.round(minLen) + ')', parts = [];
    bs.forEach(function (bb) {
      ['way', 'relation'].forEach(function (t) {
        parts.push(t + '["boundary"="national_park"]' + bb + f,
                   t + '["boundary"="protected_area"]["protect_class"~"' + PROTECT_CLASSES + '"]' + bb + f,
                   t + '["leisure"="nature_reserve"]' + bb + f);
      });
    });
    return '[out:json][timeout:180][maxsize:536870912];(' + parts.join(';') + ';);out tags geom qt;';
  }
  function coarse(p, mask, parks, hooks) {
    hooks = hooks || {};
    var g = coarsePlan(p.start, p.finish), P = g.cor.P;
    var simp = function (f) { return [f[0], f[1], f[2].map(function (r) { return simplify(r, g.cell / 3); })]; };
    var feats = (parks || []).map(simp), learned = (hooks.learned || []).map(simp);
    var layers = rasterise(g, { f: feats.concat(learned), b: [] }, {}, function (fr) { if (hooks.stage) hooks.stage(0.3 + 0.3 * fr); });
    var table = landTable(p.land, p.buildCost, p.row, p.custom, p.clearance);
    // The reader's avoided areas stand in the first pass's way as the parks do; the rest of
    // their land types are left to the detailed search, like every other land.
    var cust = paintCustom(g, (p.custom || []).map(function (c) { return c && c.avoid === true ? c : { polys: [] }; }));
    // A learned area also takes every cell its outline passes through, so one narrower than a
    // cell, or a string of them, still stands in the first pass's way.
    learned.forEach(function (f) {
      var id = BY_KEY[f[0]] ? BY_KEY[f[0]].id : -1;
      if (id < 0 || !table[id].avoid) return;
      f[2].forEach(function (ring) {
        var n = ring.length / 2;
        for (var k = 0; k < n; k++) {
          var k2 = (k + 1) % n, a = P.fwd(ring[2 * k + 1], ring[2 * k]), b = P.fwd(ring[2 * k2 + 1], ring[2 * k2]);
          var steps = Math.max(1, Math.ceil(2 * Math.hypot(b[0] - a[0], b[1] - a[1]) / g.cell));
          for (var s = 0; s <= steps; s++) {
            var x = a[0] + (b[0] - a[0]) * s / steps, y = a[1] + (b[1] - a[1]) * s / steps;
            var cc = Math.floor((x - g.x0) / g.cell), rr = Math.floor((y - g.y0) / g.cell), q = rr * g.W + cc;
            if (cc < 0 || rr < 0 || cc >= g.W || rr >= g.H || !layers.inside[q] || table[layers.area[q]].avoid) continue;
            layers.area[q] = id;
          }
        }
      });
    });
    // Every other land type is open land here: the first pass steers round the sea, the big
    // lakes, the parks and the areas it learned, and leaves the rest to the detailed search.
    var water = BY_KEY.water.id, open = BY_KEY.open.id;
    var sea = new Uint8Array(g.N);
    for (var r = 0; r < g.H; r++) for (var c = 0; c < g.W; c++) {
      var i = r * g.W + c;
      layers.line[i] = 255; layers.bld[i] = 0;
      if (!table[layers.area[i]].avoid) layers.area[i] = open;
      if (!layers.inside[i]) continue;
      var ll = P.inv(g.x0 + (c + 0.5) * g.cell, g.y0 + (r + 0.5) * g.cell), m = mask.get(ll[0], ll[1]);
      if (m === MASK_SEA) { sea[i] = 1; layers.area[i] = water; }
      else if (m === MASK_LAKE && layers.area[i] === open) layers.area[i] = water;
    }
    if (hooks.stage) hooks.stage(0.65);
    var cst = costs(layers, table, null, cust, g);
    for (i = 0; i < g.N; i++) if (sea[i]) { cst.cost[i] = Infinity; cst.pen[i] = 0; }
    var sa = g.cor.a, fb = g.cor.b;
    // An end on the coast may fall in a sea cell this coarse: open a few cells round each end.
    openEnds(g, cst, layers, table, [sa, fb], Math.max(+p.approach || 0, 3 * g.cell));
    var s = cellOf(g, sa[0], sa[1]), f = cellOf(g, fb[0], fb[1]);
    var si = s[1] * g.W + s[0], fi = f[1] * g.W + f[0];
    var res = search(g, cst.cost, cst.minCost, si, fi, 2);
    var straight = measure(g, cst, [sa, fb]), seaLen = 0;
    (function () {   // how much of the straight line is sea
      var L = Math.hypot(fb[0] - sa[0], fb[1] - sa[1]), n = Math.max(1, Math.ceil(L / (g.cell / 4))), dl = L / n;
      for (var q = 0; q < n; q++) {
        var x = sa[0] + (q + 0.5) / n * (fb[0] - sa[0]), y = sa[1] + (q + 0.5) / n * (fb[1] - sa[1]);
        var cc = Math.floor((x - g.x0) / g.cell), rr = Math.floor((y - g.y0) / g.cell);
        if (cc >= 0 && rr >= 0 && cc < g.W && rr < g.H && sea[rr * g.W + cc]) seaLen += dl;
      }
    })();
    straight.sea = seaLen;
    var out = { g: g, cst: cst, layers: layers, sea: sea, res: res, found: res.found, straight: straight, cell: g.cell, buffer: g.cor.buffer };
    if (!res.found) {
      out.reason = !isFinite(cst.cost[si]) || !isFinite(cst.cost[fi]) ? 'end' : 'blocked';
      return out;
    }
    // Straightened at the cost of ten cells of open line a bend, so only the turns that matter stay.
    var bc = Math.max(+p.bendCost || 0, 10 * g.cell * Math.max(1, table[open].open));
    var pts = straighten(g, cst.cost, res.path, bc);
    pts[0] = sa.slice(); pts[pts.length - 1] = fb.slice();
    out.line = pts.map(function (q) { var ll = P.inv(q[0], q[1]); return [+ll[0].toFixed(6), +ll[1].toFixed(6)]; });
    out.length = 0;
    for (var j = 1; j < out.line.length; j++) out.length += haversine(out.line[j - 1], out.line[j]);
    return out;
  }
  // The sections of a first-pass line: each straight span, the very short ones merged into the
  // next while the merged span still clears the first pass's sea and avoided cells.
  function sections(c) {
    var line = c.line, out = [], g = c.g, P = g.cor.P, i = 0;
    while (i < line.length - 1) {
      var j = i + 1;
      while (j < line.length - 1) {
        var a = P.fwd(line[i][0], line[i][1]), b = P.fwd(line[j + 1][0], line[j + 1][1]);
        if (haversine(line[i], line[j]) > 4 * g.cell || spanHits(g, c.cst, a[0], a[1], b[0], b[1])) break;
        j++;
      }
      out.push([line[i], line[j]]);
      i = j;
    }
    return out;
  }
  /* What the first pass learns. A section of a long line crossed avoided land (its measure's
     hits, as [lat, lon]): the avoided areas of the section's land use (decoded features) under
     those points, kept whole, so the first pass can go round all of each and not just the
     part inside the section's corridor. Lines and buildings are left out: a road or a railway
     crosses every corridor, and a house never closes one on its own. */
  var BOXES = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function ringsBox(rings) {
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    rings.forEach(function (r) { for (var i = 0; i < r.length; i += 2) { if (r[i] < b[0]) b[0] = r[i]; if (r[i] > b[2]) b[2] = r[i]; if (r[i + 1] < b[1]) b[1] = r[i + 1]; if (r[i + 1] > b[3]) b[3] = r[i + 1]; } });
    return b;
  }
  function insideRings(rings, x, y) {
    var odd = false;
    rings.forEach(function (r) {
      for (var i = 0, n = r.length; i < n; i += 2) {
        var j = (i + 2) % n, yi = r[i + 1], yj = r[j + 1];
        if ((yi > y) !== (yj > y) && x < r[i] + (y - yi) / (yj - yi) * (r[j] - r[i])) odd = !odd;
      }
    });
    return odd;
  }
  function learnAvoided(data, table, pts) {
    var out = [];
    if (!pts || !pts.length || !data) return out;
    (data.f || []).forEach(function (f) {
      var t = BY_KEY[f[0]];
      if (!t || t.kind !== 'area' || !table[t.id].avoid) return;
      var bb = BOXES && BOXES.get(f);
      if (!bb) { bb = ringsBox(f[2]); if (BOXES) BOXES.set(f, bb); }
      for (var k = 0; k < pts.length; k++) {
        var lat = pts[k][0], lon = pts[k][1];
        if (lon < bb[0] || lon > bb[2] || lat < bb[1] || lat > bb[3]) continue;
        if (insideRings(f[2], lon, lat)) { out.push(f); return; }
      }
    });
    return out;
  }

  // The detailed results of the sections (route's out, in order) as one route.
  function joinRoutes(parts, bendCost) {
    var NT = parts.length ? parts[0].byType.length : LAND.length;
    var zero = function () { return new Array(NT).fill(0); };
    var o = { found: true, length: 0, lineCost: 0, gridCost: 0, gridLength: 0, explored: 0, blocked: 0, avoided: 0,
              byType: zero(), byCost: zero(), byBuild: zero(), bySlope: zero(), byLand: zero(), byPen: zero(),
              buildPart: 0, landPart: 0, slopePart: 0, penaltyPart: 0, avoidPts: [], avoidRuns: [], line: [] };
    var cells = 0, inside = 0, cellMin = Infinity, cellMax = 0, at = 0, terr = null, lineZ = [];
    parts.forEach(function (q, k) {
      o.length += q.length; o.lineCost += q.lineCost; o.gridCost += q.gridCost; o.gridLength += q.gridLength;
      o.explored += q.explored; o.blocked += q.blocked; o.buildPart += q.buildPart; o.landPart += q.landPart; o.slopePart += q.slopePart || 0;
      o.avoided += q.avoided || 0; o.penaltyPart += q.penaltyPart || 0;
      if (q.avoidPts) o.avoidPts = o.avoidPts.concat(q.avoidPts);
      if (q.avoidRuns) o.avoidRuns = o.avoidRuns.concat(q.avoidRuns);
      for (var t = 0; t < NT; t++) {
        o.byType[t] += q.byType[t]; o.byCost[t] += q.byCost[t];
        o.byBuild[t] += q.byBuild[t]; o.bySlope[t] += q.bySlope[t]; o.byLand[t] += q.byLand[t]; o.byPen[t] += q.byPen[t];
      }
      o.line = o.line.concat(k ? q.line.slice(1) : q.line);
      cells += q.grid.N; inside += q.grid.inside; cellMin = Math.min(cellMin, q.grid.cell); cellMax = Math.max(cellMax, q.grid.cell);
      // The ground: every section's terrain, its profile laid end to end.
      var tq = q.terrain || { status: 'off' };
      if (!terr) terr = { status: tq.status };
      if (tq.status !== 'on') { if (terr.status === 'on') terr.status = 'part'; }
      else {
        if (k && terr.status !== 'on' && terr.status !== 'part') terr.status = 'part';
        if (!terr.profile) { terr.profile = { d: [], z: [] }; terr.maxSlope = 0; terr.steep = 0; terr.climb = 0; terr.zmin = Infinity; terr.zmax = -Infinity; terr.limit = tq.limit; terr.classes = tq.classes; terr.byClass = tq.byClass.map(function () { return 0; }); terr.byClassSlope = tq.byClass.map(function () { return 0; }); terr.z = tq.z; terr.pixel = tq.pixel; terr.missing = 0; }
        tq.byClass.forEach(function (v, j) { terr.byClass[j] += v; });
        (tq.byClassSlope || []).forEach(function (v, j) { terr.byClassSlope[j] += v; });
        tq.profile.d.forEach(function (d, j) { if (k && !j) return; terr.profile.d.push(at + d); terr.profile.z.push(tq.profile.z[j]); });
        terr.maxSlope = Math.max(terr.maxSlope, tq.maxSlope); terr.steep += tq.steep; terr.climb += tq.climb;
        if (tq.zmin != null) terr.zmin = Math.min(terr.zmin, tq.zmin);
        if (tq.zmax != null) terr.zmax = Math.max(terr.zmax, tq.zmax);
        terr.missing = Math.max(terr.missing, tq.missing); terr.pixel = Math.max(terr.pixel, tq.pixel); terr.z = Math.min(terr.z, tq.z);
      }
      var vz = q.lineZ || q.line.map(function () { return null; });
      lineZ = lineZ.concat(k ? vz.slice(1) : vz);
      at += q.length;
    });
    o.terrain = terr || { status: 'off' };
    if (o.terrain.profile) o.lineZ = lineZ;
    // Angle points on the whole line, joints included, each measured in a plane at its own point.
    var count = 0, max = 0;
    for (var i = 1; i + 1 < o.line.length; i++) {
      var P = makeProj(o.line[i][0], o.line[i][1]);
      var a = P.fwd(o.line[i - 1][0], o.line[i - 1][1]), b = P.fwd(o.line[i + 1][0], o.line[i + 1][1]);
      var d = Math.abs(((Math.atan2(b[1], b[0]) - Math.atan2(-a[1], -a[0])) * 180 / Math.PI + 540) % 360 - 180);
      if (d > 0.01) { count++; if (d > max) max = d; }
    }
    o.angles = { count: count, max: max };
    o.bendCost = Math.max(0, +bendCost || 0) * count;
    o.cost = o.lineCost + o.bendCost;
    o.grid = { N: cells, inside: inside, cell: cellMin, cellMax: cellMax };
    return o;
  }

  /* The sections of a long line searched in detail, one after another, each starting where
     the last one ended. hooks.section(i, n) runs before each; hooks is passed on to route.
     hooks.memo (an object, optional) keeps each section's result by its ends, so a second try
     that keeps a section searches it once. hooks.keep(r), given route's whole answer, says what
     to keep of a section's grid (the towers read it), returned as kept, one a section.
     Returns { found, out (joined), parts, kept } or, where a
     section has no route, { found: false, section: i, out: that section's out }. */
  function routeSections(p, secs, feats, mask, hooks) {
    hooks = hooks || {};
    var parts = [], kept = [], at = p.start, n = secs.length;
    for (var i = 0; i < n; i++) {
      var q = {};
      for (var k in p) q[k] = p[k];
      q.via = secs[i]; q.start = at; q.finish = i === n - 1 ? p.finish : secs[i][1];
      q.snap = [i > 0, i < n - 1];
      var mkey = hooks.memo ? JSON.stringify([q.via, q.start, q.finish, q.snap]) : null;
      var r = mkey && hooks.memo[mkey];
      if (!r) {
        if (hooks.section) hooks.section(i, n, q);
        var h = {};
        for (k in hooks) h[k] = hooks[k];
        h.mask = mask;
        var full = route(q, feats, h, null);
        r = { out: full.out, kept: hooks.keep && full.out.found ? hooks.keep(full) : null };
        if (mkey) hooks.memo[mkey] = r;
      }
      if (!r.out.found) return { found: false, section: i, sections: n, out: r.out, parts: parts };
      parts.push(r.out); kept.push(r.kept);
      at = r.out.ends[1];
    }
    var o = joinRoutes(parts, p.bendCost);
    o.sections = parts.map(function (q) { return { length: q.length, cell: q.grid.cell, cells: q.grid.inside, ms: q.ms.total }; });
    return { found: true, out: o, parts: parts, kept: kept };
  }

  /* ── One whole run, for the worker and the audit ───────────────────────────
     p: { start:[lat,lon], finish:[lat,lon], buffer (m), cell (m, or 0 for Auto),
          k (1..3), buildCost (a metre), row (m), clearance (m, round buildings), land
          ({ key: { factor, price, avoid, clear } }), custom }
     feats: decoded features. hooks: { stage(name, frac), search(explored, reach, done) }. */
  function plan(p) {
    // A section of a long line runs along its planned line (via[0] to via[1]); its own ends
    // may have moved a little off that line, onto land the line may cross (route, snap).
    var cor = p.via ? corridor(p.via[0], p.via[1], p.buffer) : corridor(p.start, p.finish, p.buffer);
    var cell = p.cell > 0 ? p.cell : autoCell(cor);
    var g = makeGrid(cor, cell);
    while (g.N > MAX_CELLS) { cell = CELL_STEPS[Math.min(CELL_STEPS.length - 1, CELL_STEPS.indexOf(cell) + 1)] || cell * 1.5; g = makeGrid(cor, cell); }
    return g;
  }
  function route(p, feats, hooks, cache) {
    hooks = hooks || {};
    var t0 = Date.now();
    var g = plan(p), layers;
    var lkey = JSON.stringify([g.x0, g.y0, g.W, g.H, g.cell, cache && cache.dataKey]);
    if (cache && cache.layersKey === lkey) layers = cache.layers;
    else {
      layers = rasterise(g, feats, {}, function (f) { if (hooks.stage) hooks.stage('raster', f); });
      if (cache) { cache.layersKey = lkey; cache.layers = layers; }
    }
    if (layers.nInside == null) { var ni = 0; for (var q = 0; q < g.N; q++) if (layers.inside[q]) ni++; layers.nInside = ni; }
    var t1 = Date.now();
    if (hooks.mask && !layers.sea) { paintSea(g, layers, hooks.mask); layers.sea = true; }
    var table = landTable(p.land, p.buildCost, p.row, p.custom, p.clearance);
    // The reader's own areas, over the map's land: painted afresh each run (they are cheap),
    // and kept in the cache while they and the grid stay the same.
    var cust = null;
    if (p.custom && p.custom.length) {
      var ckey = lkey + '|' + JSON.stringify(p.custom.map(function (c) { return c && c.polys; }));
      if (cache && cache.custKey === ckey) cust = cache.cust;
      else { cust = paintCustom(g, p.custom); if (cache) { cache.custKey = ckey; cache.cust = cust; } }
    }
    // The ground's slope, from hooks.dem (a mosaic, or tiles), unless the run asks for flat ground.
    var topts = terrainOpts(p), dem = null, terr = null;
    if (topts && hooks.dem) {
      dem = demMosaic(hooks.dem, g.cor.bbox);
      var skey = lkey + '|' + (hooks.demKey || '');
      var sl = cache && cache.slopeKey === skey ? cache.slope : null;
      if (!sl) {
        sl = cellSlopes(g, dem, layers.inside);
        if (cache) { cache.slopeKey = skey; cache.slope = sl; }
      }
      terr = { slope: sl, classes: topts.classes, max: topts.max };
    }
    var cst = costs(layers, table, terr, cust, g);
    var sa = p.via ? g.cor.P.fwd(p.start[0], p.start[1]) : g.cor.a, fb = p.via ? g.cor.P.fwd(p.finish[0], p.finish[1]) : g.cor.b;
    // The ends where one section of a long line meets the next (snap) move to the nearest cell
    // the line may cross, and open only a cell and a half round them; a real end opens the
    // approach zone.
    var snap = p.snap || [false, false], ap = Math.max(p.approach == null ? TERMINAL : +p.approach, 1.5 * g.cell);
    if (snap[0]) sa = snapEnd(g, cst.cost, sa, p.buffer * 0.6, cst.pen);
    if (snap[1]) fb = snapEnd(g, cst.cost, fb, p.buffer * 0.6, cst.pen);
    var s = cellOf(g, sa[0], sa[1]), f = cellOf(g, fb[0], fb[1]);
    var si = s[1] * g.W + s[0], fi = f[1] * g.W + f[0];
    var openAt = [], openSnap = [];
    (snap[0] ? openSnap : openAt).push(sa); (snap[1] ? openSnap : openAt).push(fb);
    if (openAt.length) openEnds(g, cst, layers, table, openAt, ap);
    if (openSnap.length) openEnds(g, cst, layers, table, openSnap, 1.5 * g.cell);
    if (hooks.stage) hooks.stage('search', 0);
    var res = search(g, cst.cost, cst.minCost, si, fi, p.k, hooks.search, hooks.every);
    var t2 = Date.now();
    var straight = measure(g, cst, [sa, fb]);
    var endsLL = [sa, fb].map(function (q) { var ll = g.cor.P.inv(q[0], q[1]); return [+ll[0].toFixed(6), +ll[1].toFixed(6)]; });
    var out = { grid: { W: g.W, H: g.H, N: g.N, inside: layers.nInside, cell: g.cell, bbox: g.cor.bbox, x0: g.x0, y0: g.y0, lat0: g.cor.P.lat0, lon0: g.cor.P.lon0 },
                found: res.found, reason: res.reason, explored: res.explored, table: table,
                straight: straight, ends: endsLL, ms: { raster: t1 - t0, search: t2 - t1 } };
    // What the ground did: off (flat by choice), none (no elevation to read), or on.
    out.terrain = !topts ? { status: 'off' } : !terr ? { status: 'none' } :
      { status: 'on', z: dem.z, pixel: Math.round(pixelM(g.cor.P.lat0, dem.z)), classes: topts.classes.map(function (c) { return { key: c.key, pct: c.pct, factor: c.factor }; }), limit: topts.max * 100,
        missing: terr.slope.missing / Math.max(1, layers.nInside), steepStraight: straight.steep };
    if (!res.found && terr) {
      // Did steep ground close the way? Count the corridor's cells too steep to cross.
      var ns = 0; for (var q2 = 0; q2 < g.N; q2++) if (cst.steep[q2] && layers.inside[q2]) ns++;
      out.terrain.steepCells = ns;
    }
    if (!res.found) {
      out.startType = table[cst.type[si]].key; out.finishType = table[cst.type[fi]].key;
      return { out: out, g: g, cst: cst, res: res };
    }
    // The grid path runs between cell centres: the line starts and ends at the points themselves.
    if (hooks.stage) hooks.stage('straight', 0);
    var pts = straighten(g, cst.cost, res.path, p.bendCost);
    pts[0] = sa.slice(); pts[pts.length - 1] = fb.slice();
    var gridPts = res.path.map(function (i) { return centre(g, i); });
    var m = measure(g, cst, pts), mg = measure(g, cst, gridPts);
    // Straightening never costs more: if the ends moved the line onto dearer ground, keep the grid's figure as the bound.
    // The search's cost carries the penalty; a grid path across avoided land is measured as built.
    out.gridCost = mg.avoided ? mg.cost : res.cost; out.gridLength = mg.length;
    out.angles = anglePoints(pts);
    out.length = m.length; out.lineCost = m.cost; out.blocked = m.blocked;
    var arr = function (a) { return Array.prototype.slice.call(a); };
    out.byType = arr(m.byType); out.byCost = arr(m.byCost);
    out.byBuild = arr(m.byBuild); out.bySlope = arr(m.bySlope); out.byLand = arr(m.byLand); out.byPen = arr(m.byPen);
    out.bendCost = Math.max(0, +p.bendCost || 0) * out.angles.count;
    out.cost = out.lineCost + out.bendCost;
    // The line cost's parts, which add up to it: construction (and of that, the slope's share)
    // and land (the easement). The penalty for avoided land crossed is kept apart: it only
    // chooses between a long line's tries.
    out.buildPart = m.build; out.landPart = m.land; out.slopePart = m.slope; out.penaltyPart = m.penalty;
    out.avoided = m.avoided;
    var toLL = function (q) { var ll = g.cor.P.inv(q[0], q[1]); return [+ll[0].toFixed(6), +ll[1].toFixed(6)]; };
    out.avoidPts = m.hits.map(toLL);
    out.avoidRuns = m.runs.map(function (q) { return q.map(toLL); });
    out.line = pts.map(function (q) { var ll = g.cor.P.inv(q[0], q[1]); return [+ll[0].toFixed(6), +ll[1].toFixed(6)]; });
    if (terr) {
      var pr = profile(dem, out.line, 200);
      out.lineZ = pr.vertexZ;
      out.terrain.maxSlope = m.maxSlope * 100; out.terrain.steep = m.steep; out.terrain.byClass = m.byClass; out.terrain.byClassSlope = m.byClassSlope;
      out.terrain.profile = { d: pr.d, z: pr.z }; out.terrain.zmin = pr.min; out.terrain.zmax = pr.max; out.terrain.climb = pr.climb;
    }
    out.ms.total = Date.now() - t0;
    return { out: out, g: g, cst: cst, res: res };
  }

  var TLR = {
    TERMINAL: TERMINAL, AVOID_PENALTY: AVOID_PENALTY, LAND: LAND, BY_KEY: BY_KEY, AREA_IDS: AREA_IDS, LINE_IDS: LINE_IDS, CELL_STEPS: CELL_STEPS, AUTO_CELLS: AUTO_CELLS, MAX_CELLS: MAX_CELLS,
    classify: classify, overpassQuery: overpassQuery, parseOverpass: parseOverpass, joinWays: joinWays,
    encode: encode, decode: decode, simplify: simplify,
    makeProj: makeProj, haversine: haversine, corridor: corridor, tiles: tiles, boxKm2: boxKm2, autoCell: autoCell, makeGrid: makeGrid, plan: plan,
    cellOf: cellOf, centre: centre, rasterise: rasterise, paintCustom: paintCustom, MAX_CUSTOM: MAX_CUSTOM, MAX_CUSTOM_CORNERS: MAX_CUSTOM_CORNERS, landTable: landTable, MAX_CLEAR: MAX_CLEAR, costs: costs, clearZones: clearZones, moves: moves,
    search: search, measure: measure, spanCost: spanCost, spanHits: spanHits, straighten: straighten, anglePoints: anglePoints, route: route,
    MASK_SEA: MASK_SEA, MASK_LAND: MASK_LAND, MASK_LAKE: MASK_LAKE, maskTiles: maskTiles, decodeMaskTile: decodeMaskTile, makeMask: makeMask,
    paintSea: paintSea, snapEnd: snapEnd, COARSE_KM: COARSE_KM, coarsePlan: coarsePlan, parkMinLength: parkMinLength, parksQuery: parksQuery,
    coarse: coarse, sections: sections, joinRoutes: joinRoutes, routeSections: routeSections, learnAvoided: learnAvoided, PROTECT_CLASSES: PROTECT_CLASSES,
    DEM_URL: DEM_URL, DEM_ZMAX: DEM_ZMAX, TERRAIN: TERRAIN, SLOPE_MAX: SLOPE_MAX, lonPx: lonPx, latPx: latPx, pixelM: pixelM, demZoom: demZoom, demTiles: demTiles,
    terrarium: terrarium, demMosaic: demMosaic, demAt: demAt, elevation: elevation, cellSlopes: cellSlopes,
    decodeDem: decodeDem, encodeDem: encodeDem, profile: profile, terrainOpts: terrainOpts
  };
  root.TLR = TLR;
  if (typeof module !== 'undefined' && module.exports) module.exports = TLR;
})(typeof self !== 'undefined' ? self : globalThis);
