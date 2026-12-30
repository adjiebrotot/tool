/* ──────────────────────────────────────────────────────────────────────────
   FarmLand: the ground a farm may stand on

   Shared by the farm tools. No page and no network: map metres, boundaries,
   what OpenStreetMap says is there, and the open land left once every distance
   is kept.

   FarmLand.proj     metres on the ground (UTM, WGS 84), x to the east, y to the north
   FarmLand.query    what to ask OpenStreetMap for, FarmLand.features reads the answer
   FarmLand.mask     where a turbine may stand: ok(x, y) is exact, not read off squares
   FarmLand.kml, .geojson, .readKml, .readGeojson
   ────────────────────────────────────────────────────────────────────────── */
(function(root, make){
  var api = make();
  if(typeof module === 'object' && module.exports) module.exports = api; else root.FarmLand = api;
})(typeof self !== 'undefined' ? self : this, function(){
  'use strict';
  var L = {}, D2R = Math.PI / 180;

  /* ── Metres on the ground: UTM by Krüger's series, good to a millimetre inside a zone ── */
  var a = 6378137, f = 1 / 298.257223563, n = f / (2 - f), n2 = n * n, n3 = n2 * n, n4 = n3 * n, k0 = 0.9996, A = a / (1 + n) * (1 + n2 / 4 + n4 / 64), ec = Math.sqrt(f * (2 - f));
  var AL = [n / 2 - 2 * n2 / 3 + 5 * n3 / 16 + 41 * n4 / 180, 13 * n2 / 48 - 3 * n3 / 5 + 557 * n4 / 1440, 61 * n3 / 240 - 103 * n4 / 140, 49561 * n4 / 161280];
  var BE = [n / 2 - 2 * n2 / 3 + 37 * n3 / 96 - n4 / 360, n2 / 48 + n3 / 15 - 437 * n4 / 1440, 17 * n3 / 480 - 37 * n4 / 840, 4397 * n4 / 161280];
  L.zone = function(lon){ return Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1)); };
  L.proj = function(lat0, lon0, zone){
    var z = zone || L.zone(lon0), south = lat0 < 0, l0 = z * 6 - 183, FN = south ? 1e7 : 0;
    return {
      zone: z, south: south, epsg: (south ? 32700 : 32600) + z, name: 'WGS 84 / UTM zone ' + z + (south ? 'S' : 'N'),
      fwd: function(lat, lon){
        var p = lat * D2R, l = (((lon - l0 + 540) % 360) - 180) * D2R, s = Math.sin(p), t = Math.sinh(Math.atanh(s) - ec * Math.atanh(ec * s)), x = Math.atan2(t, Math.cos(l)), y = Math.asinh(Math.sin(l) / Math.hypot(t, Math.cos(l))), N = x, E = y;
        for(var i = 0; i < 4; i++){ var j = 2 * (i + 1); N += AL[i] * Math.sin(j * x) * Math.cosh(j * y); E += AL[i] * Math.cos(j * x) * Math.sinh(j * y); }
        return [500000 + k0 * A * E, FN + k0 * A * N];
      },
      inv: function(x, y){
        var xi = (y - FN) / (k0 * A), et = (x - 500000) / (k0 * A), x1 = xi, e1 = et;
        for(var i = 0; i < 4; i++){ var j = 2 * (i + 1); x1 -= BE[i] * Math.sin(j * xi) * Math.cosh(j * et); e1 -= BE[i] * Math.cos(j * xi) * Math.sinh(j * et); }
        var tc = Math.sin(x1) / Math.hypot(Math.sinh(e1), Math.cos(x1)), t = tc;
        for(i = 0; i < 5; i++){ var h = Math.hypot(1, t), sg = Math.sinh(ec * Math.atanh(ec * t / h)), ti = t * Math.hypot(1, sg) - sg * h; t += (tc - ti) / Math.hypot(1, ti) * (1 + (1 - ec * ec) * t * t) / ((1 - ec * ec) * h); }
        return [Math.atan(t) / D2R, l0 + Math.atan2(Math.sinh(e1), Math.cos(x1)) / D2R];
      }
    };
  };

  /* ── Rings: lists of [x, y] in metres, without the first point again at the end ── */
  L.area = function(r){ var s = 0; for(var i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; };
  L.centre = function(r){
    var s = 0, x = 0, y = 0, ox = r[0][0], oy = r[0][1];
    for(var i = 0, j = r.length - 1; i < r.length; j = i++){ var ax = r[j][0] - ox, ay = r[j][1] - oy, bx = r[i][0] - ox, by = r[i][1] - oy, c = ax * by - bx * ay; s += c; x += (ax + bx) * c; y += (ay + by) * c; }
    return Math.abs(s) < 1e-9 ? r[0].slice() : [ox + x / (3 * s), oy + y / (3 * s)];
  };
  L.length = function(p){ var s = 0; for(var i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
  L.box = function(rings){ var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; rings.forEach(function(r){ r.forEach(function(p){ if(p[0] < b.x0) b.x0 = p[0]; if(p[0] > b.x1) b.x1 = p[0]; if(p[1] < b.y0) b.y0 = p[1]; if(p[1] > b.y1) b.y1 = p[1]; }); }); return b; };
  // rings: one ring, or a ring and its holes; even and odd crossings decide
  L.inside = function(rings, x, y){
    var hit = false;
    for(var k = 0; k < rings.length; k++){ var r = rings[k]; for(var i = 0, j = r.length - 1; i < r.length; j = i++){ var yi = r[i][1], yj = r[j][1]; if((yi > y) !== (yj > y) && x < (r[j][0] - r[i][0]) * (y - yi) / (yj - yi) + r[i][0]) hit = !hit; } }
    return hit;
  };
  function segD2(x, y, ax, ay, bx, by){
    var dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l > 0 ? ((x - ax) * dx + (y - ay) * dy) / l : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t; dx = ax + t * dx - x; dy = ay + t * dy - y;
    return dx * dx + dy * dy;
  }
  L.segDist = function(x, y, p, q){ return Math.sqrt(segD2(x, y, p[0], p[1], q[0], q[1])); };
  L.lineDist = function(x, y, line, closed){
    var m = Infinity, c = line.length;
    if(c === 1) return Math.hypot(line[0][0] - x, line[0][1] - y);
    for(var i = closed ? 0 : 1, j = closed ? c - 1 : 0; i < c; j = i++){ var d = segD2(x, y, line[j][0], line[j][1], line[i][0], line[i][1]); if(d < m) m = d; }
    return Math.sqrt(m);
  };
  function crossAt(a, b, c, d){
    var s = function(p, q, r){ return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); }, d1 = s(a, b, c), d2 = s(a, b, d), d3 = s(c, d, a), d4 = s(c, d, b);
    return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0)) && d1 !== 0 && d2 !== 0 && d3 !== 0 && d4 !== 0;
  }
  L.segsCross = crossAt;
  // Does a ring cross itself? A boundary that does is refused.
  L.crosses = function(r){
    var c = r.length;
    for(var i = 0; i < c; i++) for(var j = i + 2; j < c; j++){ if(i === 0 && j === c - 1) continue; if(crossAt(r[i], r[(i + 1) % c], r[j], r[(j + 1) % c])) return true; }
    return false;
  };

  /* ── What OpenStreetMap has ──
     Eight kinds: home, road (public), rail, line (power), water, reserve, trees, other. */
  L.KINDS = { home: 'Homes', road: 'Public roads', line: 'Power lines', rail: 'Railways', water: 'Water', reserve: 'Reserves', trees: 'Trees and scrub', other: 'Works, quarries, airfields' };
  L.query = function(b){
    var bb = '(' + [b[0], b[1], b[2], b[3]].map(function(v){ return (+v).toFixed(5); }).join(',') + ')', q = [], rel = [];
    function both(t){ q.push('way' + t + bb); rel.push('relation' + t + '["type"~"^(multipolygon|boundary)$"]' + bb); }
    q.push('nwr["building"]' + bb, 'node["place"~"^(farm|isolated_dwelling)$"]' + bb);
    q.push('way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|road)(_link)?$"]' + bb, 'way["railway"~"^(rail|light_rail|narrow_gauge)$"]' + bb, 'way["power"="line"]' + bb);
    both('["natural"~"^(wood|scrub|wetland|water)$"]');
    both('["landuse"~"^(forest|residential|industrial|quarry|landfill|reservoir|cemetery|military|conservation)$"]');
    both('["leisure"="nature_reserve"]'); both('["boundary"~"^(protected_area|national_park)$"]');
    q.push('way["waterway"~"^(river|canal|riverbank)$"]' + bb, 'way["aeroway"~"^(aerodrome|runway)$"]' + bb, 'node["power"="generator"]["generator:source"="wind"]' + bb);
    // Only a relation printed whole says which ways make its outline
    return '[out:json][timeout:90];(' + q.join(';') + ';);out tags geom qt;(' + rel.join(';') + ';);out body geom qt;';
  };
  // Buildings nobody sleeps in
  var NOHOME = /^(industrial|shed|barn|garage|garages|carport|roof|farm_auxiliary|warehouse|silo|greenhouse|hangar|storage_tank|commercial|retail|office|supermarket|service|transformer_tower|digester|stable|cowshed|sty|ruins|construction|tent|church|chapel|mosque|temple|shrine|kiosk|toilets|bridge|bunker|water_tower|tower|collapsed|pavilion|grandstand|train_station|transportation|parking|slurry_tank|outbuilding|manufacture|civic|fire_station|gatehouse|container|allotment_house)$/;
  function kindOf(t){
    if(t.building && t.building !== 'no') return NOHOME.test(t.building) || t.amenity === 'shelter' ? null : 'home';
    if(t.place) return 'home';
    if(t.highway) return /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|road)(_link)?$/.test(t.highway) ? 'road' : null;
    if(t.railway) return t.tunnel === 'yes' ? null : 'rail';
    if(t.power === 'line') return 'line';
    if(t.landuse === 'residential') return 'home';
    if(t.leisure === 'nature_reserve' || t.boundary === 'protected_area' || t.boundary === 'national_park' || t.landuse === 'military' || t.landuse === 'conservation') return 'reserve';
    if(t.natural === 'water' || t.natural === 'wetland' || t.waterway || t.landuse === 'reservoir') return 'water';
    if(t.natural === 'wood' || t.natural === 'scrub' || t.landuse === 'forest') return 'trees';
    if(t.landuse || t.aeroway) return 'other';
    return null;
  }
  function join(ways){
    var rings = [], open = [], same = function(p, q){ return p[0] === q[0] && p[1] === q[1]; };
    ways.forEach(function(w){ if(w.length > 1){ if(same(w[0], w[w.length - 1])) rings.push(w); else open.push(w.slice()); } });
    while(open.length){
      var cur = open.shift(), grew = true;
      while(grew && !same(cur[0], cur[cur.length - 1])){
        grew = false;
        for(var i = 0; i < open.length; i++){
          var w = open[i], z = cur[cur.length - 1];
          if(same(w[0], z)) cur = cur.concat(w.slice(1));
          else if(same(w[w.length - 1], z)) cur = cur.concat(w.slice().reverse().slice(1));
          else continue;
          open.splice(i, 1); grew = true; break;
        }
      }
      if(cur.length > 3) rings.push(cur);
    }
    return rings;
  }
  /* Overpass' answer as features: { id, kind, area, name, g: [[[lat, lon], …], …] }. A home is one point,
     but a residential area keeps its outline. */
  L.features = function(json){
    var out = [], r5 = function(v){ return Math.round(v * 1e5) / 1e5; }, pt = function(q){ return [r5(q.lat), r5(q.lon)]; };
    (json.elements || []).forEach(function(e){
      var t = e.tags || {}, k;
      if(t['generator:source'] === 'wind'){ if(e.lat != null) out.push({ id: 'n' + e.id, kind: 'turbine', g: [[pt(e)]], h: parseFloat(t.height) || null, d: parseFloat(t['rotor:diameter']) || null }); return; }
      k = kindOf(t);
      if(!k) return;
      var id = e.type.charAt(0) + e.id, o = { id: id, kind: k };
      if(t.name) o.name = t.name;
      if(e.type === 'node'){ o.g = [[pt(e)]]; out.push(o); return; }
      var rings = e.type === 'way' ? [(e.geometry || []).filter(Boolean).map(pt)] : join((e.members || []).filter(function(m){ return m.type === 'way' && m.geometry && m.role !== 'label'; }).map(function(m){ return m.geometry.filter(Boolean).map(pt); }));
      rings = rings.filter(function(r){ return r.length > 1; });
      if(!rings.length) return;
      if(k === 'home' && t.building){ var b = e.bounds; o.g = [[b ? [r5((b.minlat + b.maxlat) / 2), r5((b.minlon + b.maxlon) / 2)] : rings[0][0]]]; out.push(o); return; }
      var closed = function(r){ return r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]; };
      o.area = k !== 'road' && k !== 'rail' && k !== 'line' && !(t.waterway && t.waterway !== 'riverbank') && t.aeroway !== 'runway' && rings.every(closed);
      if(o.area) rings = rings.map(function(r){ return r.slice(0, -1); }).filter(function(r){ return r.length > 2; });
      if(!rings.length) return;
      o.g = rings; out.push(o);
    });
    return out;
  };

  /* ── The open land ──
     o: { rings: [ring, …] boundaries, inset: how far inside the boundary (the blades), cell: m,
          feats: [{ cls, dist, area, g: [ring or line, …] }] in metres, steep: function(x, y) → true where the ground is too steep }
     cls picks the bit in `why`: L.WHY. A square whose middle is clear of every limit by more than half its
     diagonal is open, one that breaks a limit by as much is closed, and in between ok(x, y) measures. */
  L.WHY = { edge: 1, home: 2, road: 4, line: 8, rail: 16, nature: 32, steep: 64, other: 128 };
  var BIG = 1e6;
  L.mask = function(o){
    var c = o.cell || 25, h = c * Math.SQRT1_2, B = L.box(o.rings), x0 = Math.floor(B.x0 / c) * c - c, y0 = Math.floor(B.y0 / c) * c - c, nx = Math.ceil((B.x1 - x0) / c) + 1, ny = Math.ceil((B.y1 - y0) / c) + 1, N = nx * ny;
    var inn = new Int16Array(N), M = new Float32Array(N), why = new Uint8Array(N), feats = o.feats || [], i, j, k;
    function fill(rings, put){
      var bb = L.box(rings), j0 = Math.max(0, Math.floor((bb.y0 - y0) / c - 0.5)), j1 = Math.min(ny - 1, Math.ceil((bb.y1 - y0) / c));
      for(var j = j0; j <= j1; j++){
        var y = y0 + (j + 0.5) * c, xs = [];
        rings.forEach(function(r){ for(var i = 0, q = r.length - 1; i < r.length; q = i++){ var yi = r[i][1], yj = r[q][1]; if((yi > y) !== (yj > y)) xs.push((r[q][0] - r[i][0]) * (y - yi) / (yj - yi) + r[i][0]); } });
        xs.sort(function(a, b){ return a - b; });
        for(var s = 0; s + 1 < xs.length; s += 2) for(var i = Math.max(0, Math.ceil((xs[s] - x0) / c - 0.5)), e = Math.min(nx - 1, Math.ceil((xs[s + 1] - x0) / c - 0.5) - 1); i <= e; i++) put(j * nx + i);
      }
    }
    // Every square within `reach` of a line, with its distance squared
    function near(ax, ay, bx, by, reach, put){
      var dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy), parts = Math.max(1, Math.ceil(len / Math.max(8 * c, reach)));
      for(var p = 0; p < parts; p++){
        var ux = ax + dx * p / parts, uy = ay + dy * p / parts, vx = ax + dx * (p + 1) / parts, vy = ay + dy * (p + 1) / parts;
        var i0 = Math.max(0, Math.floor((Math.min(ux, vx) - reach - x0) / c)), i1 = Math.min(nx - 1, Math.floor((Math.max(ux, vx) + reach - x0) / c)), j0 = Math.max(0, Math.floor((Math.min(uy, vy) - reach - y0) / c)), j1 = Math.min(ny - 1, Math.floor((Math.max(uy, vy) + reach - y0) / c)), r2 = reach * reach;
        for(var j = j0; j <= j1; j++) for(var i = i0; i <= i1; i++){ var d = segD2(x0 + (i + 0.5) * c, y0 + (j + 0.5) * c, ux, uy, vx, vy); if(d <= r2) put(j * nx + i, d); }
      }
    }
    function sides(line, closed, go){ if(line.length === 1){ go(line[0], line[0]); return; } for(var i = closed ? 0 : 1, j = closed ? line.length - 1 : 0; i < line.length; j = i++) go(line[j], line[i]); }
    // The boundary first
    o.rings.forEach(function(r, q){ fill([r], function(at){ inn[at] = q + 1; }); });
    var inside = 0, D = new Float32Array(N).fill(BIG);
    for(i = 0; i < N; i++) if(inn[i]) inside++; else M[i] = -BIG;
    o.rings.forEach(function(r, q){ sides(r, true, function(p, s){ near(p[0], p[1], s[0], s[1], o.inset + 3 * h, function(at, d){ if(inn[at] === q + 1 && d < D[at]) D[at] = d; }); }); });
    for(i = 0; i < N; i++) if(inn[i]){ M[i] = D[i] === BIG ? BIG : Math.sqrt(D[i]) - o.inset; if(M[i] < 0) why[i] |= L.WHY.edge; }
    // Then everything to keep away from
    var W = new Uint8Array(N), touched = [];
    feats.forEach(function(q){
      var reach = q.dist + 3 * h, bit = L.WHY[q.cls] || 128;
      q.box = L.box(q.g);
      if(q.box.x1 + reach < B.x0 || q.box.x0 - reach > B.x1 || q.box.y1 + reach < B.y0 || q.box.y0 - reach > B.y1){ q.off = true; return; }
      q.off = false; touched.length = 0;
      if(q.area) fill(q.g, function(at){ W[at] ^= 1; if(D[at] !== -2){ D[at] = -2; touched.push(at); } });
      // D: −2 marks a square seen inside the area; its distance to the edge goes in E
      var E = q.area ? {} : null;
      q.g.forEach(function(r){ sides(r, q.area, function(p, s){ near(p[0], p[1], s[0], s[1], reach, function(at, d){
        if(!inn[at]) return;
        if(E){ if(E[at] === undefined || d < E[at]) E[at] = d; }
        else { var m = Math.sqrt(d) - q.dist; if(m < M[at]) M[at] = m; if(m < 0) why[at] |= bit; }
      }); }); });
      if(E){
        touched.forEach(function(at){ D[at] = BIG; if(!inn[at]) return; var m = (E[at] === undefined ? -BIG : -Math.sqrt(E[at])) - q.dist; if(m < M[at]) M[at] = m; why[at] |= bit; });
        for(var at in E){ at = +at; if(W[at]) continue; var m = Math.sqrt(E[at]) - q.dist; if(m < M[at]) M[at] = m; if(m < 0) why[at] |= bit; }
        touched.forEach(function(at){ W[at] = 0; });
      }
    });
    if(o.steep) for(j = 0; j < ny; j++) for(i = 0; i < nx; i++){ k = j * nx + i; if(inn[k] && o.steep(x0 + (i + 0.5) * c, y0 + (j + 0.5) * c)){ why[k] |= L.WHY.steep; M[k] = Math.min(M[k], -h - 0.01); } }
    // Squares on the edge of the open land keep the lines and areas that could close a point in them
    var state = new Uint8Array(N), lists = new Map(), open = [], area = 0, cells = [0, 0, 0, 0, 0, 0, 0, 0];
    for(i = 0; i < N; i++){ if(!inn[i]) continue; state[i] = M[i] > h ? 1 : M[i] < -h ? 0 : 2; if(state[i]) open.push(i); if(state[i] === 2) lists.set(i, { segs: [], areas: [] }); if(M[i] >= 0) area++; for(k = 0; k < 8; k++) if(why[i] >> k & 1) cells[k]++; }
    o.rings.forEach(function(r, q){ sides(r, true, function(p, s){ near(p[0], p[1], s[0], s[1], o.inset + 2 * h, function(at){ if(state[at] === 2 && inn[at] === q + 1) lists.get(at).segs.push(p[0], p[1], s[0], s[1], o.inset); }); }); });
    feats.forEach(function(q){
      if(q.off) return;
      q.g.forEach(function(r){ sides(r, q.area, function(p, s){ near(p[0], p[1], s[0], s[1], q.dist + 2 * h, function(at){ if(state[at] !== 2) return; var l = lists.get(at); l.segs.push(p[0], p[1], s[0], s[1], q.dist); if(q.area && l.areas[l.areas.length - 1] !== q) l.areas.push(q); }); }); });
    });
    function at(x, y){ var i = Math.floor((x - x0) / c), j = Math.floor((y - y0) / c); return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i; }
    function exact(k, x, y){
      var l = lists.get(k), s = l.segs, q = inn[k] - 1;
      for(var i = 0; i < s.length; i += 5) if(s[i + 4] > 0 && segD2(x, y, s[i], s[i + 1], s[i + 2], s[i + 3]) < s[i + 4] * s[i + 4]) return false;
      for(i = 0; i < l.areas.length; i++) if(L.inside(l.areas[i].g, x, y)) return false;
      return L.inside([o.rings[q]], x, y);
    }
    function ok(x, y){ var k = at(x, y); return k >= 0 && (state[k] === 1 || (state[k] === 2 && exact(k, x, y))); }
    return {
      x0: x0, y0: y0, nx: nx, ny: ny, cell: c, state: state, margin: M, why: why, inn: inn,
      km2: { inside: o.rings.reduce(function(s, r){ return s + Math.abs(L.area(r)); }, 0) / 1e6, open: area * c * c / 1e6, why: cells.map(function(q){ return q * c * c / 1e6; }), cells: inside * c * c / 1e6 },
      ok: ok, whyAt: function(x, y){ var k = at(x, y); return k < 0 || !inn[k] ? -1 : why[k]; },
      box: { x0: B.x0, y0: B.y0, x1: B.x1, y1: B.y1 }, squares: open.length,
      pick: function(rnd){ if(!open.length) return null; for(var t = 0; t < 40; t++){ var k = open[(rnd() * open.length) | 0], x = x0 + ((k % nx) + rnd()) * c, y = y0 + (((k / nx) | 0) + rnd()) * c; if(ok(x, y)) return { x: x, y: y }; } return null; }
    };
  };

  /* ── Files other map programs read ── */
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // items: [{ name, kind: 'point' | 'line' | 'area', c: [[lat, lon], …], note }]
  L.kml = function(title, items){
    var pt = function(p){ return p[1].toFixed(6) + ',' + p[0].toFixed(6) + ',0'; };
    return '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>' + esc(title) + '</name>\n' + items.map(function(q){
      var g = q.kind === 'point' ? '<Point><coordinates>' + pt(q.c[0]) + '</coordinates></Point>' : q.kind === 'line' ? '<LineString><tessellate>1</tessellate><coordinates>' + q.c.map(pt).join(' ') + '</coordinates></LineString>' : '<Polygon><outerBoundaryIs><LinearRing><coordinates>' + q.c.concat([q.c[0]]).map(pt).join(' ') + '</coordinates></LinearRing></outerBoundaryIs></Polygon>';
      return '<Placemark><name>' + esc(q.name) + '</name>' + (q.note ? '<description>' + esc(q.note) + '</description>' : '') + g + '</Placemark>';
    }).join('\n') + '\n</Document></kml>\n';
  };
  L.geojson = function(items){
    var pt = function(p){ return [+p[1].toFixed(6), +p[0].toFixed(6)]; };
    return JSON.stringify({ type: 'FeatureCollection', features: items.map(function(q){ return { type: 'Feature', properties: Object.assign({ name: q.name }, q.props || {}, q.note ? { note: q.note } : {}), geometry: q.kind === 'point' ? { type: 'Point', coordinates: pt(q.c[0]) } : q.kind === 'line' ? { type: 'LineString', coordinates: q.c.map(pt) } : { type: 'Polygon', coordinates: [q.c.concat([q.c[0]]).map(pt)] } }; }) });
  };
  // Both readers give [{ name, kind, c }]. Holes in an area are left out.
  L.readKml = function(text){
    var out = [], from = 0, marks = text.match(/<Placemark[\s\S]*?<\/Placemark>/gi) || [text];
    marks.forEach(function(m){
      from = out.length;
      var nm = (m.match(/<name>([\s\S]*?)<\/name>/i) || [])[1], name = (nm || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
      var read = function(s){ return s.trim().split(/\s+/).map(function(q){ var v = q.split(',').map(Number); return [v[1], v[0]]; }).filter(function(q){ return Math.abs(q[0]) <= 90 && Math.abs(q[1]) <= 180; }); };
      (m.match(/<outerBoundaryIs>[\s\S]*?<\/outerBoundaryIs>/gi) || []).forEach(function(o){ var c = read((o.match(/<coordinates>([\s\S]*?)<\/coordinates>/i) || [])[1] || ''); if(c.length > 2){ var z = c[c.length - 1]; if(z[0] === c[0][0] && z[1] === c[0][1]) c.pop(); if(c.length > 2) out.push({ name: name, kind: 'area', c: c }); } });
      (m.match(/<LineString>[\s\S]*?<\/LineString>/gi) || []).forEach(function(o){ var c = read((o.match(/<coordinates>([\s\S]*?)<\/coordinates>/i) || [])[1] || ''); if(c.length > 1) out.push({ name: name, kind: 'line', c: c }); });
      (m.match(/<Point>[\s\S]*?<\/Point>/gi) || []).forEach(function(o){ var c = read((o.match(/<coordinates>([\s\S]*?)<\/coordinates>/i) || [])[1] || ''); if(c.length) out.push({ name: name, kind: 'point', c: [c[0]] }); });
      var ly = (m.match(/<Data name="layer">\s*<value>([^<]*)</i) || [])[1]; if(ly) for(; from < out.length; from++) out[from].layer = ly;
    });
    return out;
  };
  L.readGeojson = function(text){
    var j = typeof text === 'string' ? JSON.parse(text) : text, out = [], flip = function(l){ return l.map(function(q){ return [+q[1], +q[0]]; }); };
    function ring(r){ var c = flip(r), z = c[c.length - 1]; if(c.length > 3 && z[0] === c[0][0] && z[1] === c[0][1]) c.pop(); return c; }
    (function go(o, name){
      if(!o) return;
      if(o.type === 'FeatureCollection') (o.features || []).forEach(function(q){ go(q, ''); });
      else if(o.type === 'Feature'){ var pr = o.properties || {}, n0 = out.length; go(o.geometry, String(pr.name || pr.Name || '')); if(pr.layer) for(; n0 < out.length; n0++) out[n0].layer = String(pr.layer); }
      else if(o.type === 'GeometryCollection') (o.geometries || []).forEach(function(q){ go(q, name); });
      else if(o.type === 'Polygon') out.push({ name: name, kind: 'area', c: ring(o.coordinates[0]) });
      else if(o.type === 'MultiPolygon') o.coordinates.forEach(function(p){ out.push({ name: name, kind: 'area', c: ring(p[0]) }); });
      else if(o.type === 'LineString') out.push({ name: name, kind: 'line', c: flip(o.coordinates) });
      else if(o.type === 'MultiLineString') o.coordinates.forEach(function(l){ out.push({ name: name, kind: 'line', c: flip(l) }); });
      else if(o.type === 'Point') out.push({ name: name, kind: 'point', c: flip([o.coordinates]) });
      else if(o.type === 'MultiPoint') o.coordinates.forEach(function(p){ out.push({ name: name, kind: 'point', c: flip([p]) }); });
    })(j, '');
    return out.filter(function(q){ return q.c.every(function(p){ return Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180; }) && q.c.length > (q.kind === 'area' ? 2 : 0); });
  };
  return L;
});
