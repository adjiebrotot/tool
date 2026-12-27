/* Transmission Line Optimal Router: what the report's maps need from outside the result.

   prepare(input) is called by ../report/button.js after the click and before the report
   is written. It fetches the OpenStreetMap tiles under the route map and the borders for the
   locator, and leaves on the input:
     view    the piece of the world the route map shows, wider than the corridor (script.js draws on it)
     place   where the route is, { list: [{ c, name, provinces }], svg }, or null where it is at sea
   Either may come without its download: a map with no tiles is drawn on a plain field, and
   a report with no borders has no locator. */
(function(global){
  'use strict';
  var TLR = global.TLR, HERE = (document.currentScript && document.currentScript.src || '').replace(/report-map\.js(\?.*)?$/, '');
  var RAD = Math.PI / 180, TILE = 'https://tile.openstreetmap.org/', WAIT = 15000;

  /* ── The corridor's edge: every point within its width of the line it was laid along ──
     A long line's corridor follows the first pass, a straight stretch at a time, so the edge
     of one stretch is dropped where it lies inside another. */
  function edge(spine, width){
    var cors = [];
    for(var i = 1; i < spine.length; i++) if(TLR.haversine(spine[i - 1], spine[i]) > 1) cors.push(TLR.corridor(spine[i - 1], spine[i], width));
    function off(c, q){                                            // metres from the middle of stretch c
      var p = c.P.fwd(q[0], q[1]), dx = c.b[0] - c.a[0], dy = c.b[1] - c.a[1];
      var t = Math.max(0, Math.min(1, ((p[0] - c.a[0]) * dx + (p[1] - c.a[1]) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(p[0] - c.a[0] - dx * t, p[1] - c.a[1] - dy * t);
    }
    var out = [];
    cors.forEach(function(c, k){
      var ang = Math.atan2(c.b[1] - c.a[1], c.b[0] - c.a[0]), dx = c.b[0] - c.a[0], dy = c.b[1] - c.a[1];
      var at = function(t){                                        // once round, 0 to 4: a side, an end, a side, an end
        var s = Math.floor(t) % 4, f = t - Math.floor(t), from = s < 2 ? 0 : 1, turn = ang - Math.PI / 2 + (s < 2 ? 0 : Math.PI), x, y;
        if(s % 2 === 0){ var u = from ? 1 - f : f; x = c.a[0] + dx * u; y = c.a[1] + dy * u; }
        else { turn += Math.PI * f; x = from ? c.a[0] : c.b[0]; y = from ? c.a[1] : c.b[1]; }
        return c.P.inv(x + width * Math.cos(turn), y + width * Math.sin(turn));
      };
      var free = function(q){ return cors.every(function(o, j){ return j === k || off(o, q) >= width * 0.9995; }); };
      var N = 160, run = null, was = null, all = true, first = out.length;
      for(var i = 0; i <= N; i++){
        var t = 4 * i / N, q = at(t), ok = free(q);
        if(was != null && ok !== was){                             // where it goes under another stretch, to the metre
          var lo = 4 * (i - 1) / N, hi = t;
          for(var n = 0; n < 24; n++){ var mid = (lo + hi) / 2; if(free(at(mid)) === was) lo = mid; else hi = mid; }
          var cut = at(was ? lo : hi);
          if(was) run.push(cut); else { run = [cut]; out.push(run); }
        }
        if(ok){ if(!run || !was && was != null && run.length === 0) out.push(run = []); run.push(q); } else { run = null; all = false; }
        was = ok;
      }
      // The run that began the ring and the one that ended it are one line.
      if(!all && out.length > first + 1 && free(at(0))) out[first] = out.pop().concat(out[first].slice(1));
    });
    return out;
  }

  /* ── The view: the corridor with the country round it, on whole tiles' scale ── */
  function merc(lat, lon){ var s = Math.sin(lat * RAD); return [(lon + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)]; }
  function frame(pts){
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    pts.forEach(function(q){ var m = merc(q[0], q[1]); b[0] = Math.min(b[0], m[0]); b[1] = Math.min(b[1], m[1]); b[2] = Math.max(b[2], m[0]); b[3] = Math.max(b[3], m[1]); });
    var W = 720, H = (b[3] - b[1]) / (b[2] - b[0]) > 0.7 ? 500 : 400, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    // Tile pixels to a unit of the drawing: enough to print sharp, few enough that the map's names can be read.
    var need = function(z){ return 256 * Math.pow(2, z) * Math.max((b[2] - b[0]) / W, (b[3] - b[1]) / H) * 1.16; };
    var z = 17; while(z > 1 && need(z) > 1.5) z--;
    var k = Math.max(1.1, need(z)), world = 256 * Math.pow(2, z) / k, x0 = cx * world - W / 2, y0 = cy * world - H / 2;
    var lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * cy)));
    return { w: W, h: H, z: z, k: k, x0: x0, y0: y0, scale: world / (2 * Math.PI * 6371008.8 * Math.cos(lat)),
             at: function(q){ var m = merc(q[0], q[1]); return [m[0] * world - x0, m[1] * world - y0]; } };
  }
  function picture(url){
    return new Promise(function(done, fail){
      var img = new Image(), t = setTimeout(function(){ img.src = ''; fail(new Error('slow')); }, WAIT);
      img.crossOrigin = 'anonymous';
      img.onload = function(){ clearTimeout(t); done(img); };
      img.onerror = function(){ clearTimeout(t); fail(new Error('no tile')); };
      img.src = url;
    });
  }
  // The tiles under a view as one picture, or null if any is missing: a map with a hole says less than none.
  var kept = {};
  function tiles(v){
    var key = [v.z, v.x0, v.y0, v.k].join();
    if(kept.key === key) return Promise.resolve(kept.url);
    var c = document.createElement('canvas'), g, n = Math.pow(2, v.z), X = v.x0 * v.k, Y = v.y0 * v.k, jobs = [];
    c.width = Math.round(v.w * v.k); c.height = Math.round(v.h * v.k);
    g = c.getContext('2d'); g.fillStyle = '#F2EFE9'; g.fillRect(0, 0, c.width, c.height);
    for(var y = Math.max(0, Math.floor(Y / 256)); y <= Math.min(n - 1, Math.floor((Y + c.height) / 256)); y++) for(var x = Math.floor(X / 256); x <= Math.floor((X + c.width) / 256); x++) (function(x, y){
      var url = TILE + v.z + '/' + ((x % n) + n) % n + '/' + y + '.png';
      jobs.push(picture(url).catch(function(){ return picture(url); }).then(function(img){ g.drawImage(img, Math.round(x * 256 - X), Math.round(y * 256 - Y), 256, 256); }));
    })(x, y);
    return Promise.all(jobs).then(function(){ kept = { key: key, url: c.toDataURL('image/jpeg', 0.92) }; return kept.url; }).catch(function(){ return null; });
  }

  /* ── Borders (borders/, made by _build/borders.mjs) ── */
  var files = {};
  function borders(name){
    if(files[name]) return files[name];
    var stop = global.AbortController ? new AbortController() : null, t = setTimeout(function(){ if(stop) stop.abort(); }, WAIT);
    return files[name] = fetch(HERE + 'borders/' + name + '.json', stop ? { signal: stop.signal } : {}).then(function(r){ if(!r.ok) throw new Error('No borders for ' + name); return r.json(); })
      .then(function(j){ clearTimeout(t); return shapes(j); }, function(e){ clearTimeout(t); delete files[name]; throw e; });
  }
  // TopoJSON as features of rings, [lon, lat], each with its box.
  function shapes(t){
    var k = t.transform.scale, o = t.transform.translate;
    var arcs = t.arcs.map(function(a){ var x = 0, y = 0; return a.map(function(p){ x += p[0]; y += p[1]; return [x * k[0] + o[0], y * k[1] + o[1]]; }); });
    var ring = function(ids){ var r = []; ids.forEach(function(i){ var a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; r = r.concat(r.length ? a.slice(1) : a); }); return r; };
    var list = [], obj = t.objects[Object.keys(t.objects)[0]];
    (obj.geometries || [obj]).forEach(function(g){
      if(!g.arcs) return;
      var polys = (g.type === 'Polygon' ? [g.arcs] : g.arcs).map(function(p){
        var rings = p.map(ring), b = [Infinity, Infinity, -Infinity, -Infinity];
        rings[0].forEach(function(q){ b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); });
        return { rings: rings, box: b };
      });
      list.push({ c: g.properties && g.properties.c, n: g.properties && g.properties.n, p: g.properties && g.properties.p, polys: polys });
    });
    return { list: list, frames: t.frames };
  }
  function holds(f, q){
    return f.polys.some(function(p){
      if(q[1] < p.box[0] || q[1] > p.box[2] || q[0] < p.box[1] || q[0] > p.box[3]) return false;
      var inside = false;
      p.rings.forEach(function(r){ for(var i = 0, j = r.length - 1; i < r.length; j = i++) if((r[i][1] > q[0]) !== (r[j][1] > q[0]) && q[1] < (r[j][0] - r[i][0]) * (q[0] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside; });
      return inside;
    });
  }
  // Degrees from a point to a shape's edge, for a point just off a coast drawn simply.
  function reach(f, q, most){
    var best = most, kx = Math.cos(q[0] * RAD);
    f.polys.forEach(function(p){
      if(p.box[0] - q[1] > most / kx || q[1] - p.box[2] > most / kx || p.box[1] - q[0] > most || q[0] - p.box[3] > most) return;
      p.rings.forEach(function(r){
        for(var i = 1; i < r.length; i++){
          var ax = (r[i - 1][0] - q[1]) * kx, ay = r[i - 1][1] - q[0], dx = (r[i][0] - r[i - 1][0]) * kx, dy = r[i][1] - r[i - 1][1];
          var t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
          best = Math.min(best, Math.hypot(ax + dx * t, ay + dy * t));
        }
      });
    });
    return best;
  }
  function find(list, q, most){
    for(var i = 0; i < list.length; i++) if(holds(list[i], q)) return list[i];
    var near = null, d = most;
    list.forEach(function(f){ var r = reach(f, q, d); if(r < d){ d = r; near = f; } });
    return near;
  }
  // Points along the path, close enough together that no province of any width is stepped over.
  function along(line){
    var total = 0, i, out = [line[0]];
    for(i = 1; i < line.length; i++) total += TLR.haversine(line[i - 1], line[i]);
    var step = Math.max(200, total / 120);
    for(i = 1; i < line.length; i++){
      var d = TLR.haversine(line[i - 1], line[i]), n = Math.max(1, Math.ceil(d / step));
      for(var k = 1; k <= n; k++) out.push([line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k / n, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k / n]);
    }
    return out;
  }
  function wrap(lon){ return ((lon + 180) % 360 + 360) % 360 - 180; }

  // The countries and provinces the path runs through, in its order, and the drawing of them.
  function locate(line){
    var pts = along(line).map(function(q){ return [q[0], wrap(q[1])]; });
    return Promise.all([borders('countries'), borders('world')]).then(function(got){
      var world = got[0], land = got[1], home = null;
      for(var i = 0; i < pts.length && !home; i += Math.max(1, Math.floor(pts.length / 8))) home = find(world.list, pts[i], 0.3);
      if(!home) return null;
      var names = {}; world.list.forEach(function(f){ names[f.c] = f.n; });
      var hits = {}, order = [], maps = {};
      function walk(c){
        return borders(c).then(function(m){
          maps[c] = m;
          var next = [];
          pts.forEach(function(q, i){
            var f = find(m.list, q, 0.12);
            if(!f) return;
            if(f.c !== c){ if(!maps[f.c] && next.indexOf(f.c) < 0) next.push(f.c); return; }
            var h = hits[c] = hits[c] || { c: c, name: names[c] || c, first: i, own: {}, n: 0 };
            h.n++; h.first = Math.min(h.first, i);
            if(f.p){ var o = h.own[f.p] = h.own[f.p] || { p: f.p, first: i, n: 0, end: false }; o.n++; o.end = o.end || i === 0 || i === pts.length - 1; }
          });
          return next.reduce(function(p, k){ return p.then(function(){ return maps[k] ? null : walk(k); }); }, Promise.resolve());
        });
      }
      return walk(home.c).then(function(){
        // A clip of a corner shorter than the borders are exact to is not a province the route is in.
        var real = function(o){ return o.end || o.n > 0.02 * pts.length; }, byFirst = function(a, b){ return a.first - b.first; };
        order = Object.keys(hits).map(function(k){ return hits[k]; }).filter(function(h){ return h.n > 0.02 * pts.length || Object.keys(h.own).some(function(p){ return h.own[p].end; }); }).sort(byFirst);
        if(!order.length) return null;
        var list = order.map(function(h){ return { c: h.c, name: h.name, provinces: Object.keys(h.own).map(function(p){ return h.own[p]; }).filter(real).sort(byFirst).map(function(o){ return o.p; }) }; });
        return { list: list, svg: locator(list, maps, world, land, pts) };
      });
    });
  }

  /* ── The locator: the world, the country in its part of it, and the province in the country ── */
  var SEA = '#D9EEFB', LAND = '#F3E2BD', LINE = '#7F7A70', OWN = '#FEFCEB', OTHER = '#DEDEDE', RED = '#D7262B', BLUE = '#1F4FD8', INK = '#14203A';
  var W = 720, H = 264, LEAST = 26 * RAD;             // LEAST: how much of the world a small country is shown in, top to bottom
  function n1(v){ return Math.round(v * 10) / 10; }
  function esc(s){ return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  // Lambert's equal-area map about a point, in radians, y down; and back.
  function about(lat0, lon0){
    var s0 = Math.sin(lat0 * RAD), c0 = Math.cos(lat0 * RAD);
    return {
      to: function(lon, lat){
        var s = Math.sin(lat * RAD), c = Math.cos(lat * RAD), d = (lon - lon0) * RAD, cosc = s0 * s + c0 * c * Math.cos(d);
        if(cosc < -0.75) return null;                 // the far side, where shapes turn inside out
        var k = Math.sqrt(2 / (1 + cosc));
        return [k * c * Math.sin(d), -k * (c0 * s - s0 * c * Math.cos(d))];
      },
      from: function(x, y){
        y = -y;
        var r = Math.hypot(x, y); if(r < 1e-9) return [lon0, lat0];
        var a = 2 * Math.asin(Math.min(1, r / 2)), sa = Math.sin(a), ca = Math.cos(a);
        return [lon0 + Math.atan2(x * sa, r * c0 * ca - y * s0 * sa) / RAD, Math.asin(ca * s0 + y * sa * c0 / r) / RAD];
      }
    };
  }
  // One panel: a box on the page, the middle of the map in it and its scale.
  function panel(x, y, w, h, map, cx, cy, mx, my, k){
    var P = { x: x, y: y, w: w, h: h, to: function(lon, lat){ var q = map.to(lon, lat); return q && [cx + (q[0] - mx) * k, cy + (q[1] - my) * k]; },
      from: function(px, py){ return map.from((px - cx) / k + mx, (py - cy) / k + my); } };
    P.path = function(f){
      var d = '';
      f.polys.forEach(function(p){
        p.rings.forEach(function(r){
          var out = [], b = [Infinity, Infinity, -Infinity, -Infinity];
          for(var i = 0; i < r.length; i++){
            var q = P.to(r[i][0], r[i][1]); if(!q) return;
            b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]);
            var l = out[out.length - 1]; if(!l || Math.abs(l[0] - q[0]) + Math.abs(l[1] - q[1]) > 0.5) out.push(q);
          }
          if(b[2] < x - 2 || b[0] > x + w + 2 || b[3] < y - 2 || b[1] > y + h + 2) return;
          if(out.length < 3){ if(b[2] - b[0] + b[3] - b[1] < 0.5) return; }
          d += 'M' + out.map(function(q){ return n1(q[0]) + ' ' + n1(q[1]); }).join('L') + 'z';
        });
      });
      return d;
    };
    // The box round some shapes as this panel draws them.
    P.box = function(fs){ var b = [Infinity, Infinity, -Infinity, -Infinity]; fs.forEach(function(f){ f.polys.forEach(function(p){ p.rings[0].forEach(function(v){ var q = P.to(v[0], v[1]); if(!q) return; b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }); }); }); return b; };
    return P;
  }
  // The edge of one panel's piece of the world, drawn on another of the same map.
  function pane(on, of){
    var p = [[0, 0], [1, 0], [1, 1], [0, 1]].map(function(s){ var g = of.from(of.x + s[0] * of.w, of.y + s[1] * of.h); return on.to(g[0], g[1]); });
    if(p.some(function(q){ return !q; })) return '';
    var d = 'M' + p.map(function(q){ return n1(q[0]) + ' ' + n1(q[1]); }).join('L') + 'z';
    return '<path d="' + d + '" fill="none" stroke="#FFFFFF" stroke-width="3.4"/><path d="' + d + '" fill="none" stroke="#1B3A8C" stroke-width="1.4"/>';
  }
  function locator(list, maps, world, land, pts){
    var mid = pts[Math.floor(pts.length / 2)], home = list.map(function(h){ return h.c; });
    // The stretch of each country the route is on (the mainland, not Alaska), and the box round them all.
    var f = null;
    list.forEach(function(h){
      var best = null, far = Infinity;
      maps[h.c].frames.forEach(function(b){
        [-360, 0, 360].forEach(function(t){
          var d = Math.hypot(Math.max(0, b[0] + t - mid[1], mid[1] - b[2] - t), Math.max(0, b[1] - mid[0], mid[0] - b[3]));
          if(d < far){ far = d; best = [b[0] + t, b[1], b[2] + t, b[3]]; }
        });
      });
      f = f ? [Math.min(f[0], best[0]), Math.min(f[1], best[1]), Math.max(f[2], best[2]), Math.max(f[3], best[3])] : best;
    });
    var map = about((f[1] + f[3]) / 2, (f[0] + f[2]) / 2), b = [Infinity, Infinity, -Infinity, -Infinity];
    for(var i = 0; i <= 12; i++) [[f[0] + (f[2] - f[0]) * i / 12, f[1]], [f[0] + (f[2] - f[0]) * i / 12, f[3]], [f[0], f[1] + (f[3] - f[1]) * i / 12], [f[2], f[1] + (f[3] - f[1]) * i / 12]].forEach(function(q){
      var m = map.to(q[0], q[1]); if(!m) return; b = [Math.min(b[0], m[0]), Math.min(b[1], m[1]), Math.max(b[2], m[0]), Math.max(b[3], m[1])];
    });
    var ew = Math.max(b[2] - b[0], 0.002), eh = Math.max(b[3] - b[1], 0.002), mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2;
    var w2 = Math.round(Math.max(200, Math.min(350, H * ew / eh))), w1 = W - w2, iw = 176, ih = 72;
    var A = panel(0, 0, w1, H, map, w1 / 2 + 24, H / 2, mx, my, Math.min((w1 - 90) / ew / 1.12, H / eh / 1.25, H / LEAST));
    var kb = Math.min(w2 / ew, H / eh) / 1.12, B = panel(w1, 0, w2, H, map, w1 + w2 / 2, H / 2, mx, my, kb);
    var out = [], clip = function(id, p){ return '<clipPath id="' + id + '"><rect x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + p.h + '"/></clipPath>'; };
    var fill = function(d, colour, line, lw){ return d ? '<path d="' + d + '" fill="' + colour + '" fill-rule="evenodd" stroke="' + line + '" stroke-width="' + lw + '" stroke-linejoin="round"/>' : ''; };
    var all = function(p, fs){ return fs.map(p.path).join(''); };
    // Something too small to see is ringed.
    var ring = function(p, fs){ var q = p.box(fs); return Math.max(q[2] - q[0], q[3] - q[1]) < 9 ? '<circle cx="' + n1((q[0] + q[2]) / 2) + '" cy="' + n1((q[1] + q[3]) / 2) + '" r="9" fill="none" stroke="' + RED + '" stroke-width="1.8"/>' : ''; };
    var name = function(p, text, most){
      if(text.length > most) text = text.slice(0, most - 1).replace(/[\s,]+$/, '') + '…';
      return '<text x="' + (p.x + 10) + '" y="' + (p.y + 19) + '" font-size="12.5" font-weight="600" fill="' + INK + '" stroke="#FFFFFF" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke">' + esc(text) + '</text>';
    };

    var near = [], own = [], lit = [];
    list.forEach(function(h){ maps[h.c].list.forEach(function(q){
      if(q.c === h.c) (h.provinces.length === 0 || h.provinces.indexOf(q.p) >= 0 ? lit : own).push(q);
      else if(home.indexOf(q.c) < 0) near.push(q);
    }); });
    // A province too small to make out in the whole country is shown in its own part of it, and the
    // first panel gets a box round that part, as the world has round the first panel.
    var lb = B.box(lit), size = Math.max(lb[2] - lb[0], lb[3] - lb[1]), closer = own.length > 0 && size < 46 ? Math.min(12, 80 / Math.max(size, 1)) : 1;
    if(closer > 1){
      var lm = map.to.apply(null, B.from((lb[0] + lb[2]) / 2, (lb[1] + lb[3]) / 2)), hw = w2 / 2 / (kb * closer), hh = H / 2 / (kb * closer);
      var held = function(v, from, to, half){ return to - from <= 2 * half ? (from + to) / 2 : Math.max(from + half * 0.8, Math.min(to - half * 0.8, v)); };
      B = panel(w1, 0, w2, H, map, w1 + w2 / 2, H / 2, held(lm[0], b[0], b[2], hw), held(lm[1], b[1], b[3], hh), kb * closer);
    }

    // The country in its part of the world.
    var ours = world.list.filter(function(q){ return home.indexOf(q.c) >= 0; }), rest = world.list.filter(function(q){ return home.indexOf(q.c) < 0; });
    out.push('<g clip-path="url(#tlA)"><rect x="0" y="0" width="' + w1 + '" height="' + H + '" fill="' + SEA + '"/>' + fill(all(A, rest), LAND, LINE, 0.6) + fill(all(A, ours), RED, '#8F1217', 0.6) + ring(A, ours) + (closer > 1 ? pane(A, B) : '') + '</g>');

    // The province in the country, and the route.
    var route = [], l = null;
    pts.forEach(function(q){ var lon = q[1]; while(lon < f[0] - 90) lon += 360; while(lon > f[2] + 90) lon -= 360; var v = B.to(lon, q[0]); if(v && (!l || Math.hypot(v[0] - l[0], v[1] - l[1]) > 0.7)) route.push(l = v); });
    var rb = route.reduce(function(r, v){ return [Math.min(r[0], v[0]), Math.min(r[1], v[1]), Math.max(r[2], v[0]), Math.max(r[3], v[1])]; }, [Infinity, Infinity, -Infinity, -Infinity]);
    var long = Math.hypot(rb[2] - rb[0], rb[3] - rb[1]) > 14, at = 'points="' + route.map(function(v){ return n1(v[0]) + ',' + n1(v[1]); }).join(' ') + '" fill="none" stroke-linejoin="round" stroke-linecap="round"';
    out.push('<g clip-path="url(#tlB)"><rect x="' + w1 + '" y="0" width="' + w2 + '" height="' + H + '" fill="' + SEA + '"/>' + fill(all(B, near), OTHER, '#B9B9B9', 0.5) + fill(all(B, own), OWN, LINE, 0.4) + fill(all(B, lit), RED, '#8F1217', 0.6) + ring(B, lit) +
      (long ? '<polyline ' + at + ' stroke="#FFFFFF" stroke-width="4.5"/><polyline ' + at + ' stroke="' + BLUE + '" stroke-width="2.2"/>'
            : '<circle cx="' + n1((rb[0] + rb[2]) / 2) + '" cy="' + n1((rb[1] + rb[3]) / 2) + '" r="4" fill="' + BLUE + '" stroke="#FFFFFF" stroke-width="1.6"/>') + '</g>');

    // The world, with the box the first panel shows.
    var iy = H - ih, k = iw / 360, flat = { x: 0, y: iy, w: iw, h: ih }, wx = function(lon){ return (lon + 180) * k; }, wy = function(lat){ return iy + (84 - lat) * ih / 142; };
    var dots = land.list.map(function(q){ return q.polys.map(function(p){ return 'M' + p.rings[0].map(function(v){ return n1(wx(v[0])) + ' ' + n1(wy(v[1])); }).join('L') + 'z'; }).join(''); }).join('');
    var box = [], last = null, S = 14;
    [[0, 0, 1, 0], [w1, 0, 0, 1], [w1, H, -1, 0], [0, H, 0, -1]].forEach(function(s){ for(var j = 0; j < S; j++){
      var q = A.from(s[0] + s[2] * w1 * j / S, s[1] + s[3] * H * j / S), lon = q[0];
      if(last != null){ while(lon - last > 180) lon -= 360; while(lon - last < -180) lon += 360; }
      last = lon; box.push([lon, Math.max(-58, Math.min(84, q[1]))]);
    } });
    // Where the panel holds a pole its edge goes once round the world, and the box is all that lies past it.
    if(Math.abs(last - box[0][0]) > 180){ var top = mid[0] > 0 ? 84 : -58, turn = last > box[0][0] ? 360 : -360; box.push([box[0][0] + turn, box[0][1]], [box[0][0] + turn, top], [box[0][0], top]); }
    var boxed = [-360, 0, 360].map(function(t){ return '<path d="M' + box.map(function(q){ return n1(wx(q[0] + t)) + ' ' + n1(wy(q[1])); }).join('L') + 'z" fill="none" stroke="#1B3A8C" stroke-width="1.2"/>'; }).join('');
    var seat = '<circle cx="' + n1(wx(mid[1])) + '" cy="' + n1(wy(mid[0])) + '" r="1.8" fill="' + RED + '"/>';
    out.push('<g clip-path="url(#tlC)"><rect x="0" y="' + iy + '" width="' + iw + '" height="' + ih + '" fill="#FFFFFF"/><path d="' + dots + '" fill="#C6C6C6"/>' + boxed + seat + '</g>');
    out.push('<path d="M0 ' + iy + 'h' + iw + 'v' + ih + '" fill="none" stroke="#1B3A8C" stroke-width="1"/><path d="M' + w1 + ' 0v' + H + '" stroke="#1B3A8C" stroke-width="1"/><rect x="0.5" y="0.5" width="' + (W - 1) + '" height="' + (H - 1) + '" fill="none" stroke="#1B3A8C" stroke-width="1"/>');

    var provs = [].concat.apply([], list.map(function(h){ return h.provinces; }));
    out.push(name(A, list.map(function(h){ return h.name; }).join(', '), 44) + name(B, provs.length ? provs.join(', ') : list[0].name, Math.floor(w2 / 7.4)));
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '"><defs>' + clip('tlA', A) + clip('tlB', B) + clip('tlC', flat) + '</defs>' + out.join('') + '</svg>';
  }

  global.TLRReportMap = {
    prepare: function(input){
      var o = input.out, ends = [o.line[0], o.line[o.line.length - 1]];
      var rim = edge(o.coarse && o.coarse.line && o.coarse.line.length > 1 ? o.coarse.line : ends, input.p.buffer);
      var v = input.view = frame([].concat.apply(o.line.slice(), rim));
      v.edge = rim;
      return Promise.all([
        tiles(v).then(function(url){ v.base = url; }),
        locate(o.line).catch(function(e){ if(global.console) console.warn(e); return null; }).then(function(p){ input.place = p; })
      ]).then(function(){});
    }
  };
})(window);
