/* Transmission Line Optimal Router: the page. The engine is tlr-core.js and runs in a worker
   (tlr-worker.js); this file holds the form, the map (Leaflet on OpenStreetMap), the run and
   its progress, the results and the saved state.

   Saved state (the mini cache, scenario files, AI links) is the form's fields by their ids:
   start, finish, corridor, cell, moves, firstPass, approach, slope, slopeRolling, factorRolling, slopeHilly, factorHilly, slopeMountain, factorMountain, maxSlope,
   currency, buildCost, row, bendCost, clearance (round buildings), and fac_<land>, prc_<land>,
   avd_<land>, clr_<land> (clearance, not for building) for each
   land type (TLR.LAND keys), and the Towers tab's (towers.js, FIELDS). The reader's own land types (+ Add land type) are not form fields:
   they travel in the save's extra as custom, [{ name, factor, price, avoid, clear, col, polys }], and an
   AI link sets them with json={"land":[...]} (the adapter at the end).
   These names are what old saves and links are keyed on: never rename one. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var TLR = window.TLR, TWR = window.TWR, Towers = window.TLRTowers;
  var TOOL = 'transmission-line-router';

  /* ── Quick Starts: real corridors between two substations, their map data baked in qs/ ──
     Keep start, finish and bake the same as _build/qs.mjs. */
  var QUICK = {
    bunbury: { name: 'Bunbury', start: [-33.35077, 115.70126], finish: [-33.15301, 115.76628], bake: 4000,
               startName: 'Picton Substation', finishName: 'Kemerton Terminal',
               set: { corridor: 3, approach: 300, clearance: 15 } },
    hunter:  { name: 'Hunter Valley', start: [-32.39912, 150.94525], finish: [-32.53131, 151.07635], bake: 5000,
               startName: 'Bayswater Substation', finishName: 'Singleton Substation',
               set: { corridor: 4, approach: 300, clearance: 30 } },
    java:    { name: 'West Java', start: [-6.86437, 107.35376], finish: [-6.83953, 107.48860], bake: 4000,
               startName: 'GITET Saguling', finishName: 'Gardu Induk Padalarang Baru',
               set: { corridor: 3, approach: 300, clearance: 15 }, rupiah: 16000 }
  };
  // West Java is priced in rupiah: every amount is the page's default times 16,000, so the route
  // is the one the dollar figures find.
  Object.keys(QUICK).forEach(function (k) {
    var q = QUICK[k], R = q.rupiah;
    if (!R) return;
    q.set.currency = 'Rp';
    q.set.buildCost = grpInt(1000000 * R); q.set.bendCost = grpInt(100000 * R);
    q.set.twCost = grpInt(TWR.DEF.cost * R); q.set.twAvoidWire = grpInt(TWR.DEF.avoidWire * R);
    TLR.LAND.forEach(function (t) { q.set['prc_' + t.key] = grpInt(t.price * R); });
  });
  function grpInt(n) { return Math.round(n).toLocaleString('en'); }
  Object.keys(QUICK).forEach(function (k) {
    var q = QUICK[k];
    q.bbox = TLR.corridor(q.start, q.finish, q.bake).bbox;
  });
  // The page opens on the first Quick Start's values: these are the form's defaults.
  var DEF = { corridor: 3, cell: '0', moves: '2', firstPass: 'auto', approach: 500, slope: 'on', maxSlope: TLR.SLOPE_MAX,
              currency: '$', buildCost: 1000000, row: 40, bendCost: 100000, clearance: 15 };
  // The ground types added after the first release; a save made before them prices them as open land.
  var GROUND = ['rock', 'scree', 'sand'];

  /* ── Small formatters ── */
  function sym() { return $('currency').value || ''; }
  function num(id) { return SharedFmt.parseFormatted($(id).value); }
  function grp(n, dp) { return Number(n).toLocaleString('en', { minimumFractionDigits: dp || 0, maximumFractionDigits: dp || 0 }); }
  function money(v) {
    var a = Math.abs(v), s = sym();
    if (a >= 1e12) return s + (v / 1e12).toFixed(a >= 1e13 ? 1 : 2) + 'T';
    if (a >= 1e9) return s + (v / 1e9).toFixed(a >= 1e11 ? 0 : a >= 1e10 ? 1 : 2) + 'B';
    if (a >= 1e6) return s + (v / 1e6).toFixed(a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2) + 'M';
    if (a >= 1e3) return s + grp(v / 1e3, a >= 1e5 ? 0 : 1) + 'k';
    return s + grp(v, 0);
  }
  function km(m, dp) { return (m / 1000).toFixed(dp == null ? 2 : dp) + ' km'; }
  function pct(x, dp) { return (x * 100).toFixed(dp == null ? 0 : dp) + '%'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function cssVar(name) { return getComputedStyle(document.body).getPropertyValue(name).trim(); }
  function rgbOf(col) {
    var c = document.createElement('canvas').getContext('2d');
    c.fillStyle = '#000'; c.fillStyle = col;
    var h = c.fillStyle;
    if (h[0] === '#') return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    var m = h.match(/[\d.]+/g) || [0, 0, 0];
    return [+m[0], +m[1], +m[2]];
  }

  /* ── The land table ── */
  var LAND = TLR.LAND, TERRAIN = TLR.TERRAIN;
  function buildLandRows() {
    var host = $('landRows'), html = '';
    LAND.forEach(function (t) {
      html += '<div class="land-row" data-land="' + t.key + '">' +
        '<span class="land-avoid"><input type="checkbox" id="avd_' + t.key + '"' + (t.avoid ? ' checked' : '') + ' aria-label="Avoid ' + esc(t.name.toLowerCase()) + '"/></span>' +
        '<span class="land-name"><span class="land-sw" style="background:var(--tl-' + t.key + ')"></span>' + esc(t.name) + '</span>' +
        '<span class="land-cost"><input class="affix-input" id="fac_' + t.key + '" type="number" inputmode="decimal" min="0" max="20" step="0.05" value="' + t.factor + '" aria-label="' + esc(t.name) + ': build factor"/></span>' +
        '<span class="land-cost affix-wrap"><span class="prefix cur-sym">$</span><input class="affix-input" id="prc_' + t.key + '" type="text" inputmode="decimal" data-min="0" data-max="1000000" value="' + t.price + '" autocomplete="off" aria-label="' + esc(t.name) + ': land price a square metre"/></span>' +
        clearCell(' id="' + (t.key === 'building' ? 'clearance' : 'clr_' + t.key) + '"', t.key === 'building' ? DEF.clearance : '', t.name) +
        '</div>';
    });
    host.innerHTML = html;
    LAND.forEach(function (t) { SharedFmt.attachCurrencyInput($('prc_' + t.key), { maxDecimals: 2 }); });
  }
  // A row shows what counts for it: Factor and Price while the land is crossed at its cost, its
  // clearance (the margin kept round it, in metres) in their place once it is avoided. The hidden
  // fields keep their values. Buildings keep the clearance field they always had (clearance);
  // every other land type has clr_<key>, 0 by default.
  // attr: the input's id (' id="..."') or its extra class (a custom row's ' cust-clr').
  function clearCell(attr, v, name) {
    var cls = attr.indexOf(' id=') === 0 ? '' : attr;
    return '<span class="land-clr"><span class="clr-lbl" aria-hidden="true">Gap</span><span class="affix-wrap"><input class="affix-input has-suffix' + cls + '"' + (cls ? '' : attr) + ' type="number" inputmode="decimal" min="0" max="500" step="5" value="' + v + '" placeholder="0" aria-label="' + esc(name) + ': clearance kept round it, in metres"/><span class="suffix">m</span></span></span>';
  }
  function clearOn(el, on) {
    if (!el) return;
    el.disabled = !on;
  }
  function clearVal(el) { var v = parseFloat(el && el.value); return isFinite(v) ? Math.max(0, Math.min(500, v)) : 0; }
  function landInput() {
    var out = {};
    LAND.forEach(function (t) {
      var f = parseFloat($('fac_' + t.key).value);
      out[t.key] = { factor: isFinite(f) ? Math.max(0, f) : t.factor, price: Math.max(0, num('prc_' + t.key)), avoid: $('avd_' + t.key).checked };
      // Only a clearance that counts travels (set, on avoided land), so a run without one keys as it always did.
      var c = t.key === 'building' || !out[t.key].avoid ? 0 : clearVal($('clr_' + t.key));
      if (c > 0) out[t.key].clear = c;
    });
    return out;
  }

  /* ── The reader's own land types ──
     Each is a row under the map's land types: a name, a factor, a price and Avoid, as theirs,
     and areas drawn on a map (the pencil opens areamap.js). Where an area is drawn it takes the
     place of whatever OpenStreetMap shows under it, land, roads and buildings alike, and where
     two of them overlap the one lower in the list wins (TLR.paintCustom). Each keeps the colour
     it was given (col, one of NCOL tokens --tl-c0 ...), so removing one recolours none. */
  var NCOL = 8, custom = [];
  function cleanPolys(list) {
    var out = [];
    (Array.isArray(list) ? list : []).slice(0, 50).forEach(function (q) {
      if (!Array.isArray(q)) return;
      var r = [];
      q.slice(0, TLR.MAX_CUSTOM_CORNERS).forEach(function (pt) {
        if (!Array.isArray(pt)) return;
        var a = +pt[0], b = +pt[1];
        if (isFinite(a) && isFinite(b) && Math.abs(a) <= 85 && Math.abs(b) <= 180) r.push([+a.toFixed(6), +b.toFixed(6)]);
      });
      if (r.length >= 3) out.push(r);
    });
    return out;
  }
  function clampNum(v, lo, hi, d) { var x = typeof v === 'number' ? v : SharedFmt.parseFormatted(String(v == null ? '' : v)); return isFinite(x) && String(v).trim() !== '' ? Math.max(lo, Math.min(hi, x)) : d; }
  // One land type as saved, from whatever a save, a file or a link holds: missing or odd values take a default.
  function cleanCustom(c, i, used) {
    c = c && typeof c === 'object' ? c : {};
    var col = Number.isInteger(c.col) && c.col >= 0 ? c.col % NCOL : -1;
    if (col < 0 || used[col]) { col = 0; while (used[col] && col < NCOL - 1) col++; if (used[col]) col = i % NCOL; }
    used[col] = 1;
    return { name: String(c.name == null ? '' : c.name).replace(/\s+/g, ' ').trim().slice(0, 60) || 'Your land ' + (i + 1),
             factor: clampNum(c.factor, 0, 20, 1), price: clampNum(c.price, 0, 1000000, 0), avoid: c.avoid === true || c.avoid === 'true',
             clear: clampNum(c.clear, 0, 500, 0), col: col, polys: cleanPolys(c.polys || c.areas) };
  }
  function setCustom(list) {
    var used = {};
    custom = (Array.isArray(list) ? list : []).slice(0, TLR.MAX_CUSTOM).map(function (c, i) { return cleanCustom(c, i, used); });
    renderCustom();
  }
  function custColour(c) { return cssVar('--tl-c' + (c.col % NCOL)); }
  function areaSummary(c) {
    var F = TLRAreaMap.figures(c.polys);
    return F.n ? F.n + (F.n === 1 ? ' area, ' : ' areas, ') + TLRAreaMap.areaText(F.m2) + (F.n > 1 ? ' in all' : '') : 'No area drawn yet. Draw it on the map with the pencil.';
  }
  function renderCustom() {
    var host = $('customRows'), html = '';
    custom.forEach(function (c, i) {
      var nm = esc(c.name);
      html += '<div class="land-row cust-row' + (c.avoid ? ' is-avoided' : '') + '" data-i="' + i + '">' +
        '<span class="land-avoid"><input type="checkbox" class="cust-avd"' + (c.avoid ? ' checked' : '') + ' aria-label="Avoid ' + nm + '"/></span>' +
        '<span class="land-name"><span class="land-sw" style="background:var(--tl-c' + (c.col % NCOL) + ')"></span>' +
        '<input class="txt-input cust-name" type="text" maxlength="60" autocomplete="off" spellcheck="false" value="' + nm + '" aria-label="Name of this land type"/></span>' +
        '<span class="land-cost"><input class="affix-input cust-fac" type="number" inputmode="decimal" min="0" max="20" step="0.05" value="' + c.factor + '" aria-label="' + nm + ': build factor"/></span>' +
        '<span class="land-cost affix-wrap"><span class="prefix cur-sym">' + esc(sym()) + '</span><input class="affix-input cust-prc" type="text" inputmode="decimal" data-min="0" data-max="1000000" value="' + grp(c.price, c.price % 1 ? 2 : 0) + '" autocomplete="off" aria-label="' + nm + ': land price a square metre"/></span>' +
        clearCell(' cust-clr', c.clear || '', c.name) +
        '<span class="cust-sub' + (c.polys.length ? '' : ' is-empty') + '"><span class="cust-areas">' + esc(areaSummary(c)) + '</span>' +
        SharedIcon.button('edit', 'Draw ' + c.name + ' on the map', 'cust-draw' + (c.polys.length ? '' : ' is-empty')) +
        SharedIcon.button('trash', 'Remove ' + c.name, 'cust-del') + '</span>' +
        '</div>';
    });
    host.innerHTML = html;
    host.querySelectorAll('.cust-prc').forEach(function (el) { SharedFmt.attachCurrencyInput(el, { maxDecimals: 2 }); });
    custom.forEach(function (c, i) { clearOn(host.querySelectorAll('.cust-clr')[i], c.avoid); });
    host.querySelectorAll('.cur-sym').forEach(function (el) { el.hidden = !sym(); });
    $('addLandBtn').disabled = custom.length >= TLR.MAX_CUSTOM;
    $('addLandBtn').title = custom.length >= TLR.MAX_CUSTOM ? TLR.MAX_CUSTOM + ' land types of your own at most' : 'A land type of your own, drawn on the map';
    drawCustom();
  }
  // What a row's inputs say, into its land type, before the form's own listener sees the change.
  function readCustomRow(row) {
    var c = custom[+row.getAttribute('data-i')];
    if (!c) return;
    var nm = row.querySelector('.cust-name').value.replace(/\s+/g, ' ').trim().slice(0, 60);
    c.name = nm || 'Your land ' + (+row.getAttribute('data-i') + 1);
    var f = parseFloat(row.querySelector('.cust-fac').value);
    c.factor = isFinite(f) ? Math.max(0, Math.min(20, f)) : 1;
    c.price = Math.max(0, Math.min(1000000, SharedFmt.parseFormatted(row.querySelector('.cust-prc').value) || 0));
    c.clear = clearVal(row.querySelector('.cust-clr'));
    c.avoid = row.querySelector('.cust-avd').checked;
    row.classList.toggle('is-avoided', c.avoid);
    clearOn(row.querySelector('.cust-clr'), c.avoid);
  }
  function addCustom() {
    if (custom.length >= TLR.MAX_CUSTOM) return;
    var used = {};
    custom.forEach(function (c) { used[c.col] = 1; });
    var f = parseFloat($('fac_open').value);
    custom.push(cleanCustom({ name: 'Your land ' + (custom.length + 1), factor: isFinite(f) ? f : 1, price: num('prc_open'), avoid: false }, custom.length, used));
    renderCustom();
    changed();
    var rows = $('customRows').querySelectorAll('.cust-name');
    if (rows.length) { rows[rows.length - 1].focus(); rows[rows.length - 1].select(); }
  }
  function removeCustom(i) {
    var c = custom[i];
    if (!c) return;
    if (c.polys.length && !window.confirm('Remove ' + c.name + ' and its ' + (c.polys.length === 1 ? 'area' : c.polys.length + ' areas') + '?')) return;
    custom.splice(i, 1);
    renderCustom();
    changed();
  }
  function drawCustomAreas(i) {
    var c = custom[i];
    if (!c || !window.TLRAreaMap) return;
    readEnd('start'); readEnd('finish');
    var a = ends.start ? [ends.start.lat, ends.start.lon] : null, b = ends.finish ? [ends.finish.lat, ends.finish.lon] : null;
    TLRAreaMap.open({
      title: 'Draw ' + c.name + ' on the map', colour: custColour(c), polys: c.polys,
      ends: { start: a, finish: b }, ring: a && b ? corridorRing(a, b) : null, lineColour: cssVar('--tl-straight'),
      view: map ? { center: [map.getCenter().lat, map.getCenter().lng], zoom: map.getZoom() } : null,
      others: custom.filter(function (o) { return o !== c; }).map(function (o) { return { name: o.name, colour: custColour(o), polys: o.polys }; })
    }).then(function (polys) {
      if (!polys || custom.indexOf(c) < 0) return;
      c.polys = cleanPolys(polys);
      renderCustom();
      changed();
    });
  }
  // The land types that have areas, for the run: only they reach the cost grid.
  function customInput() {
    return custom.filter(function (c) { return c.polys.length; }).map(function (c) {
      var o = { name: c.name, factor: c.factor, price: c.price, avoid: c.avoid, col: c.col, polys: c.polys };
      if (c.avoid && c.clear > 0) o.clear = c.clear;
      return o;
    });
  }
  function customSave() {
    return custom.map(function (c) { return { name: c.name, factor: c.factor, price: c.price, avoid: c.avoid, clear: c.clear, col: c.col, polys: c.polys }; });
  }
  // A land type's name and colour token from a run's table (custom types sit after LAND's).
  function tKey(i, tbl) { return i < LAND.length ? LAND[i].key : 'c' + ((((tbl && tbl[i] && tbl[i].col) | 0) % NCOL + NCOL) % NCOL); }
  function tName(i, tbl) { return i < LAND.length ? LAND[i].name : (tbl && tbl[i] && tbl[i].name) || 'Your own land'; }
  function tLower(i, tbl) { return i < LAND.length ? LAND[i].name.toLowerCase() : tName(i, tbl); }
  function tKind(i) { return i < LAND.length ? LAND[i].kind : 'area'; }

  /* ── The ends ──
     Each end is its field (what saved state keeps) and, once known, a point and a name.
     A field that reads as "latitude, longitude" is the point itself; anything else is a
     place: suggestions show as the reader types, and the field becomes a point once one is
     picked (or found when the reader presses Enter, find, or runs). */
  var ends = { start: null, finish: null };     // { lat, lon, name }
  var labels = { start: '', finish: '' };       // the place names, kept with the save
  var COORD = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;
  function parseCoord(s) {
    var m = COORD.exec(String(s || ''));
    if (!m) return null;
    var lat = +m[1], lon = +m[2];
    return Math.abs(lat) <= 85 && Math.abs(lon) <= 180 ? [lat, lon] : null;
  }
  function coordText(lat, lon) { return lat.toFixed(5) + ', ' + lon.toFixed(5); }
  function setEnd(which, lat, lon, name, quiet) {
    ends[which] = { lat: lat, lon: lon, name: name || '' };
    labels[which] = name || '';
    $(which).value = coordText(lat, lon);
    showEndSub(which);
    placeMarker(which);
    if (!quiet) changed();
  }
  function showEndSub(which, msg, bad) {
    var el = $(which + 'Sub');
    el.classList.toggle('neg', !!bad);
    if (msg != null) { el.textContent = msg; return; }
    el.textContent = ends[which] && ends[which].name ? ends[which].name : '';
  }
  // The field as typed: a point now, or a place to look up later.
  function readEnd(which) {
    var c = parseCoord($(which).value);
    if (c) {
      var keep = ends[which] && Math.abs(ends[which].lat - c[0]) < 1e-6 && Math.abs(ends[which].lon - c[1]) < 1e-6;
      ends[which] = { lat: c[0], lon: c[1], name: keep ? ends[which].name : labels[which] || '' };
    } else ends[which] = null;
  }

  /* Place search, as a map app does it: suggestions under the field as the reader types,
     the likeliest first. Photon (komoot's search over OpenStreetMap, free and keyless, made
     for search-as-you-type) answers; its results are biased toward the other end, or this
     end, or the map, then ranked again here: a city or town before a street of the same
     name, and a place near the other end before one across the world. Typing "Brisbane"
     with A on the Sunshine Coast puts Brisbane, Queensland first, not Brisbane, California.
     Nominatim stays as the fallback for Enter and the magnifier when Photon does not answer
     (its usage policy forbids search-as-you-type, so it is never called while typing). */
  var PHOTON = 'https://photon.komoot.io/api/';
  // How much a kind of place weighs: settlements and substations first, streets and shops last.
  var KIND_W = { country: 6, state: 5.2, city: 5, county: 4, town: 4.2, district: 3.4, village: 3.2, suburb: 3, locality: 2.6, hamlet: 2.4, island: 3.2, substation: 3.8, plant: 3.2, airport: 3.4, aerodrome: 3.4 };
  function kindOf(pr) {
    if (pr.osm_key === 'power') return pr.osm_value === 'substation' ? 'substation' : pr.osm_value === 'plant' ? 'plant' : 'power';
    if (pr.osm_key === 'aeroway') return pr.osm_value;
    if (pr.osm_key === 'place') return pr.osm_value;
    return pr.type || pr.osm_value || '';
  }
  // The point the search leans toward: the other end, else this one, else the map's centre.
  function biasFor(which) {
    var other = ends[which === 'start' ? 'finish' : 'start'];
    if (other) return { lat: other.lat, lon: other.lon, w: 1 };
    if (ends[which]) return { lat: ends[which].lat, lon: ends[which].lon, w: 0.8 };
    if (map) { var c = map.getCenter(); return { lat: c.lat, lon: c.lng, w: 0.5, zoom: map.getZoom() }; }
    return null;
  }
  function distKm(a, b) {
    var r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function photon(q, bias, signal) {
    var url = PHOTON + '?limit=10&lang=en&q=' + encodeURIComponent(q);
    if (bias) url += '&lat=' + bias.lat.toFixed(4) + '&lon=' + bias.lon.toFixed(4) + '&zoom=' + (bias.zoom ? Math.max(4, Math.min(12, bias.zoom)) : 9) + '&location_bias_scale=0.4';
    return fetch(url, { signal: signal }).then(function (r) {
      if (!r.ok) throw new Error('Place search answered ' + r.status);
      return r.json();
    }).then(function (fc) { return rank(q, (fc && fc.features) || [], bias); });
  }
  function rank(q, feats, bias) {
    var ql = q.trim().toLowerCase(), seen = {}, out = [];
    feats.forEach(function (f, i) {
      var pr = f.properties || {}, g = f.geometry && f.geometry.coordinates;
      if (!g || !pr.name) return;
      var lat = +g[1], lon = +g[0], kind = kindOf(pr);
      // A street or a small place also names its suburb, so two of one name tell apart.
      var small = kind !== 'country' && kind !== 'state' && kind !== 'city' && kind !== 'county';
      var where = [small ? pr.district || pr.locality : '', pr.city || pr.county, pr.state, pr.country].filter(function (x, j, all) { return x && x !== pr.name && all.indexOf(x) === j; });
      var key = (pr.name + '|' + where.join('|')).toLowerCase();
      if (seen[key] && distKm(seen[key], { lat: lat, lon: lon }) < 15) return;
      seen[key] = { lat: lat, lon: lon };
      var nl = pr.name.toLowerCase();
      var score = (KIND_W[kind] || 1.5) - 0.25 * i +
        (nl === ql ? 2 : nl.indexOf(ql) === 0 ? 1.5 : nl.indexOf(ql) >= 0 ? 0.5 : 0);
      var d = bias ? distKm(bias, { lat: lat, lon: lon }) : 0;
      if (bias) score -= 1.5 * bias.w * Math.log10(1 + d / 50);
      var kindLabel = kind === 'substation' ? 'Substation' : kind === 'plant' ? 'Power station' : '';
      out.push({ lat: lat, lon: lon, main: pr.name, sub: (kindLabel ? kindLabel + ' · ' : '') + where.join(', '),
                 name: [pr.name].concat(where).join(', '), score: score, d: d, near: !!bias && bias.w === 1 });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, 6);
  }
  // Nominatim: the fallback, one request at a time, only when asked.
  var geoBusy = {};
  function geocode(q) {
    var url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=' + encodeURIComponent(q);
    return fetch(url, { headers: { 'Accept-Language': 'en' } }).then(function (r) {
      if (!r.ok) throw new Error('Place search answered ' + r.status);
      return r.json();
    }).then(function (list) {
      return (list || []).map(function (x) { var n = shortName(x.display_name); return { lat: +x.lat, lon: +x.lon, name: n, main: n.split(',')[0], sub: n.split(',').slice(1).join(',').trim() }; });
    });
  }
  function shortName(n) { return String(n || '').split(',').slice(0, 3).join(',').trim(); }

  // The suggestions under a field, kept per end so Enter and the arrows know what is shown.
  var sugg = { start: null, finish: null }, suggTimer = {}, suggSeq = { start: 0, finish: 0 }, suggCtl = {};
  function suggest(which) {
    clearTimeout(suggTimer[which]);
    var raw = $(which).value.trim();
    if (raw.length < 2 || parseCoord(raw)) { hideList(which); return; }
    suggTimer[which] = setTimeout(function () {
      if (suggCtl[which]) suggCtl[which].abort();
      var ctl = window.AbortController ? new AbortController() : null, seq = ++suggSeq[which];
      suggCtl[which] = ctl;
      photon(raw, biasFor(which), ctl && ctl.signal).then(function (list) {
        if (seq !== suggSeq[which]) return;
        if ($(which).value.trim() !== raw || document.activeElement !== $(which)) return;
        if (!list.length) { showEmpty(which, 'No place found yet. Keep typing, or click the map.'); return; }
        showList(which, list, -1);
      }, function (e) { if (!e || e.name !== 'AbortError') hideList(which); });
    }, 220);
  }
  function findEnd(which) {
    var raw = $(which).value.trim();
    clearTimeout(suggTimer[which]);
    var shown = sugg[which];
    if (shown && shown.list.length && !$(which + 'List').hidden) {
      var pick = shown.list[Math.max(0, shown.at)];
      pickEnd(which, pick);
      return Promise.resolve(true);
    }
    closeLists();
    if (!raw) { showEndSub(which, 'Type a place, or a latitude and longitude.', true); return Promise.resolve(false); }
    var c = parseCoord(raw);
    if (c) { setEnd(which, c[0], c[1], labels[which]); return Promise.resolve(true); }
    if (geoBusy[which]) return Promise.resolve(false);
    geoBusy[which] = true;
    showEndSub(which, 'Searching OpenStreetMap…');
    return photon(raw, biasFor(which)).catch(function () { return geocode(raw); }).then(function (list) {
      geoBusy[which] = false;
      if (!list.length) { showEndSub(which, 'No place found for “' + raw.slice(0, 60) + '”. Try a town, or click the map.', true); return false; }
      setEnd(which, list[0].lat, list[0].lon, list[0].name);
      if (list.length > 1 && document.activeElement === $(which)) showList(which, list, 0);
      return true;
    }, function () {
      geoBusy[which] = false;
      showEndSub(which, 'Place search did not answer. Type a latitude and longitude, or click the map.', true);
      return false;
    });
  }
  function pickEnd(which, x) {
    setEnd(which, x.lat, x.lon, x.name);
    closeLists();
    fitEnds();
  }
  var PIN = '<svg class="end-opt-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s6.5-6.1 6.5-11.2A6.5 6.5 0 0 0 5.5 9.8C5.5 14.9 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.3"/></svg>';
  function markMatch(text, q) {
    var i = text.toLowerCase().indexOf(q.toLowerCase());
    if (!q || i < 0) return esc(text);
    return esc(text.slice(0, i)) + '<b>' + esc(text.slice(i, i + q.length)) + '</b>' + esc(text.slice(i + q.length));
  }
  function showList(which, list, at) {
    var el = $(which + 'List'), q = $(which).value.trim();
    sugg[which] = { list: list, at: at };
    el.innerHTML = list.map(function (x, i) {
      return '<div class="combo-opt end-opt" role="option" id="' + which + 'Opt' + i + '" aria-selected="' + (i === at) + '" data-i="' + i + '">' + PIN +
        '<span class="combo-text"><span class="combo-main">' + markMatch(x.main, parseCoord(q) ? '' : q) + '</span>' +
        (x.sub ? '<span class="combo-sub">' + esc(x.sub) + '</span>' : '') + '</span></div>';
    }).join('');
    el.hidden = false;
    $(which).setAttribute('aria-expanded', 'true');
    markAt(which);
    Array.prototype.forEach.call(el.children, function (o) {
      o.addEventListener('mousedown', function (e) {
        e.preventDefault();
        pickEnd(which, list[+o.getAttribute('data-i')]);
      });
    });
  }
  function showEmpty(which, msg) {
    var el = $(which + 'List');
    sugg[which] = null;
    el.innerHTML = '<div class="combo-empty">' + esc(msg) + '</div>';
    el.hidden = false;
    $(which).setAttribute('aria-expanded', 'true');
  }
  function markAt(which) {
    var s = sugg[which], el = $(which + 'List');
    if (!s) return;
    Array.prototype.forEach.call(el.children, function (o, i) {
      var on = i === s.at;
      o.classList.toggle('focused', on);
      o.setAttribute('aria-selected', String(on));
      if (on) o.scrollIntoView({ block: 'nearest' });
    });
    if (s.at >= 0) $(which).setAttribute('aria-activedescendant', which + 'Opt' + s.at); else $(which).removeAttribute('aria-activedescendant');
  }
  function moveAt(which, step) {
    var s = sugg[which];
    if (!s || $(which + 'List').hidden) return false;
    var n = s.list.length;
    s.at = s.at < 0 ? (step > 0 ? 0 : n - 1) : (s.at + step + n) % n;
    markAt(which);
    return true;
  }
  function hideList(which) {
    $(which + 'List').hidden = true;
    sugg[which] = null;
    $(which).setAttribute('aria-expanded', 'false');
    $(which).removeAttribute('aria-activedescendant');
  }
  function closeLists() { ['start', 'finish'].forEach(hideList); }
  document.addEventListener('mousedown', function (e) { if (!e.target.closest('.end-wrap')) closeLists(); });

  /* ── Tabs ── */
  function showTab(nm) {
    document.querySelectorAll('.ctrl-tab').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === nm); });
    document.querySelectorAll('.ctrl-panel').forEach(function (p) { p.classList.toggle('active', p.id === 'tab-' + nm); });
  }
  document.querySelectorAll('.ctrl-tab').forEach(function (b) {
    b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); });
  });

  /* ── The map ── */
  var map = null, markers = {}, layers = {}, pics = { land: null, front: null, elev: null }, picking = null;
  function initMap() {
    if (!window.L) { $('mapSub').textContent = 'The map library did not load. Check the connection and reload.'; $('mapSub').classList.add('neg'); return; }
    map = L.map('map', { zoomControl: true, attributionControl: true, preferCanvas: false, worldCopyJump: true }).setView([-33.25, 115.73], 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
    }).addTo(map);
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    map.createPane('pics'); map.getPane('pics').style.zIndex = 350;
    map.on('click', function (e) {
      if (!picking) return;
      var which = picking;
      setPicking(null);
      setEnd(which, e.latlng.lat, e.latlng.lng, '');
    });
  }
  function markerIcon(which) {
    return L.divIcon({ className: '', html: '<div class="tl-marker' + (which === 'finish' ? ' b' : '') + '">' + (which === 'finish' ? 'B' : 'A') + '</div>', iconSize: [26, 26], iconAnchor: [13, 13] });
  }
  function placeMarker(which) {
    if (!map) return;
    var e = ends[which];
    if (!e) { if (markers[which]) { map.removeLayer(markers[which]); markers[which] = null; } drawStraight(); return; }
    if (!markers[which]) {
      markers[which] = L.marker([e.lat, e.lon], { icon: markerIcon(which), draggable: true, keyboard: true, title: which === 'start' ? 'Start' : 'Finish', zIndexOffset: 1000 }).addTo(map);
      markers[which].on('dragend', function () {
        var ll = markers[which].getLatLng();
        setEnd(which, ll.lat, ll.lng, '');
      });
    } else markers[which].setLatLng([e.lat, e.lon]);
    drawStraight();
  }
  function drawStraight() {
    if (!map) return;
    if (layers.straight) { map.removeLayer(layers.straight); layers.straight = null; }
    if (layers.corridor) { map.removeLayer(layers.corridor); layers.corridor = null; }
    if (!ends.start || !ends.finish) return;
    var a = [ends.start.lat, ends.start.lon], b = [ends.finish.lat, ends.finish.lon];
    layers.straight = L.polyline([a, b], { color: cssVar('--tl-straight'), weight: 2, dashArray: '6 6', opacity: 0.9, interactive: false }).addTo(map);
    layers.corridor = L.polygon(corridorRing(a, b), { color: cssVar('--tl-straight'), weight: 1, opacity: 0.6, fill: false, dashArray: '2 5', interactive: false }).addTo(map);
  }
  // The corridor's outline: every point within its width of the straight line.
  function corridorRing(a, b) {
    var cor = TLR.corridor(a, b, (+$('corridor').value || 3) * 1000), P = cor.P, ring = [];
    var ang = Math.atan2(cor.b[1] - cor.a[1], cor.b[0] - cor.a[0]), r = cor.buffer;
    for (var i = 0; i <= 24; i++) { var t = ang + Math.PI / 2 + Math.PI * i / 24; ring.push(P.inv(cor.b[0] + r * Math.cos(t), cor.b[1] + r * Math.sin(t))); }
    for (i = 0; i <= 24; i++) { t = ang - Math.PI / 2 + Math.PI * i / 24; ring.push(P.inv(cor.a[0] + r * Math.cos(t), cor.a[1] + r * Math.sin(t))); }
    return ring;
  }
  // The reader's own areas over the route map, outlined in their colours, avoided ones striped
  // by the land picture once a route is found.
  function drawCustom() {
    if (!map) return;
    if (layers.custom) { map.removeLayer(layers.custom); layers.custom = null; }
    var g = L.layerGroup();
    custom.forEach(function (c) {
      c.polys.forEach(function (q) {
        L.polygon(q, { color: custColour(c), weight: 2, opacity: 0.95, fillOpacity: 0.08, dashArray: c.avoid ? '6 4' : null })
          .bindTooltip(c.name + (c.avoid ? ' (avoided)' : ''), { sticky: true }).addTo(g);
      });
    });
    layers.custom = g.addTo(map);
    if (layers.route) { if (layers.halo) layers.halo.bringToFront(); layers.route.bringToFront(); if (layers.avoid) layers.avoid.bringToFront(); }
  }
  function setPicking(which) {
    picking = which;
    document.querySelectorAll('.end-pick').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-end') === which)); });
    if (map) map.getContainer().classList.toggle('picking', !!which);
    $('pickHint').hidden = !which;
    $('pickHint').textContent = which === 'start' ? 'Click the map to place the start (A)' : which === 'finish' ? 'Click the map to place the finish (B)' : '';
    if (which) $('mapCard').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function fitEnds() {
    if (!map) return;
    var pts = [];
    if (layers.route && !isStale()) pts = layers.route.getLatLngs();
    else if (ends.start && ends.finish) {
      var cor = TLR.corridor([ends.start.lat, ends.start.lon], [ends.finish.lat, ends.finish.lon], (+$('corridor').value || 3) * 1000);
      pts = [[cor.bbox[0], cor.bbox[1]], [cor.bbox[2], cor.bbox[3]]];
    } else if (ends.start) { map.setView([ends.start.lat, ends.start.lon], 12); return; }
    else if (ends.finish) { map.setView([ends.finish.lat, ends.finish.lon], 12); return; }
    if (pts.length) map.fitBounds(L.latLngBounds(pts), { padding: [28, 28] });
  }
  // A picture over the map, kept as one <img> whose source is replaced.
  function showPic(kind, w, h, px, bounds, tint) {
    if (!map) return;
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var ctx = cv.getContext('2d'), img = new ImageData(new Uint8ClampedArray(px), w, h);
    ctx.putImageData(img, 0, 0);
    if (tint) { ctx.globalCompositeOperation = 'source-in'; ctx.fillStyle = tint; ctx.fillRect(0, 0, w, h); }
    var url = cv.toDataURL();
    if (!pics[kind]) pics[kind] = L.imageOverlay(url, bounds, { pane: 'pics', className: kind === 'elev' ? 'tl-elev' : 'tl-pic', opacity: kind === 'front' ? 0.32 : kind === 'elev' ? 0.72 : 0.62, interactive: false });
    else { pics[kind].setUrl(url); pics[kind].setBounds(L.latLngBounds(bounds)); }
    syncPics();
  }
  function syncPics() {
    if (!map) return;
    var want = { land: $('showLand').checked && !running, front: running || $('showFront').checked, elev: !!lastElev && elevBox.checked && !running };
    ['land', 'front', 'elev'].forEach(function (k) {
      if (!pics[k]) return;
      var on = want[k], has = map.hasLayer(pics[k]);
      if (on && !has) pics[k].addTo(map); else if (!on && has) map.removeLayer(pics[k]);
    });
    $('legend').hidden = !(want.land && pics.land) && !(want.elev && pics.elev);
    var wasElev = legendElev; legendElev = !!(want.elev && pics.elev);
    if (wasElev !== legendElev) { drawLegend(); drawShare(); }
  }
  // The ground's height over the corridor, with the towers on: the worker's picture, painted in
  // the theme's colours. Shown in place of the land, whose colours it would muddle.
  // Its box, ticked from the start, stands in the card while the towers are on, so that a Share
  // link of the map carries it, and shows once there is a picture. Without the towers it waits at
  // the end of the page: the link carries the card's boxes, and stays what it was.
  var lastElev = null, legendElev = false, elevWrap = $('showElevWrap'), elevBox = $('showElev'), elevHome = elevWrap.parentNode, elevNext = elevWrap.nextSibling, landWas = true;
  function placeElev() {
    var on = $('towersOn').checked || !!lastElev;
    if (on !== elevHome.contains(elevWrap)) { if (on) elevHome.insertBefore(elevWrap, elevNext); else document.body.appendChild(elevWrap); }
    elevWrap.hidden = !lastElev;
  }
  function paintElev() { if (lastElev) showPic('elev', lastElev.w, lastElev.h, Towers.paint(lastElev), lastElev.bounds); }
  function setElev(pic) {
    var had = !!lastElev;
    lastElev = pic || null;
    if (pic) { if (!had) landWas = $('showLand').checked; if (elevBox.checked) $('showLand').checked = false; paintElev(); }
    else {
      if (pics.elev && map) map.removeLayer(pics.elev);
      pics.elev = null;
      if (had && landWas) $('showLand').checked = true;
    }
    placeElev(); syncPics();
  }
  // The first pass's path, dotted under the route: where the detailed search was sent.
  var first = null;
  function clearFirst() { if (layers.first) { map.removeLayer(layers.first); layers.first = null; } first = null; legendLines(); }
  function drawFirst(line) {
    if (!map) return;
    if (layers.first) map.removeLayer(layers.first);
    first = line;
    layers.first = L.polyline(line, { color: cssVar('--tl-straight'), weight: 3, dashArray: '1 7', lineCap: 'round', opacity: 0.95, interactive: true }).addTo(map);
    layers.first.bindTooltip('First pass round the sea and parks', { sticky: true });
    if (layers.route) layers.route.bringToFront();
    legendLines();
  }
  function clearRoute() {
    ['route', 'halo', 'avoid', 'angles', 'towers', 'spot'].forEach(function (k) { if (layers[k]) { map.removeLayer(layers[k]); layers[k] = null; } });
  }
  /* The towers over the route: a dot each, smaller from far out so the route still reads, in the
     colour of its kind, ringed red where a limit is broken. Pointed at in the profile or the
     schedule, one is picked out (spotTower). */
  var TOWER_COL = { straight: '--tl-route', tension: '--tl-tension', angle: '--tl-angle', end: '--tl-angle' };
  function towerR() { var z = map.getZoom(); return z >= 15 ? 6 : z >= 14 ? 5 : z >= 13 ? 4 : z >= 12 ? 3 : 2.2; }
  function towerStyle(q, broken) {
    var st = q.kind === 'straight', c = TOWER_COL[q.kind];
    return { radius: towerR() + (st ? -0.4 : 1), color: cssVar(broken ? '--negative' : st ? '--tl-route' : '--tl-route-halo'), weight: broken ? 2.5 : st ? 1.6 : 1.2, fillColor: cssVar(st ? '--tl-route-halo' : c), fillOpacity: 1, opacity: 1 };
  }
  function drawTowers() {
    if (!map || !Towers.ok(out)) return;
    if (layers.towers) map.removeLayer(layers.towers);
    var t = out.towers, bad = {}, g = L.layerGroup(), many = t.list.length > 800 ? L.canvas({ padding: 0.3 }) : undefined;
    t.breaks.forEach(function (b) { bad[b.tower != null ? b.tower : b.span] = 1; });
    t.list.forEach(function (q, k) {
      var o = towerStyle(q, bad[k]); if (many) o.renderer = many;
      L.circleMarker([q.lat, q.lon], o).bindTooltip(function () { return esc(Towers.towerText(k)); }).on('mouseover', function () { Towers.mark(k); }).on('click', function () { Towers.mark(k, true); }).addTo(g);
    });
    layers.towers = g.addTo(map);
  }
  function spotTower(k, go) {
    if (!map) return;
    if (layers.spot) { map.removeLayer(layers.spot); layers.spot = null; }
    if (k < 0 || !Towers.ok(out)) return;
    var q = out.towers.list[k];
    layers.spot = L.circleMarker([q.lat, q.lon], { radius: towerR() + 6, color: cssVar('--accent2'), weight: 3.5, fillColor: cssVar('--accent2'), fillOpacity: 0.25, interactive: false }).addTo(map);
    if (go && !map.getBounds().contains([q.lat, q.lon])) map.panTo([q.lat, q.lon]);
  }
  function drawRoute(line) {
    if (!map) return;
    clearRoute();
    layers.halo = L.polyline(line, { color: cssVar('--tl-route-halo'), weight: 8, opacity: 0.85, interactive: false }).addTo(map);
    layers.route = L.polyline(line, { color: cssVar('--tl-route'), weight: 4, opacity: 1, lineJoin: 'round' }).addTo(map);
    layers.route.bindTooltip('Least-cost route', { sticky: true });
    // The stretches across avoided land (where nothing in the corridor goes round), in the danger colour.
    var runs = avoidRuns();
    if (runs.length) {
      layers.avoid = L.polyline(runs, { color: cssVar('--negative'), weight: 4, opacity: 1, lineJoin: 'round' }).addTo(map);
      layers.avoid.bindTooltip('Across avoided land', { sticky: true });
    }
    legendLines();
    var group = L.layerGroup();
    for (var i = 1; i < line.length - 1 && !Towers.ok(out); i++) {       // with towers, the angle towers are drawn there
      L.marker(line[i], { icon: L.divIcon({ className: '', html: '<div class="tl-angle"></div>', iconSize: [9, 9], iconAnchor: [4.5, 4.5] }), interactive: true, keyboard: false })
        .bindTooltip('Angle point ' + i).addTo(group);
    }
    layers.angles = group.addTo(map);
    drawTowers();
    Object.keys(markers).forEach(function (k) { if (markers[k]) markers[k].setZIndexOffset(1000); });
  }
  // The theme changes the route's colours, which Leaflet holds as attributes.
  function recolour() {
    if (layers.route) layers.route.setStyle({ color: cssVar('--tl-route') });
    if (layers.halo) layers.halo.setStyle({ color: cssVar('--tl-route-halo') });
    if (layers.avoid) layers.avoid.setStyle({ color: cssVar('--negative') });
    if (layers.first) layers.first.setStyle({ color: cssVar('--tl-straight') });
    drawStraight();
    drawCustom();
    if (lastLand) paintLand();
    if (lastElev) paintElev();
    drawTowers(); Towers.redraw();
    drawShare();
  }
  new MutationObserver(function () { recolour(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  /* ── Land colours for the worker's picture, and the legend ── */
  function landColours(tbl) {
    var n = Math.max(LAND.length, tbl ? tbl.length : 0), out = [];
    for (var i = 0; i < n; i++) {
      var key = tKey(i, tbl), c = rgbOf(cssVar('--tl-' + key));
      out.push([c[0], c[1], c[2], key === 'open' ? 0 : i >= LAND.length ? 185 : 150]);
    }
    return out;
  }
  var lastLand = null;
  // Open land is left clear; avoided land is striped, so it reads as closed at a glance.
  function paintLand() {
    if (!lastLand) return;
    var cols = landColours(lastLand.table), grey = [128, 128, 128, 150], steepC = rgbOf(cssVar('--tl-steep')), w = lastLand.w, h = lastLand.h, types = lastLand.types, off = lastLand.off;
    var px = new Uint8ClampedArray(w * h * 4);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var j = y * w + x, t = types[j];
      if (t === 255) continue;
      // Too steep (off 2): striped in the steep colour over whatever land it is.
      var c = off[j] === 2 ? [steepC[0], steepC[1], steepC[2], 150] : cols[t] || grey, o = j * 4, stripe = off[j] && ((x + y) % 6) < 3;
      if (!off[j] && !c[3]) continue;
      var k = stripe ? 0.55 : 1;
      px[o] = c[0] * k; px[o + 1] = c[1] * k; px[o + 2] = c[2] * k; px[o + 3] = off[j] ? 215 : c[3];
    }
    showPic('land', w, h, px, lastLand.bounds);
  }
  /* ── The key, grouped (the Capacity Expansion Planner's): the lines, the land, what the line
     crosses and what it avoids, each row led by its name. The map's picture draws the same key. */
  function avoidRuns() { return out && out.found && out.avoidRuns ? out.avoidRuns : []; }
  function keyGroups(present, table, steep, withOpen) {
    var lines = [{ line: '', label: 'Route' }].concat(avoidRuns().length ? [{ line: 'avoid', label: 'Across avoided land' }] : []).concat(first ? [{ line: 'first', label: 'First pass' }] : []).concat([{ line: 'straight', label: 'Straight line' }]);
    var land = [], cross = [], avoid = [];
    var tbl = table || (lastLand && lastLand.table);
    (present || []).forEach(function (n, i) {
      if (!n) return;
      var key = tKey(i, tbl);
      if (key === 'open' && !withOpen) return;
      var off = table && table[i] && table[i].avoid, it = { key: key, label: tName(i, tbl), off: off };
      (off ? avoid : tKind(i) === 'line' ? cross : land).push(it);
    });
    if (steep && out && out.terrain && out.terrain.limit > 0) avoid.push({ key: 'steep', label: 'Steeper than ' + grp(out.terrain.limit) + '%', off: true });
    var tc = Towers.ok(out) ? Towers.count(out.towers) : {}, towers = ['straight', 'tension', 'angle'].filter(function (k) { return tc[k]; }).map(function (k) { return { tower: k, label: Towers.KIND[k] }; });
    return [{ name: 'Lines', items: lines, lines: true }, { name: 'Towers', items: towers }, { name: 'Land', items: land }, { name: 'Crossings', items: cross }, { name: 'Avoided', items: avoid }]
      .filter(function (g) { return g.items.length; });
  }
  function keyHtml(it) {
    if (it.tower) return '<span class="lg-key"><span class="tw-dot ' + it.tower + '"></span>' + esc(it.label) + '</span>';
    if (it.line != null) return '<span class="lg-key"><span class="lg-line' + (it.line ? ' ' + it.line : '') + '"></span>' + esc(it.label) + '</span>';
    // Open land is left unpainted on the map, so its key is an empty box (the picture tints it).
    if (it.key === 'open' && !it.off) return '<span class="lg-key"><span class="lg-sw clear"></span>' + esc(it.label) + '</span>';
    return '<span class="lg-key"><span class="lg-sw' + (it.off ? ' off' : '') + '" style="background-color:var(--tl-' + it.key + ')"></span>' + esc(it.label) + '</span>';
  }
  var keyNow = null;
  function legend(present, table, steep) {
    keyNow = { present: present, table: table, steep: steep };
    drawLegend();
    drawShare();
  }
  // Over the ground's height the land's colours are not on the map, so nor are their names.
  function overGround(groups) { return groups.filter(function (g) { return g.name === 'Lines' || g.name === 'Towers'; }); }
  function drawLegend() {
    if (!keyNow && !legendElev) return;        // a result kept from an earlier visit has its ground, not its land
    var groups = keyNow ? keyGroups(keyNow.present, keyNow.table, keyNow.steep, true) : keyGroups(null, null, 0);
    if (legendElev) groups = overGround(groups);
    $('legend').innerHTML = groups.map(function (g) {
      return '<div class="legend-group"><span class="legend-group-label">' + g.name + ':</span><div class="legend-group-items"' + (g.lines ? ' id="legendLines"' : '') + '>' +
        g.items.map(keyHtml).join('') + '</div></div>';
    }).join('') + (legendElev ? '<div class="legend-group"><span class="legend-group-label">Ground:</span>' + Towers.groundKey(lastElev) + '</div>' : '');
  }

  function legendLines() {
    var el = $('legendLines');
    if (el) el.innerHTML = keyGroups(null, null, 0)[0].items.map(keyHtml).join('');
    drawShare();
  }

  /* ── The route map as a picture: what Share downloads, copies and embeds ──
     The tiles stay on the page; the picture is the land the route was found over (in the
     map's colours, avoided land striped), the straight line, the first pass, the route with its
     angle points and the two ends, a scale bar and the grouped key. It is vector all through,
     the land a path a colour, so an embed carries it as data. */
  var SVGNS = 'http://www.w3.org/2000/svg', MAP_W = 860, MAP_H = 940;
  var measureCtx = null;
  function textW(t, px, bold) {
    if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
    measureCtx.font = (bold ? '600 ' : '') + px + 'px "DM Sans", Arial, sans-serif';
    return measureCtx.measureText(t).width;
  }
  function niceLen(m) { var p = Math.pow(10, Math.floor(Math.log10(m))), f = m / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; }
  function n1(v) { return Math.round(v * 10) / 10; }
  // A tower in the picture, as on the map: k times its size.
  function towerDot(kind, q, k, C) {
    var st = kind === 'straight';
    return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="' + n1((st ? 2 : 3.2) * k) + '" fill="' + (st ? C.halo : cssVar(TOWER_COL[kind])) + '" stroke="' + (st ? C.route : C.halo) + '" stroke-width="' + n1((st ? 1.3 : 1) * k) + '"/>';
  }
  function routeDrawing(o) {
    o = o || {};
    var C = { bg: cssVar('--panel') || '#fff', field: cssVar('--bg-subtle') || '#f8fbff', text: cssVar('--text') || '#14203A', muted: cssVar('--muted') || '#5a6478',
              border: cssVar('--border') || '#d6dce8', route: cssVar('--tl-route'), halo: cssVar('--tl-route-halo'), straight: cssVar('--tl-straight') };
    var pts = [];
    if (out && out.found) pts = pts.concat(out.line);
    if (first) pts = pts.concat(first);
    ['start', 'finish'].forEach(function (w) { if (ends[w]) pts.push([ends[w].lat, ends[w].lon]); });
    var S = Infinity, W = Infinity, N = -Infinity, E = -Infinity;
    pts.forEach(function (q) { S = Math.min(S, q[0]); N = Math.max(N, q[0]); W = Math.min(W, q[1]); E = Math.max(E, q[1]); });
    // The layer drawn is the one on the map: the ground's height or the land. o.layer names one.
    var ground = lastElev && lastElev.min != null && (o.layer ? o.layer === 'elev' : legendElev) ? lastElev : null, pic = ground || lastLand;
    var lb = pic && pic.bounds;
    if (lb) { S = Math.min(S, lb[0][0]); W = Math.min(W, lb[0][1]); N = Math.max(N, lb[1][0]); E = Math.max(E, lb[1][1]); }
    if (!isFinite(S)) return null;
    var latm = (S + N) / 2, kx = 111320 * Math.cos(latm * Math.PI / 180), ky = 110540;
    var padM = Math.max((N - S) * ky, (E - W) * kx) * 0.04 + 200;
    S -= padM / ky; N += padM / ky; W -= padM / kx; E += padM / kx;
    // The report's map: a wider view than the land, on OpenStreetMap's map (report-map.js, frame).
    var view = o.view;
    var wm = (E - W) * kx, hm = (N - S) * ky, sc = Math.min((o.mapW || MAP_W) / wm, (o.mapH || MAP_H) / hm), mw = wm * sc, mh = hm * sc;
    // In print the frame is at least minW wide, so a north-south line keeps its names and its key inside.
    var PAD = 16, W0 = Math.max(mw, (o.minW || 0) - 2 * PAD), X0 = PAD, parts = [], defs = [], y = PAD;
    if (view) { W0 = mw = view.w; mh = view.h; sc = view.scale; wm = mw / sc; }
    else if (W0 > mw) { var more = (W0 - mw) / sc / 2 / kx; W -= more; E += more; wm = (E - W) * kx; mw = W0; }
    var proj = view ? function (q) { var v = view.at(q); return [n1(X0 + v[0]), n1(Y0 + v[1])]; } : function (q) { return [n1(X0 + (q[1] - W) / (E - W) * mw), n1(Y0 + (N - q[0]) / (N - S) * mh)]; };
    if (o.title) { parts.push('<text x="' + X0 + '" y="' + (y + 15) + '" font-size="17" font-weight="700" fill="' + C.text + '">' + esc(o.title) + '</text>'); y += 26; }
    var summary = endName('start') + ' to ' + endName('finish') + (out && out.found ? ': ' + km(out.length, 1) + ', about ' + money(out.cost) + ', ' + out.angles.count + ' angle point' + (out.angles.count === 1 ? '' : 's') : '');
    if (o.summary !== false) {
      parts.push('<text x="' + X0 + '" y="' + (y + 12) + '" font-size="12.5" fill="' + C.muted + '">' + esc(summary) + '</text>');
      y += 24;
    }
    var Y0 = y;
    parts.push('<rect x="' + X0 + '" y="' + Y0 + '" width="' + n1(mw) + '" height="' + n1(mh) + '" rx="' + (view ? 0 : 10) + '" fill="' + C.field + '" stroke="' + C.border + '"/>');
    if (view) {
      defs.push('<clipPath id="tlFrame"><rect x="' + X0 + '" y="' + Y0 + '" width="' + mw + '" height="' + mh + '"/></clipPath>');
      parts.push('<g clip-path="url(#tlFrame)">');
      if (view.base) parts.push('<image x="' + X0 + '" y="' + Y0 + '" width="' + mw + '" height="' + mh + '" preserveAspectRatio="none" href="' + view.base + '"/>');
    }
    // The land, or the ground in bands of height: blocks of the picture, run together along each row and down the rows.
    if (pic) {
      var L0 = proj([lb[1][0], lb[0][1]]), L1 = proj([lb[0][0], lb[1][1]]), w = pic.w, h = pic.h;
      var f = Math.max(1, Math.ceil(Math.max(w, h) / (ground ? 240 : 320))), bw = Math.ceil(w / f), bh = Math.ceil(h / f);
      var sx = (L1[0] - L0[0]) / bw, sy = (L1[1] - L0[1]) / bh, paths = {}, open = {};
      var cls = function (bx, by) {
        var x = Math.min(w - 1, Math.floor(bx * f + f / 2)), yy = Math.min(h - 1, Math.floor(by * f + f / 2)), j = yy * w + x, t;
        if (ground) { var z = ground.z[j]; return z === z ? Towers.bandOf(ground, z) + '|0' : ''; }
        t = lastLand.types[j];
        if (t === 255) return '';
        return lastLand.off[j] === 2 ? 'steep|1' : tKey(t, lastLand.table) + '|' + (lastLand.off[j] ? 1 : 0);
      };
      for (var by = 0; by < bh; by++) {
        var row = {}, bx = 0;
        while (bx < bw) {
          var c = cls(bx, by), x1 = bx;
          while (x1 + 1 < bw && cls(x1 + 1, by) === c) x1++;
          if (c) {
            var k = bx + ',' + x1 + ',' + c;
            if (open[k] && open[k].y1 === by - 1) { open[k].y1 = by; row[k] = open[k]; }
            else { row[k] = { x0: bx, x1: x1, y0: by, y1: by, c: c }; (paths[c] = paths[c] || []).push(row[k]); }
          }
          bx = x1 + 1;
        }
        open = row;
      }
      var hatchT = n1(7 / sx * 100) / 100, hatchS = n1(1.7 / sx * 100) / 100;
      defs.push('<pattern id="tlHatch" patternUnits="userSpaceOnUse" width="' + hatchT + '" height="' + hatchT + '"><path d="M0 ' + hatchT + 'L' + hatchT + ' 0M' + (-hatchT / 2) + ' ' + (hatchT / 2) + 'L' + (hatchT / 2) + ' ' + (-hatchT / 2) + 'M' + (hatchT / 2) + ' ' + (hatchT * 1.5) + 'L' + (hatchT * 1.5) + ' ' + (hatchT / 2) + '" stroke="#000" stroke-opacity="0.42" stroke-width="' + hatchS + '"/></pattern>');
      var g = '<g transform="translate(' + L0[0] + ' ' + L0[1] + ') scale(' + (Math.round(sx * 1e4) / 1e4) + ' ' + (Math.round(sy * 1e4) / 1e4) + ')">';
      var hatch = '', over = view && view.base;      // over a map the land is a tint, and open land is left clear
      // Mercator's rows grow away from the equator: each is put where its own latitude falls.
      var rowY = !view ? function (v) { return v; } : function (v) { return Math.round((proj([lb[1][0] + (lb[0][0] - lb[1][0]) * v / bh, lb[0][1]])[1] - L0[1]) / sy * 100) / 100; };
      Object.keys(paths).sort(function (a, b) { return (a === 'open|0' ? -1 : 0) - (b === 'open|0' ? -1 : 0); }).forEach(function (c) {
        var key = c.split('|')[0], off = c.split('|')[1] === '1';
        if (over && c === 'open|0') return;
        var d = paths[c].map(function (r) { var top = rowY(r.y0); return 'M' + r.x0 + ' ' + top + 'h' + (r.x1 - r.x0 + 1) + 'v' + Math.round((rowY(r.y1 + 1) - top) * 100) / 100 + 'h-' + (r.x1 - r.x0 + 1) + 'z'; }).join('');
        if (ground) { g += '<path d="' + d + '" fill="' + Towers.bandColour(+key) + '" fill-opacity="' + (over ? 0.72 : 0.9) + '"/>'; return; }
        g += '<path d="' + d + '" fill="' + cssVar('--tl-' + key) + '" fill-opacity="' + (over ? (off ? 0.6 : 0.45) : key === 'open' ? 0.22 : 0.78) + '"/>';
        if (off) hatch += d;
      });
      if (hatch) g += '<path d="' + hatch + '" fill="url(#tlHatch)"/>';
      parts.push(g + '</g>');
    }
    // The lines, the angle points and the ends.
    var poly = function (line) { return line.map(proj).map(function (q) { return q[0] + ',' + q[1]; }).join(' '); };
    if (view) [[C.bg, 4], [C.text, 1.5]].forEach(function (st) { view.edge.forEach(function (r) { parts.push('<polyline points="' + poly(r) + '" fill="none" stroke="' + st[0] + '" stroke-width="' + st[1] + '" stroke-linejoin="round"/>'); }); });
    if (ends.start && ends.finish) {
      if (view) parts.push('<polyline points="' + poly([[ends.start.lat, ends.start.lon], [ends.finish.lat, ends.finish.lon]]) + '" fill="none" stroke="' + C.bg + '" stroke-width="4.5" stroke-opacity="0.7"/>');
      parts.push('<polyline points="' + poly([[ends.start.lat, ends.start.lon], [ends.finish.lat, ends.finish.lon]]) + '" fill="none" stroke="' + C.straight + '" stroke-width="2" stroke-dasharray="7 5"/>');
    }
    if (first) parts.push('<polyline points="' + poly(first) + '" fill="none" stroke="' + C.straight + '" stroke-width="3" stroke-dasharray="0.5 7" stroke-linecap="round"/>');
    if (out && out.found) {
      parts.push('<polyline points="' + poly(out.line) + '" fill="none" stroke="' + C.halo + '" stroke-width="7" stroke-opacity="0.85" stroke-linejoin="round" stroke-linecap="round"/>');
      parts.push('<polyline points="' + poly(out.line) + '" fill="none" stroke="' + C.route + '" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>');
      avoidRuns().forEach(function (r) { parts.push('<polyline points="' + poly(r) + '" fill="none" stroke="' + (cssVar('--negative') || '#E63939') + '" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>'); });
      if (Towers.ok(out)) out.towers.list.forEach(function (q) { parts.push(towerDot(q.kind, proj([q.lat, q.lon]), o.dotR ? 0.7 : 1, C)); });
      else for (var i = 1; i < out.line.length - 1; i++) { var a = proj(out.line[i]); parts.push('<circle cx="' + a[0] + '" cy="' + a[1] + '" r="' + (o.dotR || 3.2) + '" fill="' + C.bg + '" stroke="' + C.route + '" stroke-width="' + (o.dotW || 1.8) + '"/>'); }
    }
    ['start', 'finish'].forEach(function (wh) {
      if (!ends[wh]) return;
      var q = proj([ends[wh].lat, ends[wh].lon]), nm = endName(wh);
      if (o.nameMax && nm.length > o.nameMax) nm = nm.slice(0, o.nameMax - 1).replace(/[\s,]+$/, '') + '…';
      var tw = textW(nm, 12.5, true);
      var right = q[0] + 10 + tw < X0 + mw - 6, tx = right ? q[0] + 10 : q[0] - 10;
      // On a map a name goes on the side the route does not leave by, where there is room.
      if (view && out && out.found) {
        var L1 = out.line.length, toward = wh === 'start' ? out.line[Math.min(L1 - 1, 2)] : out.line[Math.max(0, L1 - 3)];
        if (proj(toward)[0] > q[0] && q[0] - 16 - tw > X0) { right = false; tx = q[0] - 10; }
      }
      parts.push('<circle cx="' + q[0] + '" cy="' + q[1] + '" r="' + (o.endR || 6.5) + '" fill="' + C.route + '" stroke="' + C.halo + '" stroke-width="' + (o.endR ? 1.4 : 2.2) + '"/>');
      parts.push('<text x="' + n1(tx) + '" y="' + n1(q[1] + 4) + '" font-size="12.5" font-weight="600" text-anchor="' + (right ? 'start' : 'end') + '" fill="' + C.text + '" stroke="' + C.bg + '" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke">' + esc(nm) + '</text>');
    });
    if (view) parts.push('</g><rect x="' + X0 + '" y="' + Y0 + '" width="' + mw + '" height="' + mh + '" fill="none" stroke="' + C.border + '"/>');
    // A scale bar and north; in print, in the other corner where an end's name is in the way.
    var near = function (x, yy) { return !!o.minW && ['start', 'finish'].some(function (w) { var q = ends[w] && proj([ends[w].lat, ends[w].lon]); return q && Math.abs(q[0] - x) < 190 && Math.abs(q[1] - yy) < 44; }); };
    var len = niceLen(wm / 5), lp = n1(len * sc), bx0 = near(X0 + 14, Y0 + mh - 16) ? X0 + mw - lp - 60 : X0 + 14, byy = Y0 + mh - 16;
    var lenText = len >= 1000 ? grp(len / 1000) + ' km' : grp(len) + ' m';
    if (view) parts.push('<rect x="' + n1(bx0 - 8) + '" y="' + (byy - 14) + '" width="' + n1(lp + 24 + textW(lenText, 11.5)) + '" height="22" rx="5" fill="' + C.bg + '" fill-opacity="0.88"/>');
    parts.push('<g stroke="' + C.text + '" stroke-width="1.6" fill="none"><path d="M' + bx0 + ' ' + (byy - 5) + 'v5h' + lp + 'v-5"/></g>');
    parts.push('<text x="' + n1(bx0 + lp + 6) + '" y="' + (byy + 1) + '" font-size="11.5" fill="' + C.text + '" stroke="' + C.bg + '" stroke-width="3" paint-order="stroke">' + lenText + '</text>');
    var nx = near(X0 + mw - 18, Y0 + 24) ? X0 + 18 : X0 + mw - 18, ny = Y0 + 16;
    if (view) parts.push('<rect x="' + (nx - 11) + '" y="' + (ny - 6) + '" width="22" height="36" rx="5" fill="' + C.bg + '" fill-opacity="0.88"/>');
    parts.push('<path d="M' + nx + ' ' + ny + 'l-5.5 13l5.5 -3.5l5.5 3.5z" fill="' + C.text + '"/><text x="' + nx + '" y="' + (ny + 25) + '" font-size="10.5" font-weight="700" text-anchor="middle" fill="' + C.text + '">N</text>');
    y = Y0 + mh + 16;
    // The key: a row a group, the names in one column.
    var kn = keyNow || { present: null, table: null, steep: 0 }, groups = keyGroups(kn.present, kn.table, kn.steep, true), clear = view && view.base, LABW = 76, FS = 12;
    if (view) groups[0].items.push({ line: 'edge', label: 'Search corridor' });
    if (ground) groups = overGround(groups);
    groups.forEach(function (gr) {
      parts.push('<text x="' + PAD + '" y="' + (y + 10) + '" font-size="' + FS + '" font-weight="600" fill="' + C.muted + '">' + gr.name + ':</text>');
      var x = PAD + LABW;
      gr.items.forEach(function (it) {
        var iw = 24 + textW(it.label, FS);
        if (x + iw > PAD + W0 && x > PAD + LABW) { x = PAD + LABW; y += 20; }
        if (it.tower) parts.push(towerDot(it.tower, [n1(x + 9), y + 6], 1.25, C));
        else if (it.line != null) {
          var dash = it.line === 'straight' ? ' stroke-dasharray="6 4"' : it.line === 'first' ? ' stroke-dasharray="0.5 5" stroke-linecap="round"' : '';
          parts.push('<line x1="' + n1(x) + '" y1="' + (y + 6) + '" x2="' + n1(x + 18) + '" y2="' + (y + 6) + '" stroke="' + (it.line === 'avoid' ? (cssVar('--negative') || '#E63939') : it.line === 'edge' ? C.text : it.line ? C.straight : C.route) + '" stroke-width="' + (it.line === 'edge' ? 1.5 : it.line === 'straight' ? 2 : 3) + '"' + dash + '/>');
        } else if (clear && it.key === 'open' && !it.off) {
          parts.push('<rect x="' + n1(x + 3.5) + '" y="' + (y + 0.5) + '" width="11" height="11" rx="3" fill="' + C.bg + '" stroke="' + C.muted + '"/>');
        } else {
          parts.push('<rect x="' + n1(x + 3) + '" y="' + y + '" width="12" height="12" rx="3" fill="' + cssVar('--tl-' + it.key) + '" fill-opacity="' + (clear ? (it.off ? 0.75 : 0.6) : it.key === 'open' ? 0.35 : 0.85) + '"/>');
          if (it.off) parts.push('<rect x="' + n1(x + 3) + '" y="' + y + '" width="12" height="12" rx="3" fill="url(#tlKeyHatch)"/>');
        }
        parts.push('<text x="' + n1(x + 24) + '" y="' + (y + 10) + '" font-size="' + FS + '" fill="' + C.text + '">' + esc(it.label) + '</text>');
        x += iw + 14;
      });
      y += 22;
    });
    if (ground) {
      parts.push('<text x="' + PAD + '" y="' + (y + 10) + '" font-size="' + FS + '" font-weight="600" fill="' + C.muted + '">Ground:</text>');
      var nb = Towers.BANDS, gw = Math.min(300, W0 - LABW), gx = PAD + LABW;
      for (var b = 0; b < nb; b++) parts.push('<rect x="' + n1(gx + b * gw / nb) + '" y="' + (y + 1) + '" width="' + n1(gw / nb + 0.3) + '" height="10" fill="' + Towers.bandColour(b) + '"/>');
      [0, 0.5, 1].forEach(function (u) { parts.push('<text x="' + n1(gx + u * gw) + '" y="' + (y + 24) + '" font-size="11" text-anchor="' + (u === 0 ? 'start' : u === 1 ? 'end' : 'middle') + '" fill="' + C.text + '">' + grp(Math.round(ground.min + u * (ground.max - ground.min))) + ' m</text>'); });
      y += 34;
    }
    defs.push('<pattern id="tlKeyHatch" patternUnits="userSpaceOnUse" width="5" height="5"><path d="M0 5L5 0M-2.5 2.5L2.5 -2.5M2.5 7.5L7.5 2.5" stroke="#000" stroke-opacity="0.42" stroke-width="1.3"/></pattern>');
    var credit = (clear ? 'Map and land use ©' : 'Land use ©') + ' OpenStreetMap contributors' + (out && out.terrain && (ground || out.terrain.status === 'on' || out.terrain.status === 'part') ? ', elevation from AWS Terrain Tiles' : '');
    parts.push('<text x="' + PAD + '" y="' + (y + 8) + '" font-size="10.5" fill="' + C.muted + '">' + esc(credit) + '</text>');
    y += 18;
    if (o.mark) { parts.push('<text x="' + PAD + '" y="' + (y + 8) + '" font-size="10.5" fill="' + C.muted + '">tool.adjiebrotots.com/transmission-line-router</text>'); y += 18; }
    var Wt = n1(W0 + 2 * PAD), Ht = n1(y + PAD - 6);
    return { w: Wt, h: Ht, inner: (defs.length ? '<defs>' + defs.join('') + '</defs>' : '') + (o.bg ? '<rect x="0" y="0" width="' + Wt + '" height="' + Ht + '" fill="' + C.bg + '"/>' : '') + parts.join('') };
  }
  // The picture in the card, for Share: redrawn with the route, the key and the theme.
  var shareT = null;
  function drawShare() {
    clearTimeout(shareT);
    shareT = setTimeout(function () {
      var el = $('routeSvg'), d = routeDrawing({});
      ['svgBtn', 'pngBtn', 'copyBtn'].forEach(function (id) { $(id).disabled = !(d && out && out.found); });
      if (!d) { el.innerHTML = ''; el.setAttribute('data-share-sig', ''); return; }
      el.setAttribute('viewBox', '0 0 ' + d.w + ' ' + d.h);
      el.setAttribute('width', d.w); el.setAttribute('height', d.h);
      el.innerHTML = d.inner;
      el.setAttribute('data-share-sig', String(d.inner.length) + ':' + hashStr(d.inner));
    }, 30);
  }
  function hashStr(t) { var hh = 0; for (var i = 0; i < t.length; i++) hh = (hh * 31 + t.charCodeAt(i)) | 0; return (hh >>> 0).toString(36); }
  // opts: what the report leaves out (it has its own title, caption and summary).
  function exportSvgText(opts) {
    var d = routeDrawing(Object.assign({ title: 'Route map', mark: true, bg: true }, opts));
    return d ? { d: d, text: '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="' + SVGNS + '" width="' + d.w + '" height="' + d.h + '" viewBox="0 0 ' + d.w + ' ' + d.h + '" font-family="DM Sans, Arial, sans-serif">' + d.inner + '</svg>' } : null;
  }
  function pngCanvas() {
    var x = exportSvgText();
    if (!x) return Promise.reject(new Error('no route to draw'));
    return new Promise(function (res, rej) {
      var img = new Image(), url = URL.createObjectURL(new Blob([x.text], { type: 'image/svg+xml' }));
      img.onload = function () {
        var k = 2, cv = document.createElement('canvas');
        cv.width = Math.round(x.d.w * k); cv.height = Math.round(x.d.h * k);
        var ctx = cv.getContext('2d'); ctx.scale(k, k); ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(url); res(cv);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('the picture could not be drawn')); };
      img.src = url;
    });
  }

  /* ── The run's parameters, and the gate ── */
  function params() {
    readEnd('start'); readEnd('finish');
    var o = {
      start: ends.start ? [ends.start.lat, ends.start.lon] : null,
      finish: ends.finish ? [ends.finish.lat, ends.finish.lon] : null,
      buffer: (+$('corridor').value || 3) * 1000,
      cell: +$('cell').value || 0,
      k: +$('moves').value || 2,
      firstPass: $('firstPass').value === 'off' ? 'off' : 'auto',
      approach: Math.max(0, +$('approach').value || 0),
      slope: $('slope').value === 'off' ? 'off' : 'on',
      maxSlope: Math.max(0, +$('maxSlope').value || 0),
      clearance: $('avd_building').checked ? Math.max(0, +$('clearance').value || 0) : 0,
      buildCost: Math.max(0, num('buildCost')) / 1000,
      row: Math.max(0, +$('row').value || 0),
      bendCost: Math.max(0, num('bendCost')),
      land: landInput(),
      custom: customInput()
    };
    var tw = Towers.read();
    if (tw) o.towers = tw;
    TERRAIN.forEach(function (t) { o['slope' + t.key] = $('slope' + t.key).value; o['factor' + t.key] = $('factor' + t.key).value; });
    return o;
  }
  /* The terrain table reads like tax brackets: each row's Up to is the next row's From, which
     fills itself. An Up to below its From is raised to it (the row then has no width), and one
     above the rows beneath raises them with it. maxSlope 0 means no limit. */
  var CHAIN = ['slopeRolling', 'slopeHilly', 'slopeMountain', 'maxSlope'];
  function chainVal(id) { var v = parseFloat($(id).value); return isFinite(v) ? Math.max(0, v) : null; }
  function fillFrom() {
    document.querySelectorAll('.terr-from').forEach(function (el) {
      var id = el.getAttribute('data-from'), v = chainVal(id), off = id === 'maxSlope' && !v;
      el.value = off ? '–' : v == null ? '' : String(v);
      if (id === 'maxSlope') el.closest('.terr-row').classList.toggle('is-off', off);
    });
  }
  function normaliseChain(changed) {
    var k = CHAIN.indexOf(changed), v = chainVal(changed);
    if (k < 0 || v == null || (changed === 'maxSlope' && v === 0)) return;
    var prev = 0;
    for (var j = k - 1; j >= 0; j--) { var pv = chainVal(CHAIN[j]); if (pv != null) { prev = pv; break; } }
    if (v < prev) { v = prev; $(changed).value = v; }
    for (j = k + 1; j < CHAIN.length; j++) {
      var nv = chainVal(CHAIN[j]);
      if (CHAIN[j] === 'maxSlope' && nv === 0) continue;
      if (nv != null && nv < v) $(CHAIN[j]).value = v;
    }
  }
  CHAIN.forEach(function (id) {
    $(id).addEventListener('change', function () { normaliseChain(id); fillFrom(); syncForm(); });
    $(id).addEventListener('input', fillFrom);
  });
  // Under the terrain table: a row with no width, or the slopes in degrees.
  function terrainNote(p) {
    var o = TLR.terrainOpts(p), none = [];
    o.classes.forEach(function (c, i) {
      var next = i + 1 < o.classes.length ? o.classes[i + 1].pct : (p.maxSlope > 0 ? p.maxSlope : Infinity);
      if (next <= c.pct) none.push(TERRAIN[i].name);
    });
    if (none.length) return list(none) + (none.length === 1 ? ' has' : ' have') + ' no width: ' + (none.length === 1 ? 'it ends' : 'each ends') + ' where it starts.';
    var deg = function (q) { return (Math.atan(q / 100) * 180 / Math.PI).toFixed(1) + '°'; };
    var pts = o.classes.map(function (c) { return c.pct; }).concat(p.maxSlope > 0 ? [p.maxSlope] : []);
    return pts.map(function (q) { return q + '% is ' + deg(q); }).join(', ') + (p.maxSlope > 0 ? '.' : '; nothing is too steep.');
  }
  function keyOf(p) { return JSON.stringify([p.start, p.finish, p.buffer, p.cell, p.k, p.firstPass, p.approach, p.clearance, p.buildCost, p.row, p.bendCost, p.land, p.slope, TLR.terrainOpts(p), p.maxSlope].concat(p.custom.length ? [p.custom] : [], p.towers ? [{ towers: p.towers }] : [])); }
  var out = null, solvedKey = null, running = false;
  function isStale() { return !out || keyOf(params()) !== solvedKey; }
  function updateStale() {
    var stale = !running && isStale();
    document.body.classList.toggle('is-stale', stale && !!out);
    $('runBtn').classList.toggle('needs-run', stale);
    $('staleNote').textContent = out ? 'The inputs changed. Press Find route to search again.' : 'Press Find route to search.';
    // Off once the route on screen is for the inputs on screen; on again when one moves, or when
    // something that should have loaded did not and a new search may get it.
    $('runBtn').disabled = running || (!stale && !retryable());
    $('runBtn').setAttribute('aria-busy', running ? 'true' : 'false');
    if (report) report.sync();
  }
  function retryable() {
    var tr = out && out.terrain, c = out && out.coarse;
    return !!(tr && (tr.status === 'none' || tr.status === 'part')) || !!(c && c.parks === 'failed') || !!(out && out.towers && out.towers.status !== 'ok');
  }
  var report = null;
  function changed() {
    syncForm();
    updateStale();
    if (persist) persist.schedule();
  }

  /* ── Live form: readouts that follow the inputs without a run ── */
  var MOVES_TIP = {
    '1': '<strong>45°:</strong> each step from a cell goes one of 8 ways, to the four sides and the four corners, so the search turns in steps of 45°.',
    '2': '<strong>26.6°:</strong> 16 ways, adding the knight’s moves (two across, one up), so no turn step is coarser than 26.6°. pyorps’s default.',
    '3': '<strong>18.4°:</strong> 32 ways, adding steps three cells out, so no turn step is coarser than 18.4°. The search takes about twice as long as 26.6°.'
  };
  var FIRST_PASS_TIP = {
    auto: '<strong>Auto:</strong> on a line over 60 km, a quick coarse search first finds a way round the sea, large lakes and national parks, and the detailed search follows it.',
    off: '<strong>Off:</strong> one search along the straight-line corridor, where the sea counts as open land.'
  };
  var SLOPE_TIP = {
    on: '<strong>From elevation:</strong> ground heights from AWS Terrain Tiles, about 30 m a pixel, so steep ground costs more to build on.',
    off: '<strong>Flat:</strong> slope is left out; every cell builds at the flat rate.'
  };
  // The land prices' currency symbol is drawn over the field, so the field keeps its number clear
  // of it by the symbol's own width (style.css reads --sym-w): Rp and CHF need more room than $.
  var symCtx = null, symKey = '';
  function symWidth() {
    var pre = document.querySelector('#landGroup .cur-sym'), s = sym();
    if (!pre || !s) return;
    var cs = getComputedStyle(pre), font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    if (font + '|' + s === symKey) return;
    symCtx = symCtx || document.createElement('canvas').getContext('2d');
    symCtx.font = font;
    $('landGroup').style.setProperty('--sym-w', Math.ceil(symCtx.measureText(s).width) + 'px');
    symKey = font + '|' + s;
  }
  // Measured again once DM Sans has loaded, in case the first measure used a fallback font.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { symKey = ''; symWidth(); });
  function syncForm() {
    $('corridorValue').textContent = (+$('corridor').value) + ' km';
    $('movesTip').setAttribute('data-tip', MOVES_TIP[$('moves').value] || '');
    $('firstPassTip').setAttribute('data-tip', FIRST_PASS_TIP[$('firstPass').value] || '');
    $('slopeTip').setAttribute('data-tip', SLOPE_TIP[$('slope').value] || '');
    document.querySelectorAll('.cur-sym').forEach(function (el) { el.textContent = sym(); el.hidden = !sym(); });
    symWidth();
    LAND.forEach(function (t) {
      var row = document.querySelector('.land-row[data-land="' + t.key + '"]'), on = $('avd_' + t.key).checked;
      if (row) row.classList.toggle('is-avoided', on);
      clearOn($(t.key === 'building' ? 'clearance' : 'clr_' + t.key), on);
    });
    var p = params();
    if (p.start && p.finish) {
      var cor = TLR.corridor(p.start, p.finish, p.buffer), cell = p.cell || TLR.autoCell(cor);
      var cells = cor.area / (cell * cell);
      $('cellSub').textContent = (p.cell ? '' : cell + ' m: ') + 'about ' + (cells >= 1e6 ? (cells / 1e6).toFixed(1) + ' million' : grp(Math.round(cells / 1000) * 1000)) + ' cells across ' + km(cor.length, 1) + ' of straight line.';
    } else $('cellSub').textContent = '';
    var flat = p.slope === 'off';
    $('groundGroup').classList.toggle('is-flat', flat);
    fillFrom();
    $('slopeSub').textContent = flat ? 'Slope is left out: the ground is flat.' : terrainNote(p);
    var open = p.buildCost * (p.land.open ? p.land.open.factor : 1) + (p.land.open ? p.land.open.price : 0) * p.row;
    Towers.sync(p); placeElev();
    $('landNote').textContent = 'A metre of line on flat open land: ' + sym() + grp(open, open < 100 ? 2 : 0) + '.';
    drawStraight();
  }

  /* ── The run ── */
  var worker = null, workerData = null, job = 0, t0 = 0, tick = null;
  function newWorker() {
    if (worker) worker.terminate();
    workerData = null;
    try { worker = new Worker('tlr-worker.js'); }
    catch (e) { worker = null; return false; }
    worker.onmessage = onWorker;
    worker.onerror = function (e) { finish(null, 'The route engine stopped: ' + (e.message || 'an error') + '.'); };
    return true;
  }
  // Where the land use comes from: a Quick Start's baked file when the corridor lies inside
  // it, else Overpass: a box a little larger than the corridor, kept for small moves, or for
  // a long corridor whose box is too big, boxes along the line downloaded one after another.
  function sourceFor(p) {
    var cor = TLR.corridor(p.start, p.finish, p.buffer), b = cor.bbox, eps = 1e-4;
    var inside = function (o) { return b[0] >= o[0] - eps && b[1] >= o[1] - eps && b[2] <= o[2] + eps && b[3] <= o[3] + eps; };
    for (var k in QUICK) if (inside(QUICK[k].bbox)) return { kind: 'qs', url: 'qs/' + k + '.json', key: 'qs:' + k, bbox: QUICK[k].bbox, qs: k };
    // A long line first finds its way round the sea and the parks on a coarse grid, then is
    // searched in detail along that path, its corridor's land fetched in boxes along it.
    if (p.firstPass !== 'off' && cor.length > TLR.COARSE_KM * 1000)
      return { kind: 'long', buildings: false, parks: !!(p.land.protected && p.land.protected.avoid),
               limits: { box: BOX_KM2, part: PART_KM2, parts: MAX_PARTS, total: MAX_TOTAL_KM2 } };
    if (workerData && workerData.kind === 'live' && !workerData.tiles && inside(workerData.bbox)) return workerData;
    var dLat = (b[2] - b[0]) * 0.08, dLon = (b[3] - b[1]) * 0.08;
    var box = [b[0] - dLat, b[1] - dLon, b[2] + dLat, b[3] + dLon];
    var areaKm2 = TLR.boxKm2(box);
    if (areaKm2 > MAX_KM2) {
      // Narrow boxes along the line, a few of them to each request (a part).
      var t = TLR.tiles(cor, BOX_KM2, 200), parts = [], sum = Infinity;
      if (t) t.boxes.forEach(function (q) {
        var k = TLR.boxKm2(q);
        if (sum + k > PART_KM2) { parts.push([]); sum = 0; }
        parts[parts.length - 1].push(q); sum += k;
      });
      if (!t || t.km2 > MAX_TOTAL_KM2 || parts.length > MAX_PARTS) return { kind: 'live', tooBig: true, length: cor.length, area: t ? t.km2 : null };
      return { kind: 'live', tiles: parts, bbox: cor.bbox, buildings: false, area: t.km2,
               key: 'parts:' + t.boxes.map(function (q) { return q.join(','); }).join(';') };
    }
    return { kind: 'live', bbox: box.map(function (x) { return +x.toFixed(5); }), buildings: areaKm2 <= BUILDINGS_KM2, area: areaKm2,
             key: 'live:' + box.map(function (x) { return x.toFixed(5); }).join(',') + (areaKm2 <= BUILDINGS_KM2 ? ':b' : '') };
  }
  // One box up to MAX_KM2; past that, boxes of at most BOX_KM2 along the line, asked for in
  // parts of at most PART_KM2 each, MAX_PARTS of them and MAX_TOTAL_KM2 in all.
  var BUILDINGS_KM2 = 700, MAX_KM2 = 8000, BOX_KM2 = 1500, PART_KM2 = 6000, MAX_PARTS = 12, MAX_TOTAL_KM2 = 60000;

  function stageEl(name) { return document.querySelector('#runSteps li[data-stage="' + name + '"]'); }
  var STAGES = ['geo', 'coarse', 'data', 'dem', 'raster', 'search', 'straight', 'towers'];
  function setStage(name, frac, detail) {
    var at = STAGES.indexOf(name);
    STAGES.forEach(function (s, i) {
      var li = stageEl(s);
      if (i < at && !li.classList.contains('fail')) { li.classList.remove('now'); li.classList.add('ok'); }
      if (i === at) { li.classList.add('now'); li.classList.remove('ok'); }
      if (i > at) li.classList.remove('now', 'ok');        // a long line's second try starts the stages after the first pass again
    });
    var li = stageEl(name);
    if (detail != null) li.querySelector('.run-detail').textContent = detail;
    // The bar runs over the whole job: each stage its own share of it.
    var share = (current && current.src && current.src.kind === 'long'
      ? { geo: [0, 0.02], coarse: [0.02, 0.12], data: [0.12, 0.3], dem: [0.3, 0.35], raster: [0.35, 0.4], search: [0.4, 0.97], straight: [0.97, 1] }
      : { geo: [0, 0.03], coarse: [0, 0.03], data: [0.03, 0.25], dem: [0.25, 0.3], raster: [0.3, 0.45], search: [0.45, 0.95], straight: [0.95, 1] })[name] || [0, 1];
    // Placing the towers takes about as long as a short line's whole search, and a fifth of a long one's run.
    if (current && current.p && current.p.towers) { var cut = current.src && current.src.kind === 'long' ? 0.8 : 0.4; share = name === 'towers' ? [cut, 1] : [share[0] * cut, share[1] * cut]; }
    var f = share[0] + (share[1] - share[0]) * Math.max(0, Math.min(1, frac || 0));
    $('runBar').style.width = (f * 100).toFixed(1) + '%';
    $('runTitle').textContent = { geo: 'Finding the places', coarse: 'Finding a way round the sea and parks', data: 'Getting the map data', dem: 'Getting the elevation', raster: 'Building the cost grid', search: 'Searching for the cheapest route', straight: 'Choosing the angle points', towers: 'Placing the towers' }[name];
  }
  function openPanel(geo, dem, towers) {
    var panel = $('runPanel');
    panel.hidden = false; panel.classList.remove('is-done', 'is-failed');
    $('runMsg').hidden = true; $('runMsg').textContent = '';
    STAGES.forEach(function (s) { var li = stageEl(s); li.className = ''; li.querySelector('.run-detail').textContent = ''; });
    stageEl('geo').hidden = !geo;
    stageEl('coarse').hidden = true;
    stageEl('dem').hidden = !dem;
    stageEl('towers').hidden = !towers;
    $('runBar').style.width = '0%';
    t0 = performance.now();
    clearInterval(tick);
    tick = setInterval(function () { $('runTime').textContent = ((performance.now() - t0) / 1000).toFixed(1) + ' s'; }, 100);
  }
  function closePanel(ok) {
    clearInterval(tick);
    $('runTime').textContent = ((performance.now() - t0) / 1000).toFixed(1) + ' s';
    var panel = $('runPanel');
    panel.classList.add('is-done');
    panel.classList.toggle('is-failed', !ok);
    if (ok) {
      STAGES.forEach(function (s) { var li = stageEl(s); li.classList.remove('now'); if (!li.classList.contains('fail')) li.classList.add('ok'); });
      $('runBar').style.width = '100%';
      $('runTitle').textContent = 'Route found';
      setTimeout(function () { if (!running) panel.hidden = true; }, 1600);
    }
  }
  // A run that stops says why in the panel and keeps it open until Close, on the stage it
  // stopped at (`at`, else the one under way).
  function failStage(msg, at) {
    var li = at ? stageEl(at) : document.querySelector('#runSteps li.now');
    STAGES.forEach(function (s) { stageEl(s).classList.remove('now'); });
    if (li) { li.hidden = false; li.classList.remove('ok'); li.classList.add('fail'); }
    $('runTitle').textContent = 'Stopped';
    $('runMsg').textContent = msg || ''; $('runMsg').hidden = !msg;
    closePanel(false);
    if (!msg) { $('runPanel').classList.remove('is-failed'); setTimeout(function () { if (!running) $('runPanel').hidden = true; }, 4000); }
  }

  var pending = null;
  function run() {
    // Asked again mid-run (a Quick Start or a file opened while the page's first route is still
    // being found): the new inputs are solved once this run ends, never dropped. Cancel drops it.
    if (running) { var j = job; return pending.then(function () { return job === j && isStale() ? run() : out; }); }
    var p = params();
    var needGeo = !p.start || !p.finish;
    running = true;
    updateStale();
    $('mapSub').textContent = ''; $('mapSub').classList.remove('neg');
    setPicking(null); closeLists();
    openPanel(needGeo, p.slope !== 'off' || !!p.towers, !!p.towers);
    syncPics();
    pending = new Promise(function (resolve) {
      var myJob = ++job;
      pendingResolve = resolve;
      var geo = Promise.resolve(true);
      if (needGeo) {
        setStage('geo', 0, '');
        geo = Promise.all(['start', 'finish'].map(function (w) { return ends[w] ? true : findEnd(w); })).then(function (r) { return r[0] && r[1]; });
      }
      geo.then(function (ok) {
        if (myJob !== job) return;
        p = params();
        if (!ok || !p.start || !p.finish) return finish(null, 'Set both ends first: a place, a latitude and longitude, or a click on the map.', 'geo');
        var d = TLR.haversine(p.start, p.finish);
        if (d < 50) return finish(null, 'The start and the finish are less than 50 m apart.', needGeo ? 'geo' : 'data');
        var src = sourceFor(p);
        if (src.tooBig) return finish(null, 'This corridor is ' + grp(Math.round(src.length / 1000)) + ' km long, and its land use would take ' + (src.area ? grp(src.area) + ' km² of downloads' : 'more than ' + MAX_PARTS + ' downloads') + ', more than one run handles (' + grp(MAX_TOTAL_KM2) + ' km² in ' + MAX_PARTS + ' parts at most). Narrow the corridor, or route the line in sections, finishing each one where the next starts.', 'data');
        if (!worker && !newWorker()) return finish(null, 'The route engine could not start in this browser. Open the tool from its web address, not a saved file.');
        p._src = src;
        current = { job: myJob, p: p, src: src }; heldElev = null;
        clearFirst();
        if (src.kind === 'long') { stageEl('coarse').hidden = false; setStage('coarse', 0, ''); }
        else setStage('data', 0, src.kind === 'qs' ? 'Quick Start data' : src.tiles ? src.tiles.length + ' parts along the line' : '');
        worker.postMessage({ type: 'run', params: p, source: src, dataKey: src.key });
      });
    });
    return pending;
  }
  var current = null, pendingResolve = null, heldElev = null;       // heldElev: the elevation picture of the run under way
  function onWorker(ev) {
    var m = ev.data;
    if (!current) return;
    if (m.type === 'stage') {
      setStage(m.stage, m.frac, m.detail);
      if (m.stage === 'data' && m.frac >= 1) workerData = current.src;
    } else if (m.type === 'front') {
      showPic('front', m.w, m.h, m.px, m.bounds, cssVar('--tl-front'));
      if (!m.final) setStage('search', Math.max(0.02, m.reach), (m.round > 1 ? 'Try ' + m.round + ' · ' : '') + (m.sections ? 'Section ' + m.section + ' of ' + m.sections + ' · ' : '') + grp(m.explored) + ' cells · ' + pct(m.reach));
    } else if (m.type === 'first') {
      drawFirst(m.line);
    } else if (m.type === 'land') {
      var cp = current.p;
      lastLand = { w: m.w, h: m.h, types: m.types, off: m.off, bounds: m.bounds, present: m.present, steep: m.steep || 0,
                   table: TLR.landTable(cp.land, cp.buildCost, cp.row, cp.custom, cp.clearance) };
      paintLand();
    } else if (m.type === 'elev') {
      heldElev = { w: m.w, h: m.h, z: m.z, bounds: m.bounds, min: m.min, max: m.max };
    } else if (m.type === 'done') {
      workerData = current.src;
      finish(m.out);
    } else if (m.type === 'error') {
      if (m.code === 'fetch' || m.code === 'data') workerData = null;
      finish(null, m.message, m.code === 'fetch' || m.code === 'data' ? 'data' : null);
    }
  }
  function finish(o, err, at) {
    var p = current ? current.p : params();
    var src = current ? current.src : null;
    current = null;
    running = false;
    if (err) {
      failStage(err, at);
      $('mapSub').textContent = err; $('mapSub').classList.add('neg');
      updateStale(); syncPics(); fitEnds();
      if (pendingResolve) pendingResolve(null);
      return;
    }
    o.src = src ? { kind: src.kind, qs: src.qs || null, buildings: src.kind === 'qs' ? 'outside' : src.buildings } : null;
    if (o.coarse && o.coarse.line && !first) drawFirst(o.coarse.line);
    out = o; solvedKey = keyOf(p);
    lastP = p;
    closePanel(o.found);
    if (!o.found) failStage();
    setElev(o.found && heldElev);
    showResults();
    updateStale(); syncPics();
    var last = { key: solvedKey, engine: ENGINE, out: o };
    if (lastElev) last.elev = Towers.pack(lastElev);
    try { localStorage.setItem('abt:tlr:last', JSON.stringify(last)); } catch (e) {}
    try { performance.mark('tlr-solved'); } catch (e) {}
    if (pendingResolve) pendingResolve(o);
  }
  function cancel() {
    if (!running) return;
    job++;
    newWorker();                 // the only way to stop a busy worker; its cached data goes with it
    current = null;
    running = false;
    failStage();
    $('runTitle').textContent = 'Cancelled';
    $('mapSub').textContent = 'Cancelled. Change what you need and press Find route.';
    updateStale(); syncPics();
    if (pendingResolve) pendingResolve(null);
  }
  $('runBtn').addEventListener('click', function () { run(); });
  $('runCancel').addEventListener('click', cancel);
  $('runClose').addEventListener('click', function () { $('runPanel').hidden = true; });
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); if (!$('runBtn').disabled) run(); }
    if (e.key === 'Escape' && picking) setPicking(null);
  });

  /* ── Results ── */
  var lastP = null, shownSym = '';   // the currency symbol the figures on screen were written with
  // The engine a kept result was solved with. 3: avoided land steers the search but is crossed
  // where nothing goes round, at its built cost, so a result kept from before (a No route among
  // them) is solved again rather than shown.
  var ENGINE = 3;
  function setKpi(id, v, sub, neg) {
    $(id).textContent = v; $(id).classList.toggle('neg', !!neg);
    $(id + 'Sub').textContent = sub || '';
  }
  function showResults() {
    var o = out, p = lastP;
    shownSym = sym();
    var csvOk = !!(o && o.found);
    ['geojsonBtn', 'kmlBtn', 'csvBtn'].forEach(function (id) { $(id).disabled = !csvOk; });
    drawShare();
    Towers.show(o);
    if (!o) return;
    if (lastLand) legend(lastLand.present, o.table, lastLand.steep);
    var st = o.straight, cf = o.coarse;
    if (!o.found) {
      clearRoute();
      setKpi('mLen', 'No route', '', true); setKpi('mStraight', '–', ''); setKpi('mAng', '–', '');
      // Avoided land never stops a route (it is crossed at a penalty), so what is left is the sea.
      var why, fix = 'Widen the corridor, or move an end.';
      if (o.reason === 'coarse' && o.coarseReason === 'end') {
        why = 'An end stands in the sea, too far out for the first pass to reach it.';
        fix = 'Move that end onto land.';
      } else if (o.reason === 'coarse') {
        why = 'The sea cuts the start off from the finish.';
        fix = 'A line between these places would need a submarine cable, which this tool does not route.';
      } else if (o.section) {
        why = 'Section ' + o.section + ' of ' + o.sections + ', ' + grp(o.sectionKm[0] / 1000) + ' to ' + grp(o.sectionKm[1] / 1000) + ' km along the first pass, has no way through its corridor.';
      } else why = 'The corridor has no way from the start to the finish.';
      SharedVerdict.set('verdict', { tone: 'bad', title: 'No route: ' + why.charAt(0).toLowerCase() + why.slice(1), body: fix });
      renderTable(); renderAssumptions();
      return;
    }
    drawRoute(o.line);
    var longer = o.length / st.length - 1;
    setKpi('mLen', km(o.length), (longer >= 0 ? pct(longer, 1) + ' longer than' : pct(-longer, 1) + ' shorter than') + ' the straight ' + km(st.length, 1));
    setKpi('mAng', String(o.angles.count), o.angles.count ? 'One every ' + km(o.length / (o.angles.count + 1), 1) + ', the sharpest ' + Math.round(o.angles.max) + '°' : 'Straight from end to end');
    // Against the straight line: what the route saves on it, or what of it the route goes round.
    // With towers a slope limit holds for them, not for the wires: steep ground on the straight line is not avoided land.
    var stAvoid = Towers.ok(o) ? Math.max(0, st.avoided - ((o.terrain && o.terrain.steepStraight) || 0)) : st.avoided;
    if (stAvoid < 5 && Towers.ok(o)) stAvoid = 0;
    if (cf && cf.sea > 500) setKpi('mStraight', grp(cf.sea / 1000) + ' km of sea', 'On the straight line. A first pass on ' + (cf.cell / 1000).toFixed(1) + ' km cells found a way round it');
    else if (stAvoid > 0) setKpi('mStraight', km(stAvoid, 1) + ' avoided', 'On the straight line, which would cross that much avoided land');
    else {
      var save = st.cost - o.cost;
      // The straight line is priced by the metre, its towers never placed: a line that has to stand on its towers may cost more.
      if (Towers.ok(o) && save < -0.005 * st.cost) setKpi('mStraight', money(-save) + ' more', 'Than ' + money(st.cost) + ' for the straight line, where no towers were tried');
      else setKpi('mStraight', save > 0.005 * st.cost ? money(save) + ' less' : 'About the same', 'The straight line would cost ' + money(st.cost));
    }
    // The answer: what the least-cost route costs. Length, the straight line and the angle points are the cards.
    var title, body = '', tone = '';
    if ((o.avoided || 0) > 0) {
      // The route had to cross avoided land: say how much, what, and how to keep the line off it.
      tone = 'warn';
      title = 'The route costs about ' + money(o.cost) + ' but crosses ' + km(o.avoided, 2) + ' of avoided land: nothing in the corridor goes round it.';
      var crossed = [];
      o.byPen.forEach(function (v, i) {
        if (v <= 0) return;
        var name = o.table[i].avoid ? tLower(i, o.table) : 'ground steeper than ' + grp(o.terrain && o.terrain.limit) + '%';
        crossed.push(name + ' (' + km(v / TLR.AVOID_PENALTY, 2) + ')');
      });
      body = 'It crosses ' + list(crossed) + ', drawn red on the map. To keep the line off it, widen the corridor, lower a clearance, enlarge the approach zone, or price that land high in place of avoiding it.';
    } else title = 'The least-cost route costs about <span class="v-num">' + money(o.cost) + '</span>.';
    if (Towers.ok(o)) {
      var tw = o.towers, nb = tw.breaks.length, split = money(tw.cost.towers) + ' of towers and ' + money(o.cost - tw.cost.towers) + ' for the rest.';
      if (nb) { tone = 'bad'; title = 'No line found keeps every tower limit. The best one costs about ' + money(o.cost) + ' and breaks ' + nb + ', listed over the tower schedule.'; }
      else if (!tone) title = 'The line costs about <span class="v-num">' + money(o.cost) + '</span> with its ' + grp(tw.list.length) + ' towers: ' + split;
      else if (tw.cost.over > 0) { tone = ''; title = 'The line costs about ' + money(o.cost) + ' with its ' + grp(tw.list.length) + ' towers: ' + split; body = 'Its wires pass over ' + grp(o.avoided) + ' m of avoided land, drawn red on the map, priced at ' + money(tw.cost.over) + '. No tower stands on it.'; }
    } else if (o.towers) { tone = tone || 'warn'; body += (body ? ' ' : '') + 'The elevation did not load, so no towers are placed' + ((o.terrain || {}).status === 'none' ? ' and the ground counts as flat' : '') + '. Press Find route to try again.'; }
    if ((o.terrain || {}).status === 'none' && !o.towers) body += (body ? ' ' : '') + 'The elevation did not load, so the ground counts as flat.';
    SharedVerdict.set('verdict', { tone: tone, title: title, body: body });
    renderTable(); renderAssumptions();
  }
  /* ── The cost breakdown ──
     By land type: the route's length and its cost in parts (construction on flat ground, what
     the slope adds and the easement), then the angle points, down to
     the Estimated cost, beside the straight line's length on the same land. Under it, with
     the slope on, what each class of ground adds. The parts are the engine's own (measure()),
     so they add up to the cost in the answer. A run saved before the parts
     existed (the last run kept in this browser) shows its cost alone. */
  function tableRows() {
    var o = out, rows = [], has = !!(o.byBuild && o.byLand), n = Math.max(LAND.length, o.table ? o.table.length : 0);
    for (var i = 0; i < n; i++) {
      var a = o.byType ? o.byType[i] || 0 : 0, b = o.straight.byType[i] || 0;
      if (a < 0.5 && b < 0.5) continue;
      rows.push({ i: i, key: tKey(i, o.table), name: tName(i, o.table), len: a, share: o.length ? a / o.length : 0, straight: b, avoid: o.table[i].avoid, cost: o.byCost ? o.byCost[i] : 0,
                  tower: o.byTower ? o.byTower[i] : null, build: has ? o.byBuild[i] : null, slope: has ? o.bySlope[i] : null, land: has ? o.byLand[i] : null, pen: has ? o.byPen[i] : null });
    }
    rows.sort(function (x, y) { return y.len - x.len || y.straight - x.straight; });
    return rows;
  }
  // Which cost columns the table shows: the parts when the run has them, Slope with the slope
  // on.
  function tableCols(o) {
    var has = !!(o && o.found && o.byBuild && o.byLand), tr = o && o.terrain || {};
    return { parts: has, slope: has && (tr.status === 'on' || tr.status === 'part'), towers: has && !!o.byTower };
  }
  function costHead(c) {
    var s = sym() || 'cost', cols = [['Land type', ''], ['Route', 'km'], ['Share', '%']];
    if (c.parts) {
      cols.push([c.towers ? 'Wires' : 'Construction', s]);
      if (c.slope) cols.push(['Slope', s]);
      cols.push(['Easement', s]);
      if (c.towers) cols.push(['Towers', s]);
    }
    cols.push(['Cost', s], ['Straight line', 'km']);
    return cols;
  }
  // The rows of the slope table: each class of ground, its share of the route and what it adds.
  function groundRows(o) {
    var tr = o && o.terrain, cl = tr && tr.classes, by = tr && tr.byClass, sx = tr && tr.byClassSlope;
    if (!o || !o.found || !cl || !by || !sx) return null;
    var rows = [], top = tr.limit > 0 ? tr.limit : null;
    rows.push({ name: 'Flat', from: 0, to: cl[0].pct, factor: 1, len: by[0], slope: sx[0] });
    cl.forEach(function (c, i) {
      var to = i + 1 < cl.length ? cl[i + 1].pct : top;
      rows.push({ name: TERRAIN.filter(function (t) { return t.key === c.key; })[0].name, from: c.pct, to: to, factor: c.factor, len: by[i + 1], slope: sx[i + 1] });
    });
    return rows.filter(function (r) { return r.to == null || r.to > r.from; });
  }
  function slopeRange(r) { return r.from === 0 ? 'under ' + r.to + '%' : r.to == null ? 'from ' + r.from + '%' : r.from + '% to ' + r.to + '%'; }
  function renderTable() {
    var o = out;
    if (!o) { $('tableWrap').innerHTML = ''; return; }
    var rows = tableRows(), c = tableCols(o), head = costHead(c), n = head.length;
    $('tableUnits').textContent = c.towers ? UNITS_TOWERS : UNITS;
    $('tableWrap').classList.toggle('has-towers', c.towers);
    var num = function (v) { return '<td class="num">' + (v == null ? '' : v) + '</td>'; };
    var html = '<div class="table-wrap cost-wrap"><table class="data-table land-table cost-table"><thead><tr>' + head.map(function (h) { return '<th>' + esc(h[0]) + (h[1] ? ' <span class="th-unit">' + esc(h[1]) + '</span>' : '') + '</th>'; }).join('') + '</tr></thead><tbody>';
    // A crossing a few metres long reads "<0.01", not "0.00" beside the money it costs.
    var small = function (v, dp, unit) { var t = (v / unit).toFixed(dp); return v > 0 && +t === 0 ? '&lt;' + Math.pow(10, -dp).toFixed(dp) : t; };
    rows.forEach(function (r) {
      html += '<tr><td class="name"><span class="sw" style="background:var(--tl-' + r.key + ')"></span>' + esc(r.name) + (r.avoid ? ' (avoided)' : '') + '</td>' +
        num(small(r.len, 2, 1000)) + num(small(r.share, 1, 0.01));
      if (c.parts) {
        html += num(grp(r.build));
        if (c.slope) html += num(grp(r.slope));
        html += num(grp(r.land));
        if (c.towers) html += num(grp(r.tower));
      }
      html += num(o.found ? grp(r.cost) : '–') + '<td class="num' + (r.avoid && r.straight > 0 ? ' off' : '') + '">' + (r.straight / 1000).toFixed(2) + '</td></tr>';
    });
    if (o.found) {
      html += '<tr class="total"><td class="name">Line subtotal</td>' + num((o.length / 1000).toFixed(2)) + num('100.0');
      if (c.parts) {
        html += num(grp(o.buildPart - o.slopePart));
        if (c.slope) html += num(grp(o.slopePart));
        html += num(grp(o.landPart));
        if (c.towers) html += num(grp(o.towerPart));
      }
      html += num(grp(o.lineCost)) + num((o.straight.length / 1000).toFixed(2)) + '</tr>';
      var blank = function (k) { var t = ''; for (var j = 0; j < k; j++) t += '<td></td>'; return t; };
      if (c.towers) {
        if (o.overPart > 0) html += '<tr class="sub-row"><td class="name">Wires over avoided land (' + grp(o.towers.over) + ' m × ' + esc(sym()) + grp(o.towers.options.avoidWire) + ')</td>' + blank(n - 3) + num(grp(o.overPart)) + '<td></td></tr>';
      } else html += '<tr class="sub-row"><td class="name">Angle points (' + o.angles.count + ' × ' + esc(sym()) + grp(lastP ? lastP.bendCost : (o.angles.count ? o.bendCost / o.angles.count : 0)) + ')</td>' + blank(n - 3) + num(grp(o.bendCost)) + '<td></td></tr>';
      html += '<tr class="grand"><td class="name">Estimated cost</td>' + blank(n - 3) + num(grp(o.cost)) + '<td></td></tr>';
    }
    html += '</tbody></table></div>';
    var gr = groundRows(o);
    if (gr) {
      html += '<h3 class="cost-sub">Slope by ground</h3><div class="table-wrap"><table class="data-table land-table ground-table"><thead><tr><th>Ground</th><th>Slope</th><th>Factor</th><th>Route <span class="th-unit">km</span></th><th>Share <span class="th-unit">%</span></th><th>' + (c.towers ? 'Adds to wires' : 'Adds') + ' <span class="th-unit">' + esc(sym() || 'cost') + '</span></th></tr></thead><tbody>';
      gr.forEach(function (r) {
        html += '<tr><td class="name">' + esc(r.name) + '</td><td class="num">' + slopeRange(r) + '</td><td class="num">×' + r.factor + '</td>' + num((r.len / 1000).toFixed(2)) + num((o.length ? r.len / o.length * 100 : 0).toFixed(1)) + num(grp(r.slope)) + '</tr>';
      });
      html += '<tr class="total"><td class="name">Slope</td><td></td><td></td>' + num((o.length / 1000).toFixed(2)) + num('100.0') + num(grp(o.slopePart)) + '</tr></tbody></table></div>';
    }
    $('tableWrap').innerHTML = html;
  }
  var UNITS = $('tableUnits').textContent, UNITS_TOWERS = 'Cost by the land crossed, beside the straight line. Slope is what steeper ground adds to the wires; a tower’s own is in its cost.';
  function list(names) { return names.length <= 1 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]; }
  // Each line: its figure in bold, then one sentence, all from the reader's own inputs.
  function renderAssumptions() {
    var o = out, p = lastP || params(), li = [];
    if (!o) { $('assumptions').innerHTML = ''; return; }
    var s = sym(), t = o.table, add = function (lead, rest, html) { li.push('<strong>' + esc(lead) + '</strong> ' + (html ? rest : esc(rest))); };
    add('Construction is ' + s + grp(p.buildCost * 1000) + ' a km on open land,', 'times each land type’s factor, and the land costs its price on an easement ' + p.row + ' m wide.');
    var avoided = [];
    var clr = function (x) { return x.clear > 0 ? ' (with ' + grp(x.clear) + ' m clearance)' : ''; };
    t.forEach(function (x, i) { if (x.avoid) avoided.push(tLower(i, t) + clr(x)); });
    var t0 = o.terrain || {}, placed = Towers.ok(o), steepOn = !placed && (t0.status === 'on' || t0.status === 'part') && t0.limit > 0;
    var kept = avoided.length ? 'Avoided: ' + list(avoided) + (steepOn ? ', and ground steeper than ' + grp(t0.limit) + '%.' : '.') : 'Ground steeper than ' + grp(t0.limit) + '% is avoided.';
    if (avoided.length && placed && /C/.test(o.towers.stages)) add(kept, 'Within ' + p.approach + ' m of either end the line may cross ' + (avoided.length > 1 ? 'them' : 'it') + ' to reach its substations. Elsewhere only its wires may.');
    else if (avoided.length || steepOn) add(kept,
      'The route crosses ' + (avoided.length + (steepOn ? 1 : 0) > 1 ? 'them' : 'it') + ' only where nothing in the corridor goes round, or within ' + p.approach + ' m of either end so the line can reach its substations, and a crossing costs what building on that land costs.');
    var own = t.filter(function (x) { return x.custom; });
    if (own.length) add('Your own land, ' + list(own.map(function (x) { return x.name; })) + ',',
      'drawn on the map, takes the place of the land, roads and buildings OpenStreetMap shows under ' + (own.length > 1 ? 'it, each' : 'it') + ' at its own factor and price' +
      (own.length > 1 ? '; where two overlap, the one lower in the list wins.' : '.'));
    if (p.bendCost > 0) add('An angle point costs ' + money(p.bendCost) + ' extra,', 'so the route keeps a bend only where it saves more than that.');
    add((o.grid.cellMax && o.grid.cellMax !== o.grid.cell ? 'Grids of ' + o.grid.cell + ' to ' + o.grid.cellMax + ' m, ' + (p.buffer / 1000) + ' km either side of each section:' : 'A ' + o.grid.cell + ' m grid, ' + (p.buffer / 1000) + ' km either side of the ' + (o.coarse ? 'path' : 'straight line') + ':'), grp(o.grid.inside || o.grid.N) + ' cells, each taking the land type at its centre and joined to ' + ({ 1: 8, 2: 16, 3: 32 }[p.k]) + ' neighbours, so the search turns in steps no coarser than ' + ({ 1: '45', 2: '26.6', 3: '18.4' }[p.k]) + '°.');
    if (o.coarse) {
      var cf = o.coarse;
      add('A first pass on ' + (cf.cell / 1000).toFixed(1) + ' km cells, ' + grp(cf.buffer / 1000) + ' km either side of the straight line,', 'steers round the sea and large lakes' +
        (typeof cf.parks === 'number' ? ' and ' + grp(cf.parks) + ' avoided national parks and reserves with a boundary over ' + grp(Math.round(cf.parkMin / 1000)) + ' km long' : cf.parks === 'failed' ? ' only: the parks could not be downloaded' : '') +
        '. The detailed search then follows it' + (cf.sections ? ' in ' + cf.sections + ' straight section' + (cf.sections === 1 ? '' : 's') + ', ' + (p.buffer / 1000) + ' km either side of each' : '') + ', where the sea is avoided. The straight-line figures come from the first pass’s grid.' +
        (cf.tries > 1 ? ' Where a section crossed avoided land, the first pass learned those areas from the section’s land use and searched again, ' + cf.tries + ' tries in all.' : ''));
    }
    if (o.src && o.src.kind === 'qs') add('Land use is OpenStreetMap’s, baked into this Quick Start.', 'Land with nothing mapped counts as open land, and buildings inside residential areas are left to the area.');
    else if (o.src) add('Land use is OpenStreetMap’s, downloaded for this run.', 'Land with nothing mapped counts as open land' + (o.src.buildings ? '.' : ', and buildings were not downloaded for a box over ' + grp(BUILDINGS_KM2) + ' km².'));
    var tr = o.terrain || { status: 'off' };
    if (tr.status === 'on' || tr.status === 'part') {
      var cl = tr.classes || [];
      add('Construction is ' + list(cl.map(function (c) { return '×' + c.factor + ' on ' + TERRAIN.filter(function (t) { return t.key === c.key; })[0].name.toLowerCase() + ' ground (from ' + c.pct + '%)'; })) + ',',
        'by the slope under each cell, read from elevation at about ' + grp(tr.pixel) + ' m a pixel (AWS Terrain Tiles)' +
        '.' +
        (tr.status === 'part' ? ' Some sections had no elevation and count as flat.' : ''));
    } else if (tr.status === 'none') add('The ground counts as flat:', 'its elevation did not load for this run. Press Find route again to try.');
    else add(placed ? 'The cost counts the ground as flat,' : 'The ground is flat,', 'as Slope is set on the Land tab.' + (placed ? ' The towers stand on its real heights.' : ''));
    if (Towers.ok(o)) towerAssumptions(o, p, add);
    else if (o.towers) add('No towers are placed:', 'the elevation they stand on did not load for this run.');
    else add('Towers are not placed.', 'Where each tower stands, its height and the crossings of other lines are left to the design that follows.');
    $('assumptions').innerHTML = li.map(function (x) { return '<li>' + x + '</li>'; }).join('');
  }

  // What the towers assume, from the run's own figures.
  function towerAssumptions(o, p, add) {
    var t = o.towers, q = t.options, s = sym(), n = function (v) { return String(Math.round(v * 100) / 100); }, D = TWR.DEF, rate = s === 'Rp' ? Towers.RUPIAH : 1;
    add('The towers stand on elevation data about 30 m a pixel,', 'which suits counting and pricing them, not their final heights: those need a survey of the ground.');
    var own = Object.keys(D).some(function (k) { return q[k] !== D[k] * (k === 'cost' || k === 'avoidWire' ? rate : 1); });
    if (!own) add('Tower and conductor figures are planning defaults', 'for one 132 kV family of towers with ACSR Drake.');
    add('The conductor clears the ground by ' + n(q.need) + ' m at ' + n(q.hot) + ' °C:', n(q.clear) + ' m, and ' + n(q.margin) + ' m for the error in the elevation. It is strung to ' + n(q.everyday) + '% of its strength at 15 °C.');
    add('Towers take ' + s + grp(t.flat.perM, t.flat.perM < 100 ? 2 : 0) + ' of the ' + s + grp(p.buildCost, p.buildCost < 100 ? 2 : 0) + ' a metre costs on flat open land,', 'the cheapest straight towers there (' + n(t.flat.h) + ' m, every ' + grp(t.flat.span) + ' m), and the wires the rest.');
    add('Each tower pays the land and slope factor of its own site.', 'Wires over water, roads and railways pay open land’s factor.');
    var steep = o.terrain && o.terrain.limit > 0, off = o.table.some(function (r) { return r.avoid; }), near = [off && 'avoided land', steep && 'steep ground'].filter(Boolean);
    add('No tower stands on water, a road, a railway' + (off ? ', a building or avoided land' : ' or a building') + (steep ? ', nor on ground steeper than ' + grp(o.terrain.limit) + '%.' : '.'),
      (t.breaks.some(function (b) { return b.kind === 'site'; }) ? 'The broken limits name those that had to. ' : '') + (steep ? 'Wires may cross steep ground anywhere. ' : '') + 'The two ends stand where you put them.');
    if (near.length) add('Within ' + p.approach + ' m of either end', 'a tower may stand on ' + list(near) + '.');
    if (/C/.test(t.stages) || t.breaks.length) add('The route was searched again together with its towers,', 'because none on the first route kept every limit. ' + (!/C/.test(t.stages) ? 'No better line came of it, so the first is kept.' : t.over > 0 ? 'Its wires cross ' + grp(t.over) + ' m of avoided land, priced at ' + s + grp(q.avoidWire) + ' a metre.' : 'Its wires could cross avoided land at ' + s + grp(q.avoidWire) + ' a metre, and cross none.'));
    add('Clearance to other lines’ wires is not checked,', 'nor are ice, a broken wire or the foundations.');
  }

  /* ── Downloads ── */
  function stamp() { var d = new Date(), z = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
  function save(name, text, type) {
    var blob = new Blob([text], { type: type }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function endName(w) { return (ends[w] && ends[w].name) || (w === 'start' ? 'Start' : 'Finish'); }
  $('geojsonBtn').addEventListener('click', function () {
    if (!out || !out.found) return;
    var ll = function (q) { return [q[1], q[0]]; }, Z = out.lineZ;
    var props = { name: 'Least-cost route', length_m: Math.round(out.length), cost: Math.round(out.cost), currency_symbol: sym(), angle_points: out.angles.count, cell_m: out.grid.cell };
    if (out.terrain && out.terrain.profile) { props.slope_cost = Math.round(out.slopePart || 0); props.steepest_ground_pct = Math.round(out.terrain.maxSlope); }
    if (out.avoided > 0) props.avoided_land_m = Math.round(out.avoided);
    if (Towers.ok(out)) { props.towers = out.towers.list.length; props.towers_cost = Math.round(out.towers.cost.towers); props.broken_limits = out.towers.breaks.length; }
    var fc = { type: 'FeatureCollection', features: [
      { type: 'Feature', properties: props,
        geometry: { type: 'LineString', coordinates: out.line.map(function (q, i) { return Z && Z[i] != null ? [q[1], q[0], Z[i]] : ll(q); }) } },
      { type: 'Feature', properties: { name: endName('start'), role: 'start' }, geometry: { type: 'Point', coordinates: ll(out.line[0]) } },
      { type: 'Feature', properties: { name: endName('finish'), role: 'finish' }, geometry: { type: 'Point', coordinates: ll(out.line[out.line.length - 1]) } }
    ].concat(Towers.ok(out) ? Towers.features() : []) };
    save('transmission-line-route-' + stamp() + '.geojson', JSON.stringify(fc, null, 1), 'application/geo+json');
  });
  $('kmlBtn').addEventListener('click', function () {
    if (!out || !out.found) return;
    var c = out.line.map(function (q, i) { return q[1] + ',' + q[0] + ',' + (out.lineZ && out.lineZ[i] != null ? out.lineZ[i] : 0); }).join(' ');
    var pm = function (n, q) { return '<Placemark><name>' + esc(n) + '</name><Point><coordinates>' + q[1] + ',' + q[0] + ',0</coordinates></Point></Placemark>'; };
    var kml = '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Least-cost transmission line route</name>' +
      '<Style id="r"><LineStyle><color>ffd14f1f</color><width>4</width></LineStyle></Style>' +
      '<Placemark><name>Least-cost route</name><description>' + km(out.length) + ', ' + esc(money(out.cost)) + ', ' + out.angles.count + ' angle points</description><styleUrl>#r</styleUrl><LineString><tessellate>1</tessellate><coordinates>' + c + '</coordinates></LineString></Placemark>' +
      pm(endName('start'), out.line[0]) + pm(endName('finish'), out.line[out.line.length - 1]) + (Towers.ok(out) ? Towers.kml() : '') + '</Document></kml>';
    save('transmission-line-route-' + stamp() + '.kml', kml, 'application/vnd.google-earth.kml+xml');
  });
  $('svgBtn').addEventListener('click', function () {
    var x = out && out.found ? exportSvgText() : null;
    if (x) save('transmission-line-route-' + stamp() + '.svg', x.text, 'image/svg+xml');
  });
  $('pngBtn').addEventListener('click', function () {
    if (!out || !out.found) return;
    pngCanvas().then(function (cv) {
      cv.toBlob(function (b) {
        if (!b) return;
        var a = document.createElement('a');
        a.href = URL.createObjectURL(b); a.download = 'transmission-line-route-' + stamp() + '.png';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      }, 'image/png');
    });
  });
  $('copyBtn').addEventListener('click', function () {
    if (out && out.found) SharedShare.copyImage(function () { return pngCanvas(); }, $('copyBtn'));
  });
  $('csvBtn').addEventListener('click', function () {
    if (!out) return;
    var o = out, c = tableCols(o), head = costHead(c), n = head.length, r0 = Math.round;
    var lines = [head.map(function (h) { return h[1] ? h[0] + ' (' + h[1] + ')' : h[0]; }).concat(['Avoided']).join(',')];
    tableRows().forEach(function (r) {
      var v = ['"' + r.name + '"', (r.len / 1000).toFixed(3), (r.share * 100).toFixed(2)];
      if (c.parts) { v.push(r0(r.build)); if (c.slope) v.push(r0(r.slope)); v.push(r0(r.land)); if (c.towers) v.push(r0(r.tower)); }
      v.push(o.found ? r0(r.cost) : '', (r.straight / 1000).toFixed(3), r.avoid ? 'yes' : 'no');
      lines.push(v.join(','));
    });
    if (o.found) {
      var v = ['Line subtotal', (o.length / 1000).toFixed(3), '100.00'];
      if (c.parts) { v.push(r0(o.buildPart - o.slopePart)); if (c.slope) v.push(r0(o.slopePart)); v.push(r0(o.landPart)); if (c.towers) v.push(r0(o.towerPart)); }
      v.push(r0(o.lineCost), (o.straight.length / 1000).toFixed(3), '');
      lines.push(v.join(','));
      var pad = function (k) { return new Array(k + 1).join(','); };
      if (c.towers) { if (o.overPart > 0) lines.push('Wires over avoided land' + pad(n - 3) + ',' + r0(o.overPart) + ',,'); }
      else lines.push('"Angle points (' + o.angles.count + ')"' + pad(n - 3) + ',' + r0(o.bendCost) + ',,');
      lines.push('Estimated cost' + pad(n - 3) + ',' + r0(o.cost) + ',,');
    }
    var gr = groundRows(o);
    if (gr) {
      lines.push('', 'Ground,Slope (%),Factor,Route (km),Share (%),' + (c.towers ? 'Adds to wires' : 'Adds') + ' (' + (sym() || 'cost') + ')');
      gr.forEach(function (r) { lines.push(r.name + ',' + slopeRange(r) + ',' + r.factor + ',' + (r.len / 1000).toFixed(3) + ',' + (o.length ? r.len / o.length * 100 : 0).toFixed(2) + ',' + r0(r.slope)); });
    }
    save('transmission-line-cost-' + stamp() + '.csv', lines.join('\n'), 'text/csv');
  });

  /* ── Quick Starts ── */
  function setDefaults() {
    $('corridor').value = DEF.corridor; $('cell').value = DEF.cell; $('moves').value = DEF.moves; $('firstPass').value = DEF.firstPass;
    $('approach').value = DEF.approach; $('currency').value = DEF.currency;
    $('slope').value = DEF.slope; $('maxSlope').value = DEF.maxSlope;
    TERRAIN.forEach(function (t) { $('slope' + t.key).value = t.from; $('factor' + t.key).value = t.factor; });
    $('buildCost').value = grp(DEF.buildCost); $('row').value = DEF.row; $('bendCost').value = grp(DEF.bendCost); $('clearance').value = DEF.clearance;
    LAND.forEach(function (t) { $('fac_' + t.key).value = t.factor; $('prc_' + t.key).value = String(t.price); $('avd_' + t.key).checked = t.avoid; if (t.key !== 'building') $('clr_' + t.key).value = ''; });
    // Its tower figures start again too; whether towers are placed is left as the reader set it.
    Towers.defaults(1);
    // A Quick Start is its own scenario: land types drawn for another place go with the rest.
    if (custom.length) setCustom([]);
  }
  function applyPreset(key, go) {
    var q = QUICK[key];
    if (!q) return false;
    setDefaults();
    Object.keys(q.set).forEach(function (k) { $(k).value = q.set[k]; });
    $('showLand').checked = true; $('showFront').checked = false; elevBox.checked = true; setElev(null);
    setEnd('start', q.start[0], q.start[1], q.startName, true);
    setEnd('finish', q.finish[0], q.finish[1], q.finishName, true);
    document.querySelectorAll('.quick-start-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-preset') === key); });
    syncForm();
    clearRoute();
    fitEnds();
    updateStale();
    if (persist) persist.schedule();
    if (go) run();
    return q.name;
  }
  document.querySelectorAll('.quick-start-btn').forEach(function (b) {
    b.addEventListener('click', function () { applyPreset(b.getAttribute('data-preset'), true); });
  });

  /* ── Wiring ── */
  buildLandRows();
  $('addLandBtn').addEventListener('click', addCustom);
  ['input', 'change'].forEach(function (ev) {
    $('customRows').addEventListener(ev, function (e) {
      var row = e.target.closest('.cust-row');
      if (!row) return;
      readCustomRow(row);
      if (ev === 'change') {
        // The names on the buttons, the map's tooltips and the area line follow the row.
        var c = custom[+row.getAttribute('data-i')];
        row.querySelector('.cust-draw').setAttribute('title', 'Draw ' + c.name + ' on the map');
        row.querySelector('.cust-draw').setAttribute('aria-label', 'Draw ' + c.name + ' on the map');
        row.querySelector('.cust-del').setAttribute('title', 'Remove ' + c.name);
        row.querySelector('.cust-del').setAttribute('aria-label', 'Remove ' + c.name);
        if (e.target.classList.contains('cust-name')) e.target.value = c.name;
        drawCustom();
      }
    });
  });
  $('customRows').addEventListener('click', function (e) {
    var b = e.target.closest('button'), row = e.target.closest('.cust-row');
    if (!b || !row) return;
    var i = +row.getAttribute('data-i');
    if (b.classList.contains('cust-draw')) drawCustomAreas(i);
    else if (b.classList.contains('cust-del')) removeCustom(i);
  });
  SharedSeg.fromSelect($('moves'), { ariaLabel: 'Angle resolution', labelOf: function (o) { return o.textContent.trim(); } });
  SharedSeg.fromSelect($('firstPass'), { ariaLabel: 'First pass round sea and parks', labelOf: function (o) { return o.textContent.trim(); } });
  SharedSeg.fromSelect($('slope'), { ariaLabel: 'Slope', labelOf: function (o) { return o.textContent.trim(); } });
  if (window.SharedSlider) SharedSlider.scan();
  ['buildCost', 'bendCost'].forEach(function (id) { SharedFmt.attachCurrencyInput($(id), { maxDecimals: 0 }); });
  document.querySelectorAll('.end-find').forEach(function (b) {
    b.addEventListener('click', function () { var w = b.getAttribute('data-end'); findEnd(w).then(function (ok) { if (ok) fitEnds(); }); });
  });
  document.querySelectorAll('.end-pick').forEach(function (b) {
    b.addEventListener('click', function () { var w = b.getAttribute('data-end'); setPicking(picking === w ? null : w); });
  });
  ['start', 'finish'].forEach(function (w) {
    var inp = $(w);
    inp.setAttribute('role', 'combobox');
    inp.setAttribute('aria-autocomplete', 'list');
    inp.setAttribute('aria-controls', w + 'List');
    inp.setAttribute('aria-expanded', 'false');
    inp.addEventListener('input', function () { suggest(w); });
    inp.addEventListener('focus', function () {
      if (parseCoord(inp.value)) setTimeout(function () { inp.select(); }, 0);   // typing a place replaces the coordinates
      else if (inp.value.trim()) suggest(w);
    });
    inp.addEventListener('blur', function () { setTimeout(function () { if (document.activeElement !== inp) hideList(w); }, 120); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (moveAt(w, e.key === 'ArrowDown' ? 1 : -1)) e.preventDefault(); return; }
      if (e.key === 'Escape') { if (!$(w + 'List').hidden) { e.preventDefault(); e.stopPropagation(); hideList(w); } return; }
      if (e.key === 'Enter') { e.preventDefault(); findEnd(w).then(function (ok) { if (ok) fitEnds(); }); }
    });
    $(w).addEventListener('change', function () { readEnd(w); if (ends[w]) placeMarker(w); else { placeMarker(w); showEndSub(w, 'Press Enter or the magnifier to find this place.'); } });
  });
  Towers.wire({ sym: sym, money: money, grp: grp, km: km, esc: esc, cssVar: cssVar, rgbOf: rgbOf, save: save, stamp: stamp });
  Towers.onMark(spotTower);
  var form = document.querySelector('.controls');
  form.addEventListener('input', function (e) {
    if (e.target.closest('.end-wrap')) { updateStale(); return; }
    document.querySelectorAll('.quick-start-btn.active').forEach(function (b) { b.classList.remove('active'); });
    changed();
  });
  form.addEventListener('change', function (e) { if (!e.target.closest('.end-wrap')) changed(); });
  $('showLand').addEventListener('change', function () { if (lastElev && $('showLand').checked) elevBox.checked = false; syncPics(); });
  elevBox.addEventListener('change', function () { if (lastElev && elevBox.checked) $('showLand').checked = false; syncPics(); });
  $('showFront').addEventListener('change', syncPics);
  $('fitBtn').addEventListener('click', fitEnds);

  // ⤢ Full screen: the card fills the window; Esc or the button puts it back.
  var full = false;
  function setFull(on) {
    full = on;
    $('mapCard').classList.toggle('is-full', on);
    document.documentElement.classList.toggle('map-full-open', on);
    var b = $('mapFull'), label = on ? 'Put the map back in the page' : 'Enlarge the map to fill the screen';
    b.setAttribute('aria-pressed', String(on)); b.title = label; b.setAttribute('aria-label', label);
    setTimeout(function () { if (map) map.invalidateSize(); }, 60);
  }
  $('mapFull').addEventListener('click', function () { setFull(!full); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && full && !picking) setFull(false); });

  /* ── Mini cache, scenario files and AI links ── */
  initMap();
  setDefaults();
  var persist = null, restored = false;
  persist = Persist.init(TOOL, {
    extra: {
      save: function () { return { labels: { start: labels.start, finish: labels.finish }, custom: customSave() }; },
      restore: function (d) {
        if (!d || typeof d !== 'object' || !d.labels) return;
        labels.start = typeof d.labels.start === 'string' ? d.labels.start.slice(0, 200) : '';
        labels.finish = typeof d.labels.finish === 'string' ? d.labels.finish.slice(0, 200) : '';
      }
    },
    onRestore: function (saved) {
      restored = true;
      // The reader's own land types; a save from before they existed has none.
      var ex = saved && saved.__extra;
      setCustom(ex && typeof ex === 'object' && Array.isArray(ex.custom) ? ex.custom : []);
      // State saved before the first pass existed solves as it did then: one straight corridor.
      var f = saved && (saved.__fields || saved), has = function (k) { return Object.prototype.hasOwnProperty.call(f, k); };
      if (f && typeof f === 'object' && !has('v:firstPass')) $('firstPass').value = 'off';
      // State saved before slope existed solves over flat ground, and before bare rock, scree and
      // sand had their own rows it counted them as open land: they take open land's figures.
      if (f && typeof f === 'object' && !has('v:slope')) $('slope').value = 'off';
      // State saved before the towers, or with their tab untouched, places none.
      if (f && typeof f === 'object' && !has('c:towersOn')) Towers.reset($('currency').value);
      // State saved before every land type had a clearance kept one round buildings only.
      if (f && typeof f === 'object') LAND.forEach(function (t) { if (t.key !== 'building' && !has('v:clr_' + t.key)) $('clr_' + t.key).value = ''; });
      if (f && typeof f === 'object') GROUND.forEach(function (k) {
        if (!has('v:fac_' + k)) $('fac_' + k).value = $('fac_open').value;
        if (!has('v:prc_' + k)) $('prc_' + k).value = $('prc_open').value;
        if (!has('c:avd_' + k)) $('avd_' + k).checked = $('avd_open').checked;
      });
      if (!persist) return;
      afterRestore();
      // A file or an Undo opened after the start: solve it at once when its corridor needs no download.
      if (started) { var p = params(); if (p.start && p.finish && sourceFor(p).kind === 'qs') run(); }
    }
  });
  // With the towers off and their tab untouched, a file and a link carry nothing of them: they are
  // what they were before the tab existed.
  var snapAll = persist.snapshot;
  persist.snapshot = function () { var b = snapAll(); if (b && b.__fields && Towers.untouched()) Towers.strip(b.__fields); return b; };
  function afterRestore() {
    // A select value that is gone falls back to the default (an old save never leaves a blank).
    if (!$('cell').value) $('cell').value = DEF.cell;
    if (!$('moves').value) $('moves').value = DEF.moves;
    if (!$('firstPass').value) $('firstPass').value = DEF.firstPass;
    if (!$('slope').value) $('slope').value = DEF.slope;
    ['start', 'finish'].forEach(function (w) { ends[w] = null; readEnd(w); showEndSub(w); if (!ends[w] && $(w).value.trim()) showEndSub(w, 'Found when you press Find route.'); placeMarker(w); });
    document.querySelectorAll('.quick-start-btn.active').forEach(function (b) { b.classList.remove('active'); });
    out = null; solvedKey = null; clearRoute(); clearFirst(); setElev(null); Towers.show(null);
    syncForm(); fitEnds(); updateStale();
  }
  SharedScenario.mount('.quick-start-row', { tool: TOOL, persist: persist });
  if (window.SharedAgent) SharedAgent.register({
    tool: TOOL,
    // A Quick Start from a link sets its corridor without running: the link then says whether to run.
    preset: function (key) { return applyPreset(String(key).toLowerCase(), false); },
    // json={"land":[{ name, factor, price, avoid, clear, areas: [[[lat, lon], ...], ...] }, ...]}: the
    // reader's own land types, in place of any the page had.
    json: function (obj, extra, api) {
      var list = Array.isArray(obj) ? obj : obj && Array.isArray(obj.land) ? obj.land : null;
      if (!list) { api.error('json: no "land" list of land types'); return false; }
      if (list.length > TLR.MAX_CUSTOM) api.error('json: ' + list.length + ' land types, of which the first ' + TLR.MAX_CUSTOM + ' are used');
      var used = {}, kept = list.slice(0, TLR.MAX_CUSTOM).map(function (c, i) {
        var o = cleanCustom(c, i, used), raw = c && (c.areas || c.polys);
        if (Array.isArray(raw) && raw.length !== o.polys.length) api.error('json: ' + o.name + ': ' + (raw.length - o.polys.length) + ' area(s) skipped, each needs three corners or more as [latitude, longitude]');
        ['factor', 'price', 'clear'].forEach(function (k) { if (c && c[k] != null && +c[k] !== o[k] && isFinite(+c[k])) api.clamp('json ' + o.name + ' ' + k, +c[k], o[k]); });
        return o;
      });
      extra.custom = kept;
      var areas = kept.reduce(function (s, c) { return s + c.polys.length; }, 0);
      return { value: kept.length + (kept.length === 1 ? ' land type, ' : ' land types, ') + areas + (areas === 1 ? ' area' : ' areas') };
    },
    describe: function (key) { return key === 'json' ? { label: 'Your own land types', el: $('customRows').closest('.field-group') } : null; }
  });

  /* ── Download Report ── */
  report = window.ToolReport && !(window.SharedShare && SharedShare.embedded) ? ToolReport.attach({
    tool: TOOL, button: $('reportBtn'), files: ['report-eq.js', 'report-map.js', 'report.js'],
    staleTitle: 'The inputs changed. Find the route again to report on it.',
    state: function () { return !out || !out.found ? 'none' : running ? 'busy' : isStale() ? 'stale' : 'ready'; },
    data: function () {
      return { out: out, p: lastP, sym: shownSym, a: ends.start && ends.start.name, b: ends.finish && ends.finish.name,
               present: lastLand && lastLand.present, elev: lastElev, svg: function (view, layer) { var x = exportSvgText({ layer: layer || 'land', title: '', mark: false, summary: false, view: view, mapW: 720, mapH: 460, minW: 600, nameMax: 34, dotR: 2.2, dotW: 1.2, endR: 4.5 }); return x.text; } };
    },
    // The map under the route and the borders of the locator, before a word is written.
    prepare: function (input) { return TLRReportMap.prepare(input); }
  }) : null;

  /* ── Start ── */
  var started = false;
  if (restored) afterRestore();
  else applyPreset('bunbury', false);
  syncForm();
  // A run that needs nothing from the internet but the map tiles starts at once: a Quick
  // Start's own data. A corridor that needs Overpass waits for the reader, unless the last
  // run of these very inputs is still kept.
  (function start() {
    var p = params();
    if (!p.start || !p.finish) { updateStale(); return; }
    var key = keyOf(p), kept = null;
    try { kept = JSON.parse(localStorage.getItem('abt:tlr:last') || 'null'); } catch (e) {}
    var src = sourceFor(p);
    if (/[#&]load/.test(location.hash)) { updateStale(); return; }      // an AI link runs it (or not) itself
    if (src.kind === 'qs') { run(); return; }
    if (kept && kept.key === key && kept.engine === ENGINE && kept.out) {
      out = kept.out; solvedKey = key; lastP = p;
      if (kept.elev && Towers.ok(out)) setElev(Towers.unpack(kept.elev));
      showResults(); fitEnds();
    }
    updateStale();
  })();
  started = true;

  // The tour points at the results: a stale or missing result is found first.
  window.__TLR_TOUR = {
    ensureResults: function () { if (!running && isStale()) return run(); return pending; }
  };
  // For the guide's scenes and the checks.
  window.TLRApp = {
    get out() { return out; }, get running() { return running; }, get stale() { return isStale(); },
    run: run, cancel: cancel, applyPreset: applyPreset, params: params, map: function () { return map; }, setEnd: setEnd,
    get custom() { return customSave(); }, setCustom: function (list) { setCustom(list); changed(); }
  };
})();
