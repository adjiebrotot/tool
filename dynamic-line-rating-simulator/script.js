/* Dynamic Line Rating Simulator.

   A line between two ends on a map, a stretch of hourly weather (NASA POWER at the line's
   midpoint, or the reader's own CSV file), a conductor, and the rating it carries each hour
   by IEEE 738 and CIGRE TB 601 (dlr-core.js, after pypacity), set beside its static rating.

   The run is a gate (▶ Rate the line): NASA POWER is fetched, so nothing works itself out
   while the reader types. A Quick Start's weather is baked in qs/ and found again whenever
   the ends and dates fall inside it; any other NASA download is kept for the session, and
   the last one across a reload, so pressing Rate again after a change to the conductor or
   the method never downloads twice. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var DLR = window.DLR;
  var TOOL = 'dynamic-line-rating-simulator';

  /* ── Quick Starts: three real lines, a year of NASA POWER weather each in qs/ ──
     The ends are the Transmission Line Optimal Router's Quick Starts. Keep start, finish and
     the baked span the same as _build/qs.mjs. */
  var QUICK = {
    bunbury: { name: 'Bunbury', start: [-33.35077, 115.70126], finish: [-33.15301, 115.76628],
               startName: 'Picton Substation', finishName: 'Kemerton Terminal', zone: 'Australia/Perth',
               set: { conductor: 'LA-280', bundle: '1', tmax: 75, loadMode: 'none' } },
    hunter:  { name: 'Hunter Valley', start: [-32.39912, 150.94525], finish: [-32.53131, 151.07635],
               startName: 'Bayswater Substation', finishName: 'Singleton Substation', zone: 'Australia/Sydney',
               set: { conductor: 'DRAKE', bundle: '2', tmax: 85, loadMode: 'constant', load: 1600, thermal: 'transient', absorp: 0.8, emiss: 0.8 } },
    java:    { name: 'West Java', start: [-6.86437, 107.35376], finish: [-6.83953, 107.48860],
               startName: 'GITET Saguling', finishName: 'Gardu Induk Padalarang Baru', zone: 'Asia/Jakarta',
               set: { conductor: 'LA-455', bundle: '2', tmax: 75, loadMode: 'none' } }
  };
  var QS_FROM = Date.UTC(2024, 11, 31), QS_TO = Date.UTC(2026, 0, 1, 23);   // the baked hours, UTC
  Object.keys(QUICK).forEach(function (k) {
    var q = QUICK[k], m = DLR.midpoint({ lat: q.start[0], lon: q.start[1] }, { lat: q.finish[0], lon: q.finish[1] });
    q.mid = [+m.lat.toFixed(4), +m.lon.toFixed(4)];
  });
  // The page opens on these; a Quick Start sets them first and then its own.
  var DEF = { source: 'nasa', dateFrom: '2025-01-01', dateTo: '2025-12-31', tz: 'auto', conductor: 'DRAKE', bundle: '1', tmax: 75,
              absorp: 0.5, emiss: 0.5, loadMode: 'none', load: 800, thermal: 'transient', method: 'both', solar: 'measured',
              atmosphere: 'clear', ns: 1, albedo: 0.1, windFactor: 1, elev: '', sTa: 40, sV: 0.61, sAngle: 90, sS: 1000,
              cDiam: 28.12, cWire: 4.44, cR25: 0.07284, cR75: 0.08689, cHeatAl: 1139.5, cHeatSt: 351.7 };
  var MAX_DAYS = 366, MAX_ROWS = 20000;
  var METHOD_NAME = { ieee: 'IEEE 738', cigre: 'CIGRE TB 601' };

  /* ── Small helpers ── */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function grp(n, dp) { return Number(n).toLocaleString('en', { minimumFractionDigits: dp || 0, maximumFractionDigits: dp || 0 }); }
  function amps(v) { return isFinite(v) ? grp(Math.round(v)) + ' A' : '–'; }
  // A share as a percentage that never rounds a few hours away: 99.86% reads 99.9%, not 100%.
  function pct(x, dp) {
    dp = dp == null ? 0 : dp;
    var s = (x * 100).toFixed(dp);
    while (dp < 2 && ((+s === 100 && x < 1) || (+s === 0 && x > 0))) { dp++; s = (x * 100).toFixed(dp); }
    return s + '%';
  }
  function signed(x, dp) { var s = (x * 100).toFixed(dp == null ? 0 : dp); return (x >= 0 ? '+' : '−') + s.replace('-', '') + '%'; }
  function cssVar(name) { return getComputedStyle(document.body).getPropertyValue(name).trim(); }
  function numVal(id, dflt) { var v = parseFloat($(id).value); return isFinite(v) ? v : dflt; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function two(n) { return (n < 10 ? '0' : '') + n; }
  /* ── The line's clock ──
     Every time is kept in UTC ms and read on a clock: the time zone at the line (daylight
     saving included, through the browser's own zone data) or a fixed offset the reader picks.
     shift(t) is how far the clock runs ahead of UTC at t; toUtc turns a wall time back. */
  var zoneFmt = {};
  function zoneShift(zone, t) {
    var f = zoneFmt[zone] || (zoneFmt[zone] = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
    var o = {};
    f.formatToParts(t).forEach(function (x) { o[x.type] = x.value; });
    return Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour % 24, +o.minute, +o.second) - Math.floor(t / 1000) * 1000;
  }
  function zoneWorks(zone) { try { zoneShift(zone, 0); return true; } catch (e) { return false; } }
  var clocks = {};
  function makeClock(zone, hours) {
    var key = zone || 'fixed:' + hours;
    if (clocks[key]) return clocks[key];
    var memo = {};
    var shift = zone ? function (t) { var k = Math.floor(t / 900000); return k in memo ? memo[k] : (memo[k] = zoneShift(zone, k * 900000)); }
                     : function () { return hours * 3600000; };
    clocks[key] = {
      zone: zone || null, label: zone || tzLabel(hours), shift: shift,
      toUtc: function (wall) { return wall - shift(wall - shift(wall)); }
    };
    return clocks[key];
  }
  var UTC0 = makeClock(null, 0);
  function local(ms, clk) { return new Date(ms + clk.shift(ms)); }
  // A time in UTC ms, on a clock, as words.
  function whenText(ms, clk, withDay) {
    var d = local(ms, clk);
    return (withDay ? DOW[d.getUTCDay()] + ' ' : '') + d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ', ' + two(d.getUTCHours()) + ':' + two(d.getUTCMinutes());
  }
  // As the hourly CSV writes it, with the offset that held then: 2025-01-15 13:00+11:00.
  function isoLocal(ms, clk) {
    var d = local(ms, clk), s = clk.shift(ms) / 60000, a = Math.abs(s);
    return d.getUTCFullYear() + '-' + two(d.getUTCMonth() + 1) + '-' + two(d.getUTCDate()) + ' ' + two(d.getUTCHours()) + ':' + two(d.getUTCMinutes()) +
      (s < 0 ? '-' : '+') + two(Math.floor(a / 60)) + ':' + two(a % 60);
  }
  function tzLabel(off) {
    var s = off < 0 ? '−' : '+', a = Math.abs(off), h = Math.floor(a), m = Math.round((a - h) * 60);
    return 'UTC' + s + two(h) + ':' + two(m);
  }
  function dayMs(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; }
  function save(name, text, type) {
    var blob = text instanceof Blob ? text : new Blob([text], { type: type || 'text/plain' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ── Pickers filled from the engine ── */
  (function fillPickers() {
    var c = $('conductor');
    c.innerHTML = DLR.CONDUCTORS.map(function (x) { return '<option value="' + x.id + '">' + esc(x.name) + '</option>'; }).join('') +
      '<option value="custom">Custom</option>';
    c.value = DEF.conductor;
    var offs = [-12, -11, -10, -9.5, -9, -8, -7, -6, -5, -4, -3.5, -3, -2, -1, 0, 1, 2, 3, 3.5, 4, 4.5, 5, 5.5, 5.75, 6, 6.5, 7, 8, 8.75, 9, 9.5, 10, 10.5, 11, 12, 12.75, 13, 14];
    $('tz').innerHTML = '<option value="auto">Auto</option>' + offs.map(function (o) { return '<option value="' + o + '">' + tzLabel(o) + '</option>'; }).join('');
    $('tz').value = 'auto';
  })();

  /* ── The two ends ──
     As the Transmission Line Optimal Router takes them: a field that reads as "latitude,
     longitude" is the point itself; anything else is a place, suggested as the reader types
     (Photon) and found on Enter (Photon, else Nominatim). */
  var ends = { start: null, finish: null };
  var labels = { start: '', finish: '' };
  var namedAt = { start: '', finish: '' };   // the point each name was given for: typed over, the name is no longer its
  var COORD = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;
  function parseCoord(s) {
    var m = COORD.exec(String(s || ''));
    if (!m) return null;
    var lat = +m[1], lon = +m[2];
    return Math.abs(lat) <= 85 && Math.abs(lon) <= 180 ? [lat, lon] : null;
  }
  function coordText(lat, lon) { return lat.toFixed(5) + ', ' + lon.toFixed(5); }
  function setEnd(which, lat, lon, name, quiet) {
    lat = +lat.toFixed(5); lon = +lon.toFixed(5);   // as the field shows them and a run reads them
    ends[which] = { lat: lat, lon: lon, name: name || '' };
    if (name && name !== labels[which]) namedAt[which] = coordText(lat, lon);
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
  function readEnd(which) {
    var c = parseCoord($(which).value);
    if (c) {
      var keep = ends[which] && Math.abs(ends[which].lat - c[0]) < 1e-6 && Math.abs(ends[which].lon - c[1]) < 1e-6;
      ends[which] = { lat: c[0], lon: c[1], name: keep ? ends[which].name : labels[which] || '' };
    } else ends[which] = null;
  }
  // The field reads something other than the end it was last taken as (still being typed, or a place not found yet).
  function endMoved(which) {
    var c = parseCoord($(which).value), e = ends[which];
    return !c || !e || Math.abs(e.lat - c[0]) > 1e-6 || Math.abs(e.lon - c[1]) > 1e-6;
  }

  var PHOTON = 'https://photon.komoot.io/api/';
  var KIND_W = { country: 6, state: 5.2, city: 5, county: 4, town: 4.2, district: 3.4, village: 3.2, suburb: 3, locality: 2.6, hamlet: 2.4, island: 3.2, substation: 3.8, plant: 3.2, airport: 3.4, aerodrome: 3.4 };
  function kindOf(pr) {
    if (pr.osm_key === 'power') return pr.osm_value === 'substation' ? 'substation' : pr.osm_value === 'plant' ? 'plant' : 'power';
    if (pr.osm_key === 'aeroway') return pr.osm_value;
    if (pr.osm_key === 'place') return pr.osm_value;
    return pr.type || pr.osm_value || '';
  }
  function biasFor(which) {
    var other = ends[which === 'start' ? 'finish' : 'start'];
    if (other) return { lat: other.lat, lon: other.lon, w: 1 };
    if (ends[which]) return { lat: ends[which].lat, lon: ends[which].lon, w: 0.8 };
    if (map) { var c = map.getCenter(); return { lat: c.lat, lon: c.lng, w: 0.5, zoom: map.getZoom() }; }
    return null;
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
      var small = kind !== 'country' && kind !== 'state' && kind !== 'city' && kind !== 'county';
      var where = [small ? pr.district || pr.locality : '', pr.city || pr.county, pr.state, pr.country].filter(function (x, j, all) { return x && x !== pr.name && all.indexOf(x) === j; });
      var key = (pr.name + '|' + where.join('|')).toLowerCase();
      if (seen[key] && DLR.distanceKm(seen[key], { lat: lat, lon: lon }) < 15) return;
      seen[key] = { lat: lat, lon: lon };
      var nl = pr.name.toLowerCase();
      var score = (KIND_W[kind] || 1.5) - 0.25 * i + (nl === ql ? 2 : nl.indexOf(ql) === 0 ? 1.5 : nl.indexOf(ql) >= 0 ? 0.5 : 0);
      if (bias) score -= 1.5 * bias.w * Math.log10(1 + DLR.distanceKm(bias, { lat: lat, lon: lon }) / 50);
      var kindLabel = kind === 'substation' ? 'Substation' : kind === 'plant' ? 'Power station' : '';
      out.push({ lat: lat, lon: lon, main: pr.name, sub: (kindLabel ? kindLabel + ' · ' : '') + where.join(', '), name: [pr.name].concat(where).join(', '), score: score });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, 6);
  }
  var geoBusy = {};
  function geocode(q) {
    var url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=' + encodeURIComponent(q);
    return fetch(url, { headers: { 'Accept-Language': 'en' } }).then(function (r) {
      if (!r.ok) throw new Error('Place search answered ' + r.status);
      return r.json();
    }).then(function (list) {
      return (list || []).map(function (x) { var n = String(x.display_name || '').split(',').slice(0, 3).join(',').trim(); return { lat: +x.lat, lon: +x.lon, name: n, main: n.split(',')[0], sub: n.split(',').slice(1).join(',').trim() }; });
    });
  }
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
    if (shown && shown.list.length && !$(which + 'List').hidden) { pickEnd(which, shown.list[Math.max(0, shown.at)]); return Promise.resolve(true); }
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
  function pickEnd(which, x) { setEnd(which, x.lat, x.lon, x.name); closeLists(); fitEnds(); }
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
      o.addEventListener('mousedown', function (e) { e.preventDefault(); pickEnd(which, list[+o.getAttribute('data-i')]); });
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
  document.querySelectorAll('.ctrl-tab').forEach(function (b) { b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); }); });

  /* ── The map: the two ends, the line between them and the point its weather is read at ── */
  var map = null, markers = {}, layers = {}, picking = null;
  function initMap() {
    if (!window.L) return;
    map = L.map('map', { zoomControl: true, attributionControl: true, worldCopyJump: true }).setView([-33.25, 115.73], 10);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
    }).addTo(map);
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    map.on('click', function (e) {
      if (!picking) return;
      var which = picking;
      setPicking(null);
      setEnd(which, e.latlng.lat, e.latlng.lng, '');
    });
  }
  function markerIcon(which) {
    return L.divIcon({ className: '', html: '<div class="dlr-marker' + (which === 'finish' ? ' b' : '') + '">' + (which === 'finish' ? 'B' : 'A') + '</div>', iconSize: [26, 26], iconAnchor: [13, 13] });
  }
  function placeMarker(which) {
    if (!map) { drawLine(); return; }
    var e = ends[which];
    if (!e) { if (markers[which]) { map.removeLayer(markers[which]); markers[which] = null; } drawLine(); return; }
    if (!markers[which]) {
      markers[which] = L.marker([e.lat, e.lon], { icon: markerIcon(which), draggable: true, keyboard: true, title: which === 'start' ? 'Start' : 'Finish', zIndexOffset: 1000 }).addTo(map);
      markers[which].on('dragend', function () { var ll = markers[which].getLatLng(); setEnd(which, ll.lat, ll.lng, ''); });
    } else markers[which].setLatLng([e.lat, e.lon]);
    drawLine();
  }
  function drawLine() {
    lineSub();
    if (!map) return;
    ['line', 'halo', 'mid'].forEach(function (k) { if (layers[k]) { map.removeLayer(layers[k]); layers[k] = null; } });
    if (!ends.start || !ends.finish) return;
    var a = [ends.start.lat, ends.start.lon], b = [ends.finish.lat, ends.finish.lon];
    layers.halo = L.polyline([a, b], { color: cssVar('--dlr-line-halo'), weight: 7, opacity: 0.85, interactive: false }).addTo(map);
    layers.line = L.polyline([a, b], { color: cssVar('--dlr-line'), weight: 3.5, opacity: 1, interactive: false }).addTo(map);
    var m = DLR.midpoint(ends.start, ends.finish);
    layers.mid = L.marker([m.lat, m.lon], { icon: L.divIcon({ className: '', html: '<div class="dlr-mid"></div>', iconSize: [12, 12], iconAnchor: [6, 6] }), interactive: true, keyboard: false, title: 'Weather point' }).addTo(map);
  }
  function lineSub() {
    var el = $('lineSub');
    if (!ends.start || !ends.finish) { el.textContent = ''; return; }
    var b = DLR.bearing(ends.start, ends.finish), km = DLR.distanceKm(ends.start, ends.finish), m = DLR.midpoint(ends.start, ends.finish);
    el.textContent = km.toFixed(1) + ' km on a bearing of ' + Math.round(b) + '°; weather read at ' + m.lat.toFixed(3) + ', ' + m.lon.toFixed(3) + '.';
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
    if (ends.start && ends.finish) map.fitBounds(L.latLngBounds([[ends.start.lat, ends.start.lon], [ends.finish.lat, ends.finish.lon]]), { padding: [40, 40], maxZoom: 14 });
    else if (ends.start) map.setView([ends.start.lat, ends.start.lon], 12);
    else if (ends.finish) map.setView([ends.finish.lat, ends.finish.lon], 12);
  }
  new MutationObserver(function () { drawLine(); if (result) drawCharts(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  /* ── A CSV file of weather ──
     Columns are found by their names, in any order: a time (or NASA POWER's YEAR, MO, DY,
     HR), air temperature, wind speed, and optionally wind direction, solar irradiance and the
     line current. A comma, semicolon or tab separates them; with semicolons a decimal comma
     is read too. A time without its own offset is on the Time zone's clock. */
  var csv = null;   // { name, rows: [{t, Ta, V, dir, S, I}], has: {dir, S, I}, utc }
  var COLS = [
    ['t', /^(date[ _-]?time|timestamp|time|date|datetime|utc|local[ _]time|period|hour[ _]?ending)/i],
    ['dir', /(dir|^wd\d*m?$|wdir|bearing)/i],
    ['V', /(wind.?speed|^ws\d*m?$|^wspd|^speed|^wind$|wind[ _(]*m\/?s)/i],
    ['S', /(solar|irrad|ghi|radiation|allsky|sw_?dwn|insolation)/i],
    ['I', /(current|^load|amps|^i$|^i[ _(]|line[ _]?amp)/i],
    ['Ta', /(temp|t2m|ambient|^air|^ta$|^t$|^tamb)/i]
  ];
  // A conductor, dew point or wet bulb temperature is never the air's.
  var TA_NOT = /(cond|dew|wet|core)/i, TA_AIR = /(air.?temp|temp.*air|ambient|t2m|^ta$|^tamb)/i;
  // A time as UTC ms when it carries its offset (wall: false), else as its wall time read as
  // UTC (wall: true), put on the line's clock at the run.
  function parseTime(s) {
    s = String(s || '').trim().replace(/^"|"$/g, '');
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i.exec(s), tzMin = null, y, mo, d, h = 0, mi = 0, se = 0;
    if (m) {
      y = +m[1]; mo = +m[2]; d = +m[3]; h = +(m[4] || 0); mi = +(m[5] || 0); se = +(m[6] || 0);
      if (m[7]) tzMin = m[7].toUpperCase() === 'Z' ? 0 : (m[7][0] === '-' ? -1 : 1) * (+m[7].slice(1, 3) * 60 + +m[7].slice(-2));
    } else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s))) {
      d = +m[1]; mo = +m[2]; y = +m[3]; h = +(m[4] || 0); mi = +(m[5] || 0); se = +(m[6] || 0);
    } else if ((m = /^(\d{4})(\d{2})(\d{2})(\d{2})$/.exec(s))) {
      y = +m[1]; mo = +m[2]; d = +m[3]; h = +m[4];
    } else return NaN;
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 24 || mi > 59) return NaN;
    var t = Date.UTC(y, mo - 1, d, h, mi, se);
    if (new Date(Date.UTC(y, mo - 1, d)).getUTCDate() !== d) return NaN;   // 31 February is no day
    return tzMin != null ? { t: t - tzMin * 60000, wall: false } : { t: t, wall: true };
  }
  // Each row's w says how its time is kept: 0 in UTC, 1 on the line's clock, 2 in NASA
  // POWER's local solar time (the longitude's hour).
  function parseCsv(text, name) {
    text = String(text || '').replace(/^﻿/, '');
    var utc = false, head = '';
    var endHead = text.indexOf('-END HEADER-');
    if (endHead >= 0) { head = text.slice(0, endHead); text = text.slice(text.indexOf('\n', endHead) + 1); utc = /\bUTC\b/.test(head) && !/\bLST\b/.test(head); }
    var lines = text.split(/\r?\n/).filter(function (l) { return l.trim() && !/^\s*#/.test(l); });
    if (lines.length < 2) return { error: 'The file has no rows under its header.' };
    var first = lines[0], delim = [';', '\t', ','].sort(function (a, b) { return first.split(b).length - first.split(a).length; })[0];
    var split = function (l) { return l.split(delim).map(function (c) { return c.trim().replace(/^"|"$/g, ''); }); };
    var headers = split(first), idx = {}, parts = {};
    headers.forEach(function (h, i) {
      var k = h.trim(), ku = k.toUpperCase();
      if (ku === 'YEAR' || ku === 'MO' || ku === 'DY' || ku === 'HR') { parts[ku] = i; return; }
      for (var j = 0; j < COLS.length; j++) {
        if (COLS[j][0] === 'Ta' && TA_NOT.test(k)) continue;
        if (!(COLS[j][0] in idx) && COLS[j][1].test(k)) { idx[COLS[j][0]] = i; return; }
      }
    });
    // A column named for the air beats one that only says temp, wherever it stands.
    if ('Ta' in idx && !TA_AIR.test(headers[idx.Ta])) headers.forEach(function (h, i) {
      if (!TA_AIR.test(h) || TA_NOT.test(h) || TA_AIR.test(headers[idx.Ta])) return;
      for (var k in idx) if (idx[k] === i) return;
      idx.Ta = i;
    });
    var nasaTime = 'YEAR' in parts && 'MO' in parts && 'DY' in parts && 'HR' in parts;
    if (!('t' in idx) && !nasaTime) return { error: 'No time column. Name one time, date or timestamp, or use NASA POWER\'s YEAR, MO, DY and HR.' };
    if (!('Ta' in idx)) return { error: 'No air temperature column. Name it air_temp_c (or anything with temp in it).' };
    if (!('V' in idx)) return { error: 'No wind speed column. Name it wind_speed_ms (or anything with wind speed in it).' };
    var num = function (c) {
      if (c == null) return null;
      var s = String(c).trim();
      if (!s) return null;
      if (delim !== ',' && /^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
      var v = parseFloat(s);
      return isFinite(v) && v > -998 ? v : null;
    };
    var rows = [], bad = 0, seen = {};
    for (var r = 1; r < lines.length && rows.length < MAX_ROWS; r++) {
      var c = split(lines[r]), t, w;
      if (nasaTime) { t = Date.UTC(+c[parts.YEAR], +c[parts.MO] - 1, +c[parts.DY], +c[parts.HR]); w = utc ? 0 : 2; }
      else { var pt = parseTime(c[idx.t]); t = pt ? pt.t : NaN; w = pt && pt.wall ? 1 : 0; }
      var Ta = num(c[idx.Ta]), V = num(c[idx.V]);
      if (!isFinite(t) || Ta == null || V == null || seen[w + ':' + t]) { bad++; continue; }
      seen[w + ':' + t] = 1;
      rows.push({ t: t, w: w, Ta: Ta, V: Math.max(0, V), dir: 'dir' in idx ? num(c[idx.dir]) : null, S: 'S' in idx ? num(c[idx.S]) : null, I: 'I' in idx ? num(c[idx.I]) : null });
    }
    if (!rows.length) return { error: 'No row could be read: check the times and the numbers.' };
    rows.sort(function (a, b) { return a.t - b.t; });
    return { name: String(name || 'weather.csv').slice(0, 120), rows: rows, bad: bad, cut: lines.length - 1 > MAX_ROWS,
             has: { dir: 'dir' in idx, S: 'S' in idx, I: 'I' in idx } };
  }
  // What a file holds, as one number: another file under the same name is another run.
  function csvSum(c) {
    if (c.sum != null) return c.sum;
    var s = JSON.stringify([c.name, c.has, c.rows]), h = 5381;
    for (var i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) | 0;
    return c.sum = h;
  }
  // The file's rows in UTC on this clock, in time order, a repeated hour kept once.
  function csvHours(c, clk, lon) {
    var lst = Math.round(lon / 15) * 3600000, seen = {}, out = [];
    c.rows.forEach(function (r) {
      var t = r.w === 1 ? clk.toUtc(r.t) : r.w === 2 ? r.t - lst : r.t;
      if (seen[t]) return;
      seen[t] = 1;
      out.push({ t: t, Ta: r.Ta, V: r.V, dir: r.dir, S: r.S, I: r.I });
    });
    return out.sort(function (a, b) { return a.t - b.t; });
  }
  // The file as the save keeps it: columns of numbers, times in minutes.
  function packCsv(c) {
    if (!c) return null;
    var col = function (k, f) { return c.rows.map(function (r) { return r[k] == null ? null : f(r[k]); }); };
    var r1 = function (v) { return Math.round(v * 10) / 10; }, r2 = function (v) { return Math.round(v * 100) / 100; };
    var out = { name: c.name, has: c.has, tm: col('t', function (v) { return Math.round(v / 60000); }), Ta: col('Ta', r2), V: col('V', r2),
             dir: c.has.dir ? col('dir', r1) : null, S: c.has.S ? col('S', r1) : null, I: c.has.I ? col('I', r1) : null };
    // Wall-clock rows are kept as written, so a change of zone moves them; a save from before
    // this had no w and held every time in UTC.
    if (c.rows.some(function (r) { return r.w; })) out.w = c.rows.map(function (r) { return r.w || 0; });
    return out;
  }
  function unpackCsv(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.tm) || !Array.isArray(d.Ta) || !Array.isArray(d.V)) return null;
    var has = { dir: Array.isArray(d.dir), S: Array.isArray(d.S), I: Array.isArray(d.I) }, rows = [], ws = Array.isArray(d.w) ? d.w : null;
    var n = Math.min(d.tm.length, d.Ta.length, d.V.length, MAX_ROWS);
    var fin = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; };
    for (var i = 0; i < n; i++) {
      var t = fin(d.tm[i]), Ta = fin(d.Ta[i]), V = fin(d.V[i]);
      if (t == null || Ta == null || V == null) continue;
      rows.push({ t: t * 60000, w: ws && (ws[i] === 1 || ws[i] === 2) ? ws[i] : 0, Ta: Ta, V: Math.max(0, V), dir: has.dir ? fin(d.dir[i]) : null, S: has.S ? fin(d.S[i]) : null, I: has.I ? fin(d.I[i]) : null });
    }
    if (!rows.length) return null;
    rows.sort(function (a, b) { return a.t - b.t; });
    return { name: typeof d.name === 'string' ? d.name.slice(0, 120) : 'weather.csv', rows: rows, has: has };
  }
  function csvStatus() {
    var el = $('csvSub');
    el.classList.remove('neg');
    if (!csv) { el.textContent = 'No file yet. A row an hour (or every 10 or 15 minutes) of time, air temperature and wind speed; direction, irradiance and current if you have them.'; return; }
    var r = csv.rows, clk = clockNow(), extra = [];
    var at = function (x) { return whenText(x.t, x.w ? UTC0 : clk); };
    if (csv.has.dir) extra.push('direction'); if (csv.has.S) extra.push('irradiance'); if (csv.has.I) extra.push('current');
    el.textContent = csv.name + ': ' + grp(r.length) + ' rows, ' + at(r[0]) + ' to ' + at(r[r.length - 1]) +
      (extra.length ? '; with ' + extra.join(', ') : '; temperature and wind speed only') + '.';
  }
  function takeCsv(text, name) {
    var c = parseCsv(text, name);
    if (c.error) { $('csvSub').textContent = name + ': ' + c.error; $('csvSub').classList.add('neg'); return; }
    csv = c;
    csvStatus();
    if (c.bad || c.cut) $('csvSub').textContent += (c.bad ? ' ' + grp(c.bad) + ' rows left out (no time, temperature or wind speed, or a repeated time).' : '') + (c.cut ? ' Only the first ' + grp(MAX_ROWS) + ' rows are read.' : '');
    if (c.has.I && $('loadMode').value === 'none') $('loadMode').value = 'file';
    changed();
  }
  function openCsvFile(f) {
    if (!f) return;
    if (f.size > 8e6) { $('csvSub').textContent = 'The file is over 8 MB: send a year of hourly rows at most.'; $('csvSub').classList.add('neg'); return; }
    var rd = new FileReader();
    rd.onload = function () { takeCsv(rd.result, f.name); };
    rd.readAsText(f);
  }
  var TEMPLATE = 'time,air_temp_c,wind_speed_ms,wind_dir_deg,solar_wm2,current_a\n' +
    '2025-01-15 00:00,21.4,4.2,225,0,612\n2025-01-15 01:00,20.9,3.8,230,0,575\n2025-01-15 02:00,20.5,3.1,240,0,548\n' +
    '2025-01-15 06:00,19.8,1.2,95,85,560\n2025-01-15 09:00,25.6,2.4,110,610,690\n2025-01-15 12:00,31.2,1.6,140,1010,820\n' +
    '2025-01-15 15:00,33.0,5.9,235,720,905\n2025-01-15 18:00,27.4,6.8,240,180,880\n2025-01-15 21:00,23.7,5.1,230,0,700\n';

  /* ── NASA POWER ──
     Hourly T2M (air at 2 m), WS10M and WD10M (wind at 10 m) and ALLSKY_SFC_SW_DWN (sunlight
     on the ground, all sky) at the midpoint, in UTC; the ground's height comes with them.
     -999 is NASA's mark for no value: irradiance runs some months behind the rest. */
  var POWER = 'https://power.larc.nasa.gov/api/temporal/hourly/point';
  var wxCache = {};
  function ymd(ms) { var d = new Date(ms); return d.getUTCFullYear() + two(d.getUTCMonth() + 1) + two(d.getUTCDate()); }
  function unpackNasa(j) {
    var p = j && j.properties && j.properties.parameter;
    if (!p || !p.T2M) throw new Error('NASA POWER sent no hourly data for this place.');
    var keys = Object.keys(p.T2M).sort(), out = [];
    var v = function (name, k) { var x = p[name] && p[name][k]; return typeof x === 'number' && x > -998 ? x : null; };
    keys.forEach(function (k) {
      var t = Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8), +k.slice(8, 10));
      out.push({ t: t, Ta: v('T2M', k), V: v('WS10M', k), dir: v('WD10M', k), S: v('ALLSKY_SFC_SW_DWN', k) });
    });
    var g = j.geometry && j.geometry.coordinates;
    return { hours: out, elev: g && isFinite(g[2]) ? +g[2] : null };
  }
  function unpackBaked(d) {
    var out = [];
    for (var i = 0; i < d.Ta.length; i++) out.push({ t: d.t0 + i * d.step, Ta: d.Ta[i], V: d.V[i], dir: d.dir[i], S: d.S[i] });
    return { hours: out, elev: d.elev };
  }
  // Which Quick Start's baked weather covers these ends and dates, if any.
  function bakedFor(p) {
    if (p.source !== 'nasa' || !p.mid) return null;
    for (var k in QUICK) {
      var q = QUICK[k];
      if (Math.abs(q.mid[0] - +p.mid.lat.toFixed(4)) < 1e-9 && Math.abs(q.mid[1] - +p.mid.lon.toFixed(4)) < 1e-9 && p.t0 >= QS_FROM && p.t1 <= QS_TO + 3600000) return k;
    }
    return null;
  }
  // The days asked of NASA POWER: a day either side of the dates in UTC, so any clock's days are in it.
  function nasaSpan(p) { return [dayMs(p.dateFrom) - 86400000, dayMs(p.dateTo) + 86400000]; }
  function nasaKey(p) { var d = nasaSpan(p); return p.mid.lat.toFixed(4) + ',' + p.mid.lon.toFixed(4) + ',' + ymd(d[0]) + '-' + ymd(d[1]); }
  function loadKept(key) {
    try { var k = JSON.parse(localStorage.getItem('abt:dlr:wx') || 'null'); if (k && k.key === key && k.wx) return k.wx; } catch (e) {}
    return null;
  }
  function keep(key, wx) { try { localStorage.setItem('abt:dlr:wx', JSON.stringify({ key: key, wx: wx })); } catch (e) {} }
  function getWeather(p) {
    var qk = bakedFor(p);
    if (qk) {
      if (wxCache['qs:' + qk]) return Promise.resolve(wxCache['qs:' + qk]);
      return fetch('qs/' + qk + '.json').then(function (r) { if (!r.ok) throw new Error('The Quick Start\'s weather did not load (' + r.status + ').'); return r.json(); })
        .then(function (d) { var wx = unpackBaked(d); wx.src = 'baked'; wxCache['qs:' + qk] = wx; return wx; });
    }
    var key = nasaKey(p);
    if (wxCache[key]) return Promise.resolve(wxCache[key]);
    var kept = loadKept(key);
    if (kept) { wxCache[key] = kept; return Promise.resolve(kept); }
    var url = POWER + '?parameters=T2M,WS10M,WD10M,ALLSKY_SFC_SW_DWN&community=RE&longitude=' + p.mid.lon.toFixed(4) + '&latitude=' + p.mid.lat.toFixed(4) +
      '&start=' + ymd(nasaSpan(p)[0]) + '&end=' + ymd(Math.min(nasaSpan(p)[1], Date.now())) + '&format=JSON&time-standard=UTC';
    return fetch(url).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) {
        if (!r.ok) {
          var why = j && (j.messages || j.message || j.detail || j.errors);
          throw new Error('NASA POWER answered ' + r.status + (why ? ': ' + String(Array.isArray(why) ? why.join(' ') : typeof why === 'object' ? JSON.stringify(why) : why).slice(0, 220) : '.'));
        }
        var wx = unpackNasa(j); wx.src = 'nasa';
        wxCache[key] = wx; keep(key, wx);
        return wx;
      });
    }, function () { throw new Error('NASA POWER did not answer. Check the connection, or try again in a minute.'); });
  }

  /* ── The form, read ── */
  /* ── The time zone at the line ──
     Auto reads the zone at the midpoint from the World Clock's map of time zones (the
     timezone-boundary-builder borders), fetched the first time a line needs it; a Quick Start
     knows its own. Out at sea, or before the map has come, the clock is the longitude's hour. */
  var zoneAt = {}, zoneMap = null;
  function midKey(m) { return m.lat.toFixed(4) + ',' + m.lon.toFixed(4); }
  Object.keys(QUICK).forEach(function (k) { zoneAt[QUICK[k].mid[0].toFixed(4) + ',' + QUICK[k].mid[1].toFixed(4)] = QUICK[k].zone; });
  function buildZones(topo) {
    var sx = topo.transform.scale[0], sy = topo.transform.scale[1], tx = topo.transform.translate[0], ty = topo.transform.translate[1];
    var arcs = topo.arcs.map(function (arc) {
      var out = new Float64Array(arc.length * 2), x = 0, y = 0;
      for (var i = 0; i < arc.length; i++) { x += arc[i][0]; y += arc[i][1]; out[2 * i] = x * sx + tx; out[2 * i + 1] = y * sy + ty; }
      return out;
    });
    var ring = function (r) {
      var pts = [];
      r.forEach(function (i, j) {
        var a = arcs[i < 0 ? ~i : i], n = a.length / 2, q;
        if (i >= 0) for (q = j ? 1 : 0; q < n; q++) pts.push(a[2 * q], a[2 * q + 1]);
        else for (q = n - (j ? 2 : 1); q >= 0; q--) pts.push(a[2 * q], a[2 * q + 1]);
      });
      return pts;
    };
    var aliases = (topo.meta && topo.meta.aliases) || {};
    return topo.objects.zones.geometries.map(function (g) {
      var polys = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [], rings = [], box = [Infinity, Infinity, -Infinity, -Infinity];
      polys.forEach(function (poly) { poly.forEach(function (r) {
        var pts = ring(r);
        for (var i = 0; i < pts.length; i += 2) { box[0] = Math.min(box[0], pts[i]); box[1] = Math.min(box[1], pts[i + 1]); box[2] = Math.max(box[2], pts[i]); box[3] = Math.max(box[3], pts[i + 1]); }
        rings.push(pts);
      }); });
      // A browser too old for a renamed zone (Europe/Kyiv) still knows it by its old name.
      var id = g.properties.id;
      if (!zoneWorks(id)) id = Object.keys(aliases).filter(function (old) { return aliases[old] === id && zoneWorks(old); })[0] || '';
      return { id: id, rings: rings, box: box, area: (box[2] - box[0]) * (box[3] - box[1]) };
    }).filter(function (z) { return z.id && z.rings.length; });
  }
  function inRing(pts, x, y) {
    var c = false;
    for (var i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
      var xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  // The smallest zone the point is in: a few zones are laid over a larger one (Urumqi on Shanghai).
  function zoneIn(list, lat, lon) {
    var best = null;
    list.forEach(function (z) {
      if (lon < z.box[0] || lon > z.box[2] || lat < z.box[1] || lat > z.box[3]) return;
      var inside = false;
      z.rings.forEach(function (r) { if (inRing(r, lon, lat)) inside = !inside; });
      if (inside && (!best || z.area < best.area)) best = z;
    });
    return best ? best.id : '';
  }
  function loadZoneMap() {
    if (!zoneMap) zoneMap = fetch('../worldclock/zones.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(buildZones, function () { zoneMap = null; return null; });
    return zoneMap;
  }
  // The zone at this midpoint, found once; resolves to '' at sea or when the map will not load.
  function findZone(mid) {
    var k = midKey(mid);
    if (k in zoneAt) return Promise.resolve(zoneAt[k]);
    return loadZoneMap().then(function (list) {
      zoneAt[k] = list ? zoneIn(list, mid.lat, mid.lon) : '';
      return zoneAt[k];
    });
  }
  function midNow() { return ends.start && ends.finish ? DLR.midpoint(ends.start, ends.finish) : ends.start || null; }
  // The clock the form names now: a fixed offset, or Auto's zone at this midpoint.
  function clockNow(mid) {
    var v = $('tz').value;
    return v !== 'auto' && isFinite(+v) ? makeClock(null, +v) : autoClock(mid);
  }
  function autoClock(mid) {
    mid = mid || midNow();
    var z = mid && zoneAt[midKey(mid)];
    if (z && zoneWorks(z)) return makeClock(z);
    return makeClock(null, clamp(Math.round((mid ? mid.lon : 0) / 15), -12, 14));
  }
  // Auto with a midpoint whose zone is not known yet looks it up, then shows it.
  function needZone() {
    var mid = midNow();
    if ($('tz').value !== 'auto' || !mid || midKey(mid) in zoneAt) return Promise.resolve();
    return findZone(mid).then(function () { syncForm(); updateStale(); });
  }
  function condOf() {
    var id = $('conductor').value;
    if (id !== 'custom') return DLR.conductor(id) || DLR.conductor('DRAKE');
    var D = clamp(numVal('cDiam', DEF.cDiam), 3, 80);
    return { id: 'custom', name: 'Custom conductor', D: D, D1: D / 3, d: clamp(numVal('cWire', DEF.cWire), 0.5, D / 2.2), TLO: 25, THI: 75,
             RLO: Math.max(1e-4, numVal('cR25', DEF.cR25)), RHI: Math.max(1e-4, numVal('cR75', DEF.cR75)), HNH: 2,
             HEATOUT: Math.max(0, numVal('cHeatAl', DEF.cHeatAl)), HEATCORE: Math.max(0, numVal('cHeatSt', DEF.cHeatSt)) };
  }
  function params() {
    ['start', 'finish'].forEach(function (w) { if (!ends[w]) readEnd(w); });
    var p = {
      start: ends.start, finish: ends.finish, source: $('source').value, dateFrom: $('dateFrom').value, dateTo: $('dateTo').value,
      cond: condOf(), bundle: clamp(parseInt($('bundle').value, 10) || 1, 1, 4), Tmax: clamp(numVal('tmax', DEF.tmax), 30, 250),
      alpha: clamp(numVal('absorp', DEF.absorp), 0.2, 1), eps: clamp(numVal('emiss', DEF.emiss), 0.2, 1),
      loadMode: $('loadMode').value, load: Math.max(0, numVal('load', 0)), thermal: $('thermal').value,
      method: $('method').value, solar: $('solar').value, atmosphere: $('atmosphere').value,
      Ns: clamp(numVal('ns', DEF.ns), 0, 1.5), albedo: clamp(numVal('albedo', DEF.albedo), 0, 1), windFactor: clamp(numVal('windFactor', 1), 0.2, 1.5),
      elev: $('elev').value.trim() === '' ? null : clamp(numVal('elev', 0), -400, 6000),
      stat: { Ta: clamp(numVal('sTa', DEF.sTa), -40, 60), V: clamp(numVal('sV', DEF.sV), 0, 30), angle: clamp(numVal('sAngle', DEF.sAngle), 0, 90), S: clamp(numVal('sS', DEF.sS), 0, 1400) }
    };
    if (p.loadMode === 'file' && !(p.source === 'csv' && csv && csv.has.I)) p.loadMode = 'none';
    p.mid = p.start && p.finish ? DLR.midpoint(p.start, p.finish) : null;
    p.lineDeg = p.mid ? DLR.bearing(p.start, p.finish) : 0;
    p.clock = clockNow(p.mid);
    p.t0 = p.clock.toUtc(dayMs(p.dateFrom));
    p.t1 = p.clock.toUtc(dayMs(p.dateTo) + 86400000) - 3600000;
    p.methods = p.method === 'both' ? ['ieee', 'cigre'] : [p.method === 'cigre' ? 'cigre' : 'ieee'];
    return p;
  }
  function keyOf(p) {
    var c = p.cond;
    return JSON.stringify([p.start && [p.start.lat, p.start.lon], p.finish && [p.finish.lat, p.finish.lon], p.source,
      p.source === 'nasa' ? [p.dateFrom, p.dateTo] : csv ? csvSum(csv) : null, p.clock.label,
      [c.id, c.D, c.d, c.RLO, c.RHI, c.HEATOUT, c.HEATCORE], p.bundle, p.Tmax, p.alpha, p.eps, p.loadMode, p.loadMode === 'constant' ? p.load : 0,
      p.thermal, p.method, p.solar, p.atmosphere, p.Ns, p.albedo, p.windFactor, p.elev, p.stat]);
  }
  // What stops a run, in words; null when it can go.
  function blocker(p) {
    if (!p.start || !p.finish) return 'Set both ends of the line: a place, a latitude and longitude, or a click on the map.';
    if (DLR.distanceKm(p.start, p.finish) < 0.01) return 'The two ends are in the same place: move one so the line has a bearing.';
    if (p.source === 'nasa') {
      if (!isFinite(p.t0) || !isFinite(p.t1)) return 'Set the first and last day of the weather.';
      if (p.t1 < p.t0) return 'The last day comes before the first.';
      var days = Math.round((dayMs(p.dateTo) - dayMs(p.dateFrom)) / 86400000) + 1;   // as the date line counts them
      if (days > MAX_DAYS) return 'Ask for a year at most: ' + days + ' days is over ' + MAX_DAYS + '.';
      if (p.t0 < Date.UTC(2001, 0, 1)) return 'NASA POWER\'s hourly data starts on 1 January 2001.';
      if (p.t0 > Date.now() - 2 * 86400000) return 'NASA POWER has no weather yet for days that recent.';
    } else if (!csv) return 'Open a CSV file of weather first.';
    return null;
  }

  /* ── Stale and fresh ── */
  var result = null, solvedKey = null, refusedKey = null, running = false, persist = null;
  function isStale() { return !result || endMoved('start') || endMoved('finish') || keyOf(params()) !== solvedKey; }
  // These very inputs were tried and cannot be rated: the message says why, and trying again would say it again.
  function isRefused() { return refusedKey !== null && !endMoved('start') && !endMoved('finish') && keyOf(params()) === refusedKey; }
  /* Rate the line is on while there is something to rate: an input moved, nothing is rated
     yet, or the weather did not load. It says aria-busy while it works, which is not the
     same as being off. Download Report is on when the button is off for a good result. */
  function syncBtns() {
    $('runBtn').setAttribute('aria-busy', String(running));
    $('runBtn').disabled = running || !isStale() || isRefused();
    if (report) report.sync();
  }
  var report = window.ToolReport && !(window.SharedShare && SharedShare.embedded) ? ToolReport.attach({
    tool: TOOL, button: $('reportBtn'), files: ['report-eq.js', 'report.js'],
    staleTitle: 'The inputs changed. Rate the line again to report on it.',
    state: function () { return !result ? 'none' : running ? 'busy' : isStale() ? 'stale' : 'ready'; },
    data: function () {
      return { r: result, rows: tableRows(result), names: { start: endName('start'), finish: endName('finish') }, csv: result.p.source === 'csv' ? { name: csv.name, has: csv.has } : null };
    }
  }) : null;
  function endName(w) { var e = ends[w]; return e && e.name && namedAt[w] === coordText(e.lat, e.lon) ? e.name.trim() : ''; }
  function updateStale() {
    var stale = !running && isStale() && !isRefused();
    syncBtns();
    document.body.classList.toggle('is-stale', !running && !!result && isStale());
    $('runBtn').classList.toggle('needs-run', stale);
    $('staleNote').textContent = result ? 'The inputs changed. Press Rate the line to work it out again.' : 'Press Rate the line to work it out.';
  }
  function changed() {
    syncForm();
    updateStale();
    if (persist) persist.schedule();
  }

  /* ── Live form: what shows, and the tips that follow the choices ── */
  var TIPS = {
    source: {
      nasa: '<strong>NASA POWER:</strong> hourly weather at the line\'s midpoint on a grid about 50 km across, from 2001. Sunlight runs some months behind the rest.',
      csv: '<strong>CSV file:</strong> your own weather, from a station on the line, SCADA or NASA POWER\'s download. Columns are found by name; the template shows them.'
    },
    method: {
      both: '<strong>Both:</strong> each hour rated by IEEE 738 and by CIGRE TB 601, drawn side by side. The figures in the cards are IEEE 738\'s, with CIGRE\'s under them.',
      ieee: '<strong>IEEE 738:</strong> IEEE\'s heat balance, convection from empirical fits to a stranded conductor in cross-wind, the larger of its low and high wind forms.',
      cigre: '<strong>CIGRE TB 601:</strong> CIGRE\'s 2014 heat balance, convection from the Nusselt number and the conductor\'s roughness, natural convection kept for still air.'
    },
    solar: {
      measured: '<strong>Measured:</strong> each hour\'s sunlight from NASA POWER or the file. An hour without a reading takes the clear-sky sun.',
      clear: '<strong>Clear sky:</strong> the sun on a cloudless day, from its height and bearing against the line each hour, so clouds never cool the conductor.',
      off: '<strong>None:</strong> no solar heating, as for a night rating.'
    },
    load: {
      none: '<strong>None:</strong> the rating alone, with no current to compare it to.',
      constant: '<strong>Constant:</strong> one current every hour, to see how often the weather would let the line carry it and how hot it runs.',
      file: '<strong>From the file:</strong> the CSV\'s current column, hour by hour, against the rating and as the conductor\'s temperature.'
    },
    thermal: {
      transient: '<strong>Transient:</strong> the conductor\'s heat capacity carries its temperature through time, so a short peak warms it less. Time constants run 5 to 20 minutes.',
      steady: '<strong>Steady state:</strong> each hour on its own, as if its current and weather had held long enough for the temperature to settle.'
    }
  };
  function syncForm() {
    var src = $('source').value;
    document.querySelector('.src-nasa').hidden = src !== 'nasa';
    document.querySelector('.src-csv').hidden = src !== 'csv';
    $('sourceTip').setAttribute('data-tip', TIPS.source[src] || '');
    $('methodTip').setAttribute('data-tip', TIPS.method[$('method').value] || '');
    $('solarTip').setAttribute('data-tip', TIPS.solar[$('solar').value] || '');
    // The file's current is always a choice; until a CSV with a current column is open, the run has no load and the line says why.
    var fileI = src === 'csv' && csv && csv.has.I;
    if (window.SharedSeg && $('loadMode')._segSync) $('loadMode')._segSync();
    var lm = $('loadMode').value, ls = $('loadSub');
    ls.textContent = lm !== 'file' || fileI ? '' : !csv || src !== 'csv'
      ? 'Open a CSV with a current column (current_a) under Weather, CSV file. Until then the line runs with no load.'
      : 'This file has no current column. Add one named current_a, in amps a phase; until then the line runs with no load.';
    ls.classList.toggle('neg', !!ls.textContent);
    $('loadTip').setAttribute('data-tip', TIPS.load[lm] || '');
    $('thermalTip').setAttribute('data-tip', TIPS.thermal[$('thermal').value] || '');
    document.querySelector('.load-const').hidden = lm !== 'constant';
    document.querySelector('.load-on').hidden = lm === 'none';
    document.querySelector('.cond-custom').hidden = $('conductor').value !== 'custom';
    var m = $('method').value, sol = $('solar').value, sunCalc = sol !== 'off';
    document.querySelector('.sun-ieee').hidden = !(sunCalc && m !== 'cigre');
    document.querySelector('.sun-cigre').hidden = !(sunCalc && m !== 'ieee');
    document.querySelector('.sun-cigre-all').hidden = !(sunCalc && m !== 'ieee');
    $('absorpValue').textContent = (+$('absorp').value).toFixed(2);
    $('emissValue').textContent = (+$('emiss').value).toFixed(2);
    $('windFactorValue').textContent = (+$('windFactor').value).toFixed(2) + '×';
    var c = condOf();
    $('condSub').textContent = c.id === 'custom' ? '' : c.D.toFixed(2) + ' mm across; ' + c.RLO.toFixed(4) + ' Ω/km at ' + c.TLO + ' °C, ' + c.RHI.toFixed(4) + ' Ω/km at ' + c.THI + ' °C.';
    var t0 = dayMs($('dateFrom').value), t1 = dayMs($('dateTo').value), ds = $('dateSub');
    ds.classList.remove('neg');
    if (isFinite(t0) && isFinite(t1)) {
      var days = Math.round((t1 - t0) / 86400000) + 1;
      ds.textContent = days < 1 ? 'The last day comes before the first.' : days > MAX_DAYS ? days + ' days: a year (366 days) at most.' : grp(days) + (days === 1 ? ' day, ' : ' days, ') + grp(days * 24) + ' hours.';
      ds.classList.toggle('neg', days < 1 || days > MAX_DAYS);
    } else ds.textContent = '';
    var auto = $('tz').value === 'auto', mid = midNow();
    $('tz').options[0].textContent = 'Auto (' + autoClock(mid).label + (auto && mid && !(midKey(mid) in zoneAt) ? ', finding the zone…' : '') + ')';
    if (auto) needZone();
    if (src === 'csv') csvStatus();
    var e = $('elevSub');
    e.textContent = $('elev').value.trim() === '' && lastWx && lastWx.elev != null && src === 'nasa' ? 'Auto: ' + grp(Math.round(lastWx.elev)) + ' m, NASA POWER\'s ground height.' : '';
    lineSub();
  }

  /* ── The run ── */
  var lastWx = null, pending = null;
  function message(text, bad) {
    var el = $('runMsg');
    el.hidden = !text;
    el.textContent = text || '';
    el.classList.toggle('neg', !!bad);
  }
  // An end typed as a place and never searched (or named in a link) is searched now.
  function resolveEnds() {
    var todo = ['start', 'finish'].filter(function (w) { readEnd(w); return !ends[w] && $(w).value.trim(); });
    if (!todo.length) return Promise.resolve();
    message('Searching OpenStreetMap for ' + todo.map(function (w) { return '“' + $(w).value.trim().slice(0, 60) + '”'; }).join(' and ') + '…');
    return todo.reduce(function (pr, w) { return pr.then(function () { return findEnd(w); }); }, Promise.resolve()).then(function () { fitEnds(); });
  }
  function run() {
    if (running) return pending;
    running = true;
    syncBtns();
    var go = function () { return needZone().then(function () { running = false; return runNow(); }); };
    pending = resolveEnds().then(go, go);
    return pending;
  }
  function runNow() {
    var p = params(), why = blocker(p);
    // A place that was not found may be found on another try; anything else that stops a run is in the inputs.
    if (why) { message(why, true); refusedKey = p.start && p.finish ? keyOf(p) : null; updateStale(); return Promise.resolve(false); }
    running = true;
    refusedKey = null;
    updateStale();
    var baked = bakedFor(p);
    message(p.source === 'nasa' && !baked && !wxCache[nasaKey(p)] && !loadKept(nasaKey(p)) ? 'Fetching ' + grp(Math.round((p.t1 - p.t0) / 3600000) + 1) + ' hours of weather from NASA POWER…' : '');
    var key = keyOf(p);
    var src = p.source === 'csv' ? Promise.resolve({ hours: csvHours(csv, p.clock, p.mid.lon), elev: null, src: 'csv' }) : getWeather(p);
    return src.then(function (wx) {
      lastWx = wx;
      var r = compute(p, wx);
      if (!r.n) refusedKey = key;
      if (!r.n) throw new Error(p.source === 'csv' ? 'The file has no hour that can be rated.' : 'NASA POWER has no weather for these days at this place.');
      result = r; solvedKey = key;
      message(r.note || '');
      showResults();
      return true;
    }).catch(function (e) {
      message(e && e.message ? e.message : 'The weather could not be read.', true);
      return false;
    }).then(function (ok) {
      running = false;
      syncForm();
      updateStale();
      return ok;
    });
  }

  function compute(p, wx) {
    var hours = wx.hours.filter(function (h) { return h.Ta != null && h.V != null && (p.source === 'csv' || (h.t >= p.t0 && h.t <= p.t1)); });
    var gaps = p.source === 'nasa' ? Math.max(0, Math.round((p.t1 - p.t0) / 3600000) + 1 - hours.length) : 0;
    var elev = p.elev != null ? p.elev : wx.elev != null && p.source === 'nasa' ? wx.elev : 0;
    var s = { cond: p.cond, Tmax: p.Tmax, alpha: p.alpha, eps: p.eps, lat: p.mid.lat, lon: p.mid.lon, lineDeg: p.lineDeg, elev: elev,
              windFactor: p.windFactor, solar: p.solar, atmosphere: p.atmosphere, Ns: p.Ns, albedo: p.albedo, methods: p.methods,
              load: p.loadMode === 'none' ? null : p.loadMode === 'file' ? 'file' : p.load / p.bundle, thermal: p.thermal, dt: 60, stat: p.stat };
    // The file's current is the phase's: each conductor of the bundle carries its share.
    var rows = hours;
    if (p.loadMode === 'file' && p.bundle > 1) rows = hours.map(function (h) { return { t: h.t, Ta: h.Ta, V: h.V, dir: h.dir, S: h.S, I: h.I == null ? null : h.I / p.bundle }; });
    var st = hours.length ? DLR.study(rows, s) : { methods: {}, fallback: 0 };
    var r = { p: p, wx: wx, hours: hours, n: hours.length, elev: elev, gaps: gaps, fallback: st.fallback, s: s, m: {} };
    var noI = 0;
    if (p.loadMode === 'file') hours.forEach(function (h) { if (h.I == null) noI++; });
    r.noI = noI;
    p.methods.forEach(function (m) {
      var x = st.methods[m], n = hours.length, dyn = new Float64Array(n);
      for (var i = 0; i < n; i++) dyn[i] = x.rating[i] * p.bundle;
      var stat = x.stat.I * p.bundle, below = 0, minI = Infinity, minAt = 0;
      for (i = 0; i < n; i++) { if (dyn[i] < stat) below++; if (dyn[i] < minI) { minI = dyn[i]; minAt = i; } }
      var o = { dyn: dyn, stat: stat, below: below, min: minI, minAt: minAt, p5: DLR.percentile(dyn, 5), p50: DLR.percentile(dyn, 50), raw: x };
      if (x.temp) {
        var hot = -Infinity, hotAt = 0, over = 0, head = Infinity, headAt = 0;
        for (i = 0; i < n; i++) {
          if (x.temp[i] > hot) { hot = x.temp[i]; hotAt = i; }
          if (x.temp[i] > p.Tmax + 0.05) over++;
          var L = loadOf(r, i), hd = dyn[i] - L;
          if (hd < head) { head = hd; headAt = i; }
        }
        o.temp = x.temp; o.hot = hot; o.hotAt = hotAt; o.over = over; o.head = head; o.headAt = headAt;
      }
      r.m[m] = o;
    });
    r.main = p.methods[0];
    var notes = [];
    if (gaps > 0) notes.push(grp(gaps) + (gaps === 1 ? ' hour has' : ' hours have') + ' no NASA POWER weather and ' + (gaps === 1 ? 'is' : 'are') + ' left out.');
    r.note = notes.join(' ');
    return r;
  }
  // The phase current in hour i (A), or 0 with no load.
  function loadOf(r, i) {
    var p = r.p;
    if (p.loadMode === 'constant') return p.load;
    if (p.loadMode === 'file') { var v = r.hours[i].I; return v == null ? 0 : v; }
    return 0;
  }

  /* ── Results ── */
  function showResults() {
    var r = result;
    if (!r) return;
    renderVerdict(r);
    renderKpis(r);
    fillViews(r);
    drawCharts();
    renderTable(r);
    renderAssumptions(r);
    ['ratingSvg', 'ratingPng', 'ratingCopy', 'hourCsv', 'durSvg', 'durPng', 'durCopy', 'tempSvg', 'tempPng', 'tempCopy', 'wxSvg', 'wxPng', 'wxCopy', 'tableCsv'].forEach(function (id) { $(id).disabled = false; });
  }
  function periodText(r) {
    var da = local(r.hours[0].t, r.p.clock), db = local(r.hours[r.n - 1].t, r.p.clock);
    return da.getUTCDate() + ' ' + MON[da.getUTCMonth()] + ' ' + da.getUTCFullYear() + ' to ' + db.getUTCDate() + ' ' + MON[db.getUTCMonth()] + ' ' + db.getUTCFullYear();
  }
  function renderVerdict(r) {
    var o = r.m[r.main], share = 1 - o.below / r.n, up = o.p50 / o.stat - 1;
    var title = 'The dynamic rating beats the <span class="v-num">' + esc(amps(o.stat)) + '</span> static rating in <span class="v-num">' + pct(share) + '</span> of hours, at a median of ' + esc(amps(o.p50)) + (o.stat > 0 ? ' (' + signed(up) + ')' : '') + '.';   // no share of 0 A
    var body = '', tone = '';
    if (o.temp) {
      var L = r.p.loadMode === 'constant' ? amps(r.p.load) : 'the file\'s current';
      if (o.over) { tone = 'warn'; body = 'At ' + L + ' the conductor runs past ' + r.p.Tmax + ' °C in ' + grp(o.over) + (o.over === 1 ? ' hour' : ' hours') + ', reaching ' + o.hot.toFixed(1) + ' °C.'; }
      else body = 'At ' + L + ' the conductor stays at or under ' + r.p.Tmax + ' °C every hour, ' + o.hot.toFixed(1) + ' °C at its hottest.';
    }
    if (r.p.methods.length > 1) {
      var c = r.m.cigre;
      body += (body ? ' ' : '') + 'By CIGRE TB 601: static ' + amps(c.stat) + ', ahead in ' + pct(1 - c.below / r.n) + ' of hours, median ' + amps(c.p50) + '.';
    }
    SharedVerdict.set('verdict', { tone: tone, title: title, body: body });
  }
  function renderKpis(r) {
    var o = r.m[r.main], two = r.p.methods.length > 1, c = two ? r.m.cigre : null, off = r.p.clock;
    $('mStatic').textContent = amps(o.stat);
    $('mStaticSub').textContent = r.p.stat.Ta + ' °C, ' + r.p.stat.V + ' m/s at ' + r.p.stat.angle + '°, ' + grp(r.p.stat.S) + ' W/m²' + (two ? '; CIGRE ' + amps(c.stat) : '');
    $('mFirm').textContent = amps(o.p5);
    $('mFirmSub').textContent = (o.stat > 0 ? signed(o.p5 / o.stat - 1) + ' on static' : 'static rating 0 A') + (two ? '; CIGRE ' + amps(c.p5) : '');
    $('mBelow').textContent = pct(o.below / r.n);
    $('mBelowSub').textContent = grp(o.below) + ' of ' + grp(r.n) + ' hours; lowest ' + amps(o.min) + ', ' + whenText(r.hours[o.minAt].t, off);
    var load = !!o.temp;
    document.querySelectorAll('.load-kpi').forEach(function (el) { el.hidden = !load; });
    if (!load) return;
    $('mHot').textContent = o.hot.toFixed(1) + ' °C';
    $('mHot').classList.toggle('neg', o.hot > r.p.Tmax + 0.05);
    $('mHotSub').textContent = whenText(r.hours[o.hotAt].t, off) + '; maximum ' + r.p.Tmax + ' °C' + (two ? '; CIGRE ' + c.hot.toFixed(1) + ' °C' : '');
    $('mOver').textContent = grp(o.over) + ' h';
    $('mOver').classList.toggle('neg', o.over > 0);
    $('mOverSub').textContent = pct(o.over / r.n) + ' of hours' + (two ? '; CIGRE ' + grp(c.over) + ' h' : '');
    $('mHead').textContent = (o.head < 0 ? '−' : '') + grp(Math.abs(Math.round(o.head))) + ' A';
    $('mHead').classList.toggle('neg', o.head < 0);
    $('mHeadSub').textContent = whenText(r.hours[o.headAt].t, off);
  }

  /* ── Charts ──
     Time runs along x in days since 1970 on the reader's clock (dlr.dayTick in chart-kit.js
     writes them as dates), so a zoomed axis still reads as dates in an embed. */
  var charts = {};
  var LINE = { ieee: '--line-a', cigre: '--gold' };
  function r1(v) { return Math.round(v * 10) / 10; }
  function tipOpts(hoverId, titleFn, labelFn) {
    var text = cssVar('--text'), muted = cssVar('--chart-text'), grid = cssVar('--chart-grid');
    return SharedChartTip.options({
      backgroundColor: cssVar('--panel'), titleColor: text, bodyColor: muted, borderColor: grid, borderWidth: 1, padding: 10,
      callbacks: {
        title: function (items) { return items.length ? titleFn(items[0]) : ''; },
        label: function (ctx) { return '  ' + ctx.dataset.label + ': ' + labelFn(ctx); },
        afterBody: function (items) {
          if (!items.length) return;
          $(hoverId).textContent = titleFn(items[0]) + '  |  ' + items.map(function (it) { return it.dataset.label + ': ' + labelFn(it); }).join('  |  ');
        }
      }
    });
  }
  function axis(title, extra) {
    var muted = cssVar('--chart-text'), grid = cssVar('--chart-grid');
    return Object.assign({ title: { display: true, text: title, color: muted, font: { size: 11 } }, ticks: { color: muted, font: { size: 11 } }, grid: { color: grid } }, extra || {});
  }
  function makeChart(id, datasets, o) {
    if (charts[id]) { charts[id].destroy(); charts[id] = null; }
    if (typeof Chart === 'undefined') { $(o.hover).textContent = 'The chart library could not be loaded, so the chart is unavailable. Every figure on this page is still correct.'; return; }
    var xs = [];
    datasets.forEach(function (d) { if (d.data.length) { xs.push(d.data[0].x, d.data[d.data.length - 1].x); } });
    var xMin = Math.min.apply(null, xs), xMax = Math.max.apply(null, xs), pts = datasets.reduce(function (a, d) { return Math.max(a, d.data.length); }, 0);
    var xAxis = axis(o.xTitle, { type: 'linear', min: xMin, max: xMax });
    xAxis.ticks.maxTicksLimit = 8;
    if (o.time === 'day') xAxis.ticks.callback = ChartKit.fn('dlr.dayTick', DLRKit.dayTick);
    else if (o.time === 'hour') { xAxis.ticks.callback = ChartKit.fn('dlr.hourTick', DLRKit.hourTick); xAxis.ticks.stepSize = 3; xAxis.min = 0; xAxis.max = 23; xMin = 0; xMax = 23; }
    else if (o.xTick) xAxis.ticks.callback = o.xTick;
    var zoomOpts = SharedZoom.options(isFinite(xMin) && xMax > xMin ? { min: xMin, max: xMax, points: pts } : {});
    var yAxis = axis(o.yTitle, o.yExtra);
    if (o.yTick) yAxis.ticks.callback = o.yTick;
    charts[id] = new Chart($(id), {
      type: 'line',
      data: { datasets: datasets },
      plugins: [SharedZoom.plugin],
      options: {
        responsive: true, maintainAspectRatio: false, animation: false, parsing: false, normalized: true,
        interaction: { mode: 'nearest', axis: 'x', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: tipOpts(o.hover, o.titleFn, o.labelFn),
          zoom: zoomOpts,
          sharedYFit: { auto: { axes: ['y'], includeZero: !!o.zero } }
        },
        scales: { x: xAxis, y: yAxis }
      }
    });
    legend(o.legend, id, datasets);
  }
  function legend(elId, id, datasets) {
    var el = $(elId);
    el.innerHTML = '';
    datasets.forEach(function (ds, idx) {
      var item = document.createElement('div');
      item.className = 'legend-item';
      SharedLegend.attach(item, SharedLegend.specOf(ds), ds.label);
      item.addEventListener('click', function () {
        var ch = charts[id]; if (!ch) return;
        var hide = !item.classList.contains('hidden');
        item.classList.toggle('hidden', hide);
        ch.setDatasetVisibility(idx, !hide);
        ch.update();
      });
      el.appendChild(item);
    });
  }
  function series(label, colour, pts, o) {
    o = o || {};
    return Object.assign({ label: label, data: pts, borderColor: colour, backgroundColor: colour, borderWidth: o.width || 1.6, pointRadius: 0, pointHoverRadius: 3,
                           borderDash: o.dash || [], fill: false, tension: 0, spanGaps: false }, o.extra || {});
  }
  /* ── The three charts through the period, and the view they share ──
     Full range: one point a day on the reader's clock, so a year reads without a forest of
     hourly spikes: the day's lowest rating, since its lowest hours are what limit the line, and
     the day's highest load, temperature and weather reading. Typical day: each hour of the day's mean over the
     season's days. Seasons go by calendar month: outside the tropics the meteorological four,
     turned round south of the equator; inside them (within 23.44° of the equator) a wet and a
     dry season, wet from November to April south of the equator and May to October north of it. */
  function seasonList(lat) {
    var S = lat < 0, list;
    if (Math.abs(lat) < 23.44) list = [
      { key: 'dry', name: 'the dry season', months: S ? [5, 6, 7, 8, 9, 10] : [11, 12, 1, 2, 3, 4] },
      { key: 'wet', name: 'the wet season', months: S ? [11, 12, 1, 2, 3, 4] : [5, 6, 7, 8, 9, 10] }
    ];
    else list = [
      { key: 'spring', name: 'spring', months: S ? [9, 10, 11] : [3, 4, 5] },
      { key: 'summer', name: 'summer', months: S ? [12, 1, 2] : [6, 7, 8] },
      { key: 'autumn', name: 'autumn', months: S ? [3, 4, 5] : [9, 10, 11] },
      { key: 'winter', name: 'winter', months: S ? [6, 7, 8] : [12, 1, 2] }
    ];
    list.forEach(function (x) { x.span = MON[x.months[0] - 1] + ' to ' + MON[x.months[x.months.length - 1] - 1]; x.label = 'Typical day in ' + x.name + ' (' + x.span + ')'; });
    return list;
  }
  // Each hour's local day number, month and hour of the day, worked out once a run.
  function clockOf(r) {
    if (r.clock) return r.clock;
    var clk = r.p.clock, day = new Int32Array(r.n), mon = new Int8Array(r.n), hr = new Int8Array(r.n);
    for (var i = 0; i < r.n; i++) {
      var ms = r.hours[i].t + clk.shift(r.hours[i].t), d = new Date(ms);
      day[i] = Math.floor(ms / 86400000); mon[i] = d.getUTCMonth() + 1; hr[i] = d.getUTCHours();
    }
    r.clock = { day: day, mon: mon, hr: hr };
    return r.clock;
  }
  // The seasons the weather covers (a day's hours at least), with how many days each has.
  function viewsOf(r) {
    var c = clockOf(r), out = [{ key: 'full', label: 'Full range, one point a day' }];
    seasonList(r.p.mid.lat).forEach(function (x) {
      var days = {}, n = 0;
      for (var i = 0; i < r.n; i++) if (x.months.indexOf(c.mon[i]) >= 0) { n++; days[c.day[i]] = 1; }
      if (n >= 24) { x.days = Object.keys(days).length; out.push(x); }
    });
    return out;
  }
  function fillViews(r) {
    var sel = $('viewSelect'), was = sel.value, vs = viewsOf(r);
    r.views = vs;
    sel.innerHTML = vs.map(function (v) { return '<option value="' + v.key + '">' + esc(v.label) + '</option>'; }).join('');
    sel.value = vs.some(function (v) { return v.key === was; }) ? was : 'full';
  }
  function viewOf(r) {
    var k = $('viewSelect').value;
    return (r.views || []).filter(function (v) { return v.key === k; })[0] || { key: 'full', label: 'Full range, one point a day' };
  }
  // f(i) for every hour, folded by the view: [{x, y}] by day (the highest, or the lowest when
  // low) or by hour of the day (the mean).
  function fold(r, v, f, dp, low) {
    var c = clockOf(r), q = Math.pow(10, dp == null ? 1 : dp), out = [], i, y;
    if (v.key === 'full') {
      var cur = null, best = null;
      for (i = 0; i <= r.n; i++) {
        if (i === r.n || c.day[i] !== cur) {
          if (cur !== null) out.push({ x: cur, y: best == null ? null : Math.round(best * q) / q });
          if (i === r.n) break;
          cur = c.day[i]; best = null;
        }
        y = f(i);
        if (y != null && isFinite(y) && (best == null || (low ? y < best : y > best))) best = y;
      }
      return out;
    }
    var sum = new Float64Array(24), cnt = new Int32Array(24);
    for (i = 0; i < r.n; i++) {
      if (v.months.indexOf(c.mon[i]) < 0) continue;
      y = f(i);
      if (y != null && isFinite(y)) { sum[c.hr[i]] += y; cnt[c.hr[i]]++; }
    }
    for (var h = 0; h < 24; h++) out.push({ x: h, y: cnt[h] ? Math.round(sum[h] / cnt[h] * q) / q : null });
    return out;
  }
  function flat(pts, y) { return pts.length ? [{ x: pts[0].x, y: y }, { x: pts[pts.length - 1].x, y: y }] : []; }
  // of: what the day's point is, when it is not the highest (the rating chart's "lowest rating").
  function viewText(r, v, of) {
    if (v.key === 'full') return { word: of ? 'daily lowest' : 'daily maximum', x: 'Date (' + r.p.clock.label + ')', time: 'day',
      title: function (it) { var d = new Date(Math.round(it.parsed.x) * 86400000); return DOW[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ', ' + (of || 'highest') + ' of the day'; } };
    return { word: 'mean of each hour', x: 'Hour of the day (' + r.p.clock.label + ')', time: 'hour',
      title: function (it) { var h = Math.round(it.parsed.x); return two(h) + ':00 to ' + two(h + 1 === 24 ? 0 : h + 1) + ':00, ' + v.name + ', mean of ' + grp(v.days) + ' days'; } };
  }
  var VIEW_TIP = {
    full: '<strong>Full range:</strong> one point a day on the line\'s clock: the day\'s lowest rating, and its highest load, conductor temperature and weather reading. The duration curve and the cards still count every hour.',
    season: '<strong>Typical day:</strong> each hour\'s mean over the season\'s days. A tropical wet season runs November to April south of the equator, May to October north.'
  };
  // Leaves makeChart's word that the chart library is missing in place.
  function idle(id, text) { if (typeof Chart === 'undefined') return; $(id).textContent = text; $(id).setAttribute('data-idle', text); }

  function drawCharts() {
    var r = result;
    if (!r) return;
    var n = r.n, muted = cssVar('--muted');
    var A = function (ctx) { return grp(Math.round(ctx.parsed.y)) + ' A'; };

    // Duration curve: each method's hours, highest rating first.
    var dd = [];
    r.p.methods.forEach(function (m) {
      var s = Array.prototype.slice.call(r.m[m].dyn).sort(function (a, b) { return b - a; }), step = n > 1 ? 100 / (n - 1) : 0;
      var pts = [], every = Math.max(1, Math.floor(n / 1500));
      for (var k = 0; k < n; k += every) pts.push({ x: Math.round(k * step * 100) / 100, y: r1(s[k]) });
      if ((n - 1) % every) pts.push({ x: 100, y: r1(s[n - 1]) });
      dd.push(series('Dynamic, ' + METHOD_NAME[m], cssVar(LINE[m]), pts, { width: 2.2 }));
    });
    dd.push(series('Static, ' + METHOD_NAME[r.main], muted, [{ x: 0, y: r1(r.m[r.main].stat) }, { x: 100, y: r1(r.m[r.main].stat) }], { width: 2, dash: [7, 4] }));
    if (r.p.loadMode === 'constant') dd.push(series('Load', cssVar('--line-c'), [{ x: 0, y: r.p.load }, { x: 100, y: r.p.load }], { width: 1.6 }));
    makeChart('durCanvas', dd, { hover: 'durHover', legend: 'durLegend', xTitle: 'Hours met or beaten (%)', yTitle: 'Rating (A a phase)', zero: true,
      titleFn: function (it) { return 'Met or beaten ' + it.parsed.x.toFixed(1) + '% of hours'; }, labelFn: A, xTick: function (v) { return v + '%'; }, yTick: function (v) { return grp(v); } });

    drawPeriod();
  }
  // The three charts the view switches: rating, conductor temperature, weather.
  function drawPeriod() {
    var r = result;
    if (!r) return;
    var v = viewOf(r), t = viewText(r, v), muted = cssVar('--muted'), full = v.key === 'full';
    var tr = viewText(r, v, r.p.loadMode === 'file' ? 'lowest rating and highest load' : 'lowest rating');
    $('viewTip').setAttribute('data-tip', full ? VIEW_TIP.full : VIEW_TIP.season);
    var A = function (ctx) { return grp(Math.round(ctx.parsed.y)) + ' A'; };

    var ds = [], first = null;
    r.p.methods.forEach(function (m) {
      var pts = fold(r, v, function (i) { return r.m[m].dyn[i]; }, null, true);
      first = first || pts;
      ds.push(series('Dynamic, ' + METHOD_NAME[m], cssVar(LINE[m]), pts, { width: 1.8 }));
    });
    ds.push(series('Static, ' + METHOD_NAME[r.main], muted, flat(first, r1(r.m[r.main].stat)), { width: 2, dash: [7, 4] }));
    if (r.p.loadMode === 'constant') ds.push(series('Load', cssVar('--line-c'), flat(first, r.p.load), { width: 1.6 }));
    else if (r.p.loadMode === 'file') ds.push(series('Load, from the file', cssVar('--line-c'), fold(r, v, function (i) { return loadOf(r, i); }), { width: 1.6 }));
    makeChart('ratingCanvas', ds, { hover: 'ratingHover', legend: 'ratingLegend', time: tr.time, xTitle: tr.x, yTitle: 'Rating, ' + tr.word + ' (A a phase)', zero: true, titleFn: tr.title, labelFn: A, yTick: function (y) { return grp(y); } });
    idle('ratingHover', full ? 'Hover the chart to read each day\'s lowest rating.' : 'Hover the chart to read the mean rating at each hour of the day.');

    var hasT = !!r.m[r.main].temp;
    $('tempCard').hidden = !hasT;
    if (hasT) {
      var td = [], tf = null;
      r.p.methods.forEach(function (m) { var pts = fold(r, v, function (i) { return r.m[m].temp[i]; }); tf = tf || pts; td.push(series(METHOD_NAME[m], cssVar(LINE[m]), pts, { width: 1.8 })); });
      td.push(series('Maximum temperature', cssVar('--negative'), flat(tf, r.p.Tmax), { width: 2, dash: [7, 4] }));
      td.push(series('Air temperature', muted, fold(r, v, function (i) { return r.hours[i].Ta; }), { width: 1.2 }));
      makeChart('tempCanvas', td, { hover: 'tempHover', legend: 'tempLegend', time: t.time, xTitle: t.x, yTitle: 'Temperature, ' + t.word + ' (°C)', titleFn: t.title,
        labelFn: function (ctx) { return ctx.parsed.y.toFixed(1) + ' °C'; } });
      idle('tempHover', full ? 'Hover the chart to read each day\'s hottest conductor.' : 'Hover the chart to read the mean temperature at each hour of the day.');
    } else if (charts.tempCanvas) { charts.tempCanvas.destroy(); charts.tempCanvas = null; }

    drawWeather();
  }
  function drawWeather() {
    var r = result;
    if (!r) return;
    var v = viewOf(r), t = viewText(r, v), k = $('wxMetric').value, ds = [], o, m0 = r.m[r.main].raw;
    var pts = function (f, dp) { return fold(r, v, f, dp == null ? 2 : dp); };
    if (k === 'v') {
      ds.push(series('Wind speed at 10 m', cssVar('--line-a'), pts(function (j) { return r.hours[j].V; }), { width: 1.6 }));
      if (r.p.windFactor !== 1) ds.push(series('At the line (× ' + r.p.windFactor.toFixed(2) + ')', cssVar('--gold'), pts(function (j) { return r.hours[j].V * r.p.windFactor; }), { width: 1.6 }));
      o = { yTitle: 'Wind speed', unit: 'm/s', dp: 1, zero: true };
    } else if (k === 'angle') {
      ds.push(series('Angle between the wind and the line', cssVar('--line-a'), pts(function (j) { return m0.angle[j]; }, 1), { width: 1.6 }));
      o = { yTitle: 'Wind angle to the line', unit: '°', dp: 0, zero: true };
    } else if (k === 's') {
      ds.push(series('Solar irradiance', cssVar('--gold'), pts(function (j) { return r.hours[j].S; }, 1), { width: 1.6 }));
      o = { yTitle: 'Solar irradiance', unit: 'W/m²', dp: 0, zero: true };
    } else if (k === 'heat') {
      ds.push(series('Convection', cssVar('--line-a'), pts(function (j) { return m0.qc[j]; }), { width: 1.6 }));
      ds.push(series('Radiation', cssVar('--line-c'), pts(function (j) { return m0.qr[j]; }), { width: 1.6 }));
      ds.push(series('Solar heating', cssVar('--gold'), pts(function (j) { return m0.qs[j]; }), { width: 1.6 }));
      o = { yTitle: 'Heat a metre at ' + r.p.Tmax + ' °C', unit: 'W/m', dp: 1, zero: true };
    } else {
      ds.push(series('Air temperature', cssVar('--line-a'), pts(function (j) { return r.hours[j].Ta; }), { width: 1.6 }));
      o = { yTitle: 'Air temperature', unit: '°C', dp: 1 };
    }
    makeChart('wxCanvas', ds, { hover: 'wxHover', legend: 'wxLegend', time: t.time, xTitle: t.x, yTitle: o.yTitle + ', ' + t.word + ' (' + o.unit + ')', zero: o.zero, titleFn: t.title,
      labelFn: function (ctx) { return ctx.parsed.y == null ? 'no value' : ctx.parsed.y.toFixed(o.dp) + (o.unit === '°' ? '°' : ' ' + o.unit); } });
    idle('wxHover', v.key === 'full' ? 'Hover the chart to read each day\'s highest value.' : 'Hover the chart to read the mean at each hour of the day.');
  }

  /* ── Exports: the chart on a titled card, with its key, the same in PNG and SVG ── */
  var CHART_FILE = { ratingCanvas: 'dynamic-line-rating', durCanvas: 'rating-duration-curve', tempCanvas: 'conductor-temperature', wxCanvas: 'line-weather' };
  var CHART_LEG = { ratingCanvas: 'ratingLegend', durCanvas: 'durLegend', tempCanvas: 'tempLegend', wxCanvas: 'wxLegend' };
  function chartTitle(id) {
    var h = $(id).closest('.chart-card, .detail-subsection').querySelector('h2, h3').textContent;
    if (id === 'durCanvas') return h;
    var v = result ? viewOf(result).label : '';
    v = v.charAt(0).toLowerCase() + v.slice(1);
    return (id === 'wxCanvas' ? h + ': ' + $('wxMetric').selectedOptions[0].textContent.toLowerCase() : h) + ', ' + v;
  }
  function chartSub() {
    var r = result;
    if (!r) return '';
    var who = [r.p.start && r.p.start.name, r.p.finish && r.p.finish.name].filter(Boolean);
    return (who.length === 2 ? who.join(' to ') + ' · ' : '') + (r.p.bundle > 1 ? r.p.bundle + ' × ' : '') + r.p.cond.name.split(' (')[0] + ' at ' + r.p.Tmax + ' °C · ' + periodText(r);
  }
  function pngAtSize(id) {
    var src = $(id), pad = 28, headH = 74, footH = 34;
    var items = SharedLegend.itemsOf(CHART_LEG[id]);
    var K = 1.4, markW = SharedLegend.W * K, gap = 10, itemGap = 26, legendH = items.length ? 34 : 0;
    var dpr = window.devicePixelRatio || 1, OUT = 3;
    var plotW = Math.round(src.width / dpr), plotH = Math.round(src.height / dpr);
    var outW = plotW + pad * 2, outH = plotH + headH + legendH + footH + pad;
    var out = document.createElement('canvas');
    out.width = outW * OUT; out.height = outH * OUT;
    var ctx = out.getContext('2d');
    ctx.scale(OUT, OUT);
    ctx.fillStyle = cssVar('--panel') || '#fff'; ctx.fillRect(0, 0, outW, outH);
    ctx.fillStyle = cssVar('--text'); ctx.font = '700 26px "DM Sans", sans-serif';
    ctx.fillText(chartTitle(id), pad, pad + 22);
    ctx.fillStyle = cssVar('--muted'); ctx.font = '400 15px "DM Sans", sans-serif';
    ctx.fillText(chartSub(), pad, pad + 48);
    ctx.drawImage(src, pad, headH, plotW, plotH);
    if (items.length) {
      ctx.font = '500 15px "DM Sans", sans-serif'; ctx.textBaseline = 'middle';
      var widths = items.map(function (it) { return markW + gap + ctx.measureText(it.label).width; });
      var totalW = widths.reduce(function (a, b) { return a + b; }, 0) + itemGap * (items.length - 1);
      var x = Math.max(pad, (outW - totalW) / 2), cy = headH + plotH + legendH / 2;
      items.forEach(function (it, i) {
        SharedLegend.paint(ctx, it.swatch || { color: it.color }, x, cy, K);
        x += markW + gap; ctx.fillStyle = cssVar('--text'); ctx.fillText(it.label, x, cy);
        x += widths[i] - markW - gap + itemGap;
      });
      ctx.textBaseline = 'alphabetic';
    }
    ctx.fillStyle = cssVar('--muted'); ctx.font = '400 13px "DM Sans", sans-serif';
    ctx.fillText('Made using tool.adjiebrotots.com/' + TOOL, pad, outH - 14);
    return out;
  }
  function chartPng(id) { return SharedExport.atDesktopSize(id, function () { return pngAtSize(id); }); }
  function svgAtSize(id) {
    var src = $(id), NS = 'http://www.w3.org/2000/svg', XL = 'http://www.w3.org/1999/xlink';
    var dpr = window.devicePixelRatio || 1, plotW = Math.round(src.width / dpr), plotH = Math.round(src.height / dpr);
    var pad = 20, headH = 64, footH = 24, items = SharedLegend.itemsOf(CHART_LEG[id]);
    var markW = SharedLegend.W, gap = 7, itemGap = 19, legendH = items.length ? 24 : 0;
    var W = plotW + pad * 2, H = plotH + headH + legendH + footH + pad;
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('xmlns', NS); svg.setAttribute('xmlns:xlink', XL);
    svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    var text = function (str, x, y, size, weight, fill, anchor) {
      var t = document.createElementNS(NS, 'text');
      t.setAttribute('x', x); t.setAttribute('y', y); t.setAttribute('font-family', '"DM Sans", sans-serif');
      t.setAttribute('font-size', size); t.setAttribute('font-weight', weight); t.setAttribute('fill', fill);
      if (anchor) t.setAttribute('dominant-baseline', anchor);
      t.textContent = str; svg.appendChild(t); return t;
    };
    var bg = document.createElementNS(NS, 'rect');
    bg.setAttribute('width', W); bg.setAttribute('height', H); bg.setAttribute('fill', cssVar('--panel') || '#fff'); svg.appendChild(bg);
    text(chartTitle(id), pad, pad + 16, 19, 700, cssVar('--text'));
    text(chartSub(), pad, pad + 34, 11, 400, cssVar('--muted'));
    var img = document.createElementNS(NS, 'image'), href = src.toDataURL('image/png');
    img.setAttribute('x', pad); img.setAttribute('y', headH); img.setAttribute('width', plotW); img.setAttribute('height', plotH);
    img.setAttribute('href', href); img.setAttributeNS(XL, 'href', href); svg.appendChild(img);
    if (items.length) {
      var mc = document.createElement('canvas').getContext('2d');
      mc.font = '500 11px "DM Sans", sans-serif';
      var widths = items.map(function (it) { return markW + gap + mc.measureText(it.label).width; });
      var totalW = widths.reduce(function (a, b) { return a + b; }, 0) + itemGap * (items.length - 1);
      var x = Math.max(pad, (W - totalW) / 2), cy = headH + plotH + legendH / 2;
      items.forEach(function (it, i) {
        svg.appendChild(SharedLegend.svgNode(it.swatch || { color: it.color }, x, cy, 1));
        x += markW + gap; text(it.label, x, cy, 11, 500, cssVar('--text'), 'middle');
        x += widths[i] - markW - gap + itemGap;
      });
    }
    text('Made using tool.adjiebrotots.com/' + TOOL, pad, H - 10, 10, 400, cssVar('--muted'));
    save(CHART_FILE[id] + '.svg', '<?xml version="1.0" encoding="utf-8"?>\n' + new XMLSerializer().serializeToString(svg), 'image/svg+xml;charset=utf-8');
  }
  function chartSvg(id) { return SharedExport.atDesktopSize(id, function () { return svgAtSize(id); }); }
  [['rating', 'ratingCanvas'], ['dur', 'durCanvas'], ['temp', 'tempCanvas'], ['wx', 'wxCanvas']].forEach(function (c) {
    var k = c[0], id = c[1];
    $(k + 'Svg').addEventListener('click', function () { if (charts[id]) chartSvg(id); });
    $(k + 'Png').addEventListener('click', function () { if (charts[id]) chartPng(id).toBlob(function (b) { save(CHART_FILE[id] + '.png', b); }); });
    $(k + 'Copy').addEventListener('click', function () { if (charts[id]) SharedShare.copyImage(function () { return chartPng(id); }, $(k + 'Copy')); });
    $(k + 'Reset').addEventListener('click', function () { if (charts[id]) charts[id].resetZoom(); });
    $(id).addEventListener('mouseleave', function () { var h = $(k + 'Hover'); if (h) h.textContent = h.getAttribute('data-idle') || h.textContent; });
  });
  ['ratingHover', 'durHover', 'tempHover', 'wxHover'].forEach(function (id) { $(id).setAttribute('data-idle', $(id).textContent); });
  $('wxMetric').addEventListener('change', drawWeather);
  $('viewSelect').addEventListener('change', drawPeriod);

  /* ── The table: by month, or by day for two months or less ── */
  function groups(r) {
    var span = (r.hours[r.n - 1].t - r.hours[0].t) / 86400000, byDay = span <= 62, out = [], cur = null;
    for (var i = 0; i < r.n; i++) {
      var d = local(r.hours[i].t, r.p.clock);
      var key = byDay ? d.getUTCFullYear() + '-' + two(d.getUTCMonth() + 1) + '-' + two(d.getUTCDate()) : d.getUTCFullYear() + '-' + two(d.getUTCMonth() + 1);
      if (!cur || cur.key !== key) { cur = { key: key, label: byDay ? d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear() : MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(), idx: [] }; out.push(cur); }
      cur.idx.push(i);
    }
    return { byDay: byDay, list: out };
  }
  function tableRows(r) {
    var g = groups(r), o = r.m[r.main], load = !!o.temp;
    var head = [['Period'], ['Hours'], ['Air temperature', '°C'], ['Wind at the line', 'm/s'], ['Mean rating', 'A'], ['Firm rating', 'A'], ['Lowest rating', 'A'], ['Above static', '%']];
    if (load) head.push(['Hottest conductor', '°C'], ['Over the maximum', 'h']);
    var rows = g.list.map(function (gr) {
      var n = gr.idx.length, ta = 0, v = 0, dyn = [], above = 0, hot = -Infinity, over = 0;
      gr.idx.forEach(function (i) {
        ta += r.hours[i].Ta; v += r.hours[i].V * r.p.windFactor; dyn.push(o.dyn[i]);
        if (o.dyn[i] >= o.stat) above++;
        if (load) { hot = Math.max(hot, o.temp[i]); if (o.temp[i] > r.p.Tmax + 0.05) over++; }
      });
      var row = [gr.label, n, ta / n, v / n, dyn.reduce(function (a, b) { return a + b; }, 0) / n, DLR.percentile(dyn, 5), Math.min.apply(null, dyn), above / n * 100];
      if (load) row.push(hot, over);
      return row;
    });
    return { byDay: g.byDay, head: head, rows: rows, load: load };
  }
  function renderTable(r) {
    var t = tableRows(r), f = [null, function (v) { return grp(v); }, function (v) { return v.toFixed(1); }, function (v) { return v.toFixed(1); },
      function (v) { return grp(Math.round(v)); }, function (v) { return grp(Math.round(v)); }, function (v) { return grp(Math.round(v)); }, function (v) { return v.toFixed(0); },
      function (v) { return v.toFixed(1); }, function (v) { return grp(v); }];
    $('tableTitle').textContent = t.byDay ? 'By day' : 'By month';
    var stat = r.m[r.main].stat;
    var html = '<table class="data-table"><thead><tr>' + t.head.map(function (h) { return '<th>' + esc(h[0]) + (h[1] ? ' <span class="th-unit">' + esc(h[1]) + '</span>' : '') + '</th>'; }).join('') + '</tr></thead><tbody>';
    t.rows.forEach(function (row) {
      html += '<tr>' + row.map(function (v, j) {
        var neg = (j === 6 && v < stat) || (j === 8 && v > r.p.Tmax + 0.05) || (j === 9 && v > 0);
        return '<td' + (neg ? ' class="neg"' : '') + '>' + (j === 0 ? esc(v) : f[j](v)) + '</td>';
      }).join('') + '</tr>';
    });
    $('tableWrap').innerHTML = html + '</tbody></table>';
  }
  $('tableCsv').addEventListener('click', function () {
    if (!result) return;
    var t = tableRows(result), lines = [t.head.map(function (h) { return '"' + h[0] + (h[1] ? ' (' + h[1] + ')' : '') + '"'; }).join(',')];
    t.rows.forEach(function (row) { lines.push(row.map(function (v, j) { return j === 0 ? '"' + v + '"' : (Math.round(v * 100) / 100); }).join(',')); });
    save('line-rating-by-' + (t.byDay ? 'day' : 'month') + '.csv', lines.join('\n'), 'text/csv');
  });
  $('hourCsv').addEventListener('click', function () {
    var r = result;
    if (!r) return;
    var off = r.p.clock, head = ['Time (' + off.label + ')', 'Air temperature (°C)', 'Wind speed at 10 m (m/s)', 'Wind direction (°)', 'Wind angle to the line (°)', 'Solar irradiance (W/m2)'];
    r.p.methods.forEach(function (m) { head.push(METHOD_NAME[m] + ' rating (A a phase)', METHOD_NAME[m] + ' convection (W/m)', METHOD_NAME[m] + ' radiation (W/m)', METHOD_NAME[m] + ' solar heating (W/m)'); });
    if (r.p.loadMode !== 'none') { head.push('Load (A a phase)'); r.p.methods.forEach(function (m) { head.push(METHOD_NAME[m] + ' conductor temperature (°C)'); }); }
    var q = function (v, d) { return v == null || !isFinite(v) ? '' : String(Math.round(v * Math.pow(10, d)) / Math.pow(10, d)); };
    var lines = [head.map(function (h) { return '"' + h + '"'; }).join(',')];
    for (var i = 0; i < r.n; i++) {
      var h = r.hours[i], row = [isoLocal(h.t, off), q(h.Ta, 2), q(h.V, 2), q(h.dir, 1), q(r.m[r.main].raw.angle[i], 1), q(h.S, 1)];
      r.p.methods.forEach(function (m) { var x = r.m[m]; row.push(q(x.dyn[i], 1), q(x.raw.qc[i], 2), q(x.raw.qr[i], 2), q(x.raw.qs[i], 2)); });
      if (r.p.loadMode !== 'none') { row.push(q(loadOf(r, i), 1)); r.p.methods.forEach(function (m) { row.push(q(r.m[m].temp[i], 2)); }); }
      lines.push(row.join(','));
    }
    save('dynamic-line-rating-hourly.csv', lines.join('\n'), 'text/csv');
  });

  /* ── What this assumes: built from this line and this weather ── */
  function renderAssumptions(r) {
    var p = r.p, li = [], c = p.cond;
    li.push('<strong>The line runs ' + Math.round(p.lineDeg) + '° from north,</strong> so the wind meets it at the angle between that bearing and the hour\'s wind direction' +
      (p.source === 'csv' && !csv.has.dir ? '; the file has no direction, so every hour takes 45°.' : '.'));
    if (p.source === 'nasa') li.push('<strong>The weather is NASA POWER\'s at ' + p.mid.lat.toFixed(3) + ', ' + p.mid.lon.toFixed(3) + ',</strong> an average over a cell about 50 km across, so a valley, a ridge or the coast near the line can differ from it.');
    else li.push('<strong>The weather is ' + esc(csv.name) + '\'s ' + grp(r.n) + ' rows' + (p.loadMode !== 'none' && p.thermal === 'transient' ? ',</strong> each held until the next one in a transient run.' : '.</strong>'));
    li.push('<strong>The wind on the conductor is ' + (p.source === 'nasa' ? 'NASA POWER\'s 10 m wind' : 'the file\'s wind speed') + (p.windFactor !== 1 ? ' times ' + p.windFactor.toFixed(2) : ', unscaled') + ';</strong> a span in a valley or behind trees may feel half of it.');
    var sol = p.solar === 'off' ? 'none' : p.solar === 'clear' ? 'the clear-sky sun' : 'the measured irradiance';
    li.push('<strong>Solar heating is ' + sol + '</strong>' + (p.solar === 'off' ? ', as for a night rating.' :
      ', with absorptivity ' + p.alpha.toFixed(2) + (p.solar === 'measured' && r.fallback ? '; ' + grp(r.fallback) + (r.fallback === 1 ? ' hour has' : ' hours have') + ' no measurement and take the clear-sky sun' : '') +
      (p.solar !== 'measured' || r.fallback ? (p.methods.indexOf('ieee') >= 0 ? ' (IEEE ' + p.atmosphere + ' atmosphere)' : '') + (p.methods.indexOf('cigre') >= 0 ? ' (CIGRE clearness ' + p.Ns + ', albedo ' + p.albedo + ')' : '') : '') + '.'));
    li.push('<strong>The conductor runs to ' + p.Tmax + ' °C,</strong> its resistance drawn straight through ' + c.RLO.toFixed(4) + ' Ω/km at ' + c.TLO + ' °C and ' + c.RHI.toFixed(4) + ' Ω/km at ' + c.THI + ' °C' +
      (p.Tmax > c.THI + 10 ? ', past the upper point, where a straight line runs a little low' : '') + ', emissivity ' + p.eps.toFixed(2) + '.');
    if (p.bundle > 1) li.push('<strong>' + p.bundle + ' conductors a phase share the current evenly,</strong> each in the same weather, so the phase rating is ' + p.bundle + ' times one conductor\'s.');
    li.push(p.elev == null && p.source !== 'nasa' && !Math.round(r.elev) ? '<strong>The air is taken at sea level,</strong> as the file gives no height.' :
      '<strong>The air is thinned for ' + grp(Math.round(r.elev)) + ' m</strong>' + (p.elev == null && p.source === 'nasa' ? ', NASA POWER\'s ground height at the midpoint.' : '.'));
    li.push('<strong>Each hour is rated in steady state,</strong> as if its weather had held long enough for the conductor to settle; a gust or a lull shorter than its 5 to 20 minute time constant does less than the figure shows.');
    if (p.loadMode !== 'none') {
      li.push('<strong>The load is ' + (p.loadMode === 'constant' ? amps(p.load) + ' every hour' : 'the file\'s current' + (r.noI ? ', 0 A in the ' + grp(r.noI) + ' rows without one' : '')) + ',</strong> ' +
        (p.thermal === 'transient' ? 'its temperature carried through time in 1 minute steps by a heat capacity of ' + grp(Math.round(c.HEATOUT + c.HEATCORE)) + ' J/(m·°C), from the first hour\'s steady state.' : 'its temperature the steady state of each hour.'));
    }
    li.push('<strong>The static rating\'s weather is ' + p.stat.Ta + ' °C, ' + p.stat.V + ' m/s at ' + p.stat.angle + '° and ' + grp(p.stat.S) + ' W/m²,</strong> the same every hour.');
    $('assumptions').innerHTML = li.map(function (x) { return '<li>' + x + '</li>'; }).join('');
  }

  /* ── Quick Starts ── */
  function setDefaults() {
    ['source', 'dateFrom', 'dateTo', 'tz', 'conductor', 'bundle', 'tmax', 'absorp', 'emiss', 'loadMode', 'load', 'thermal', 'method', 'solar', 'atmosphere', 'ns', 'albedo', 'windFactor', 'elev',
     'sTa', 'sV', 'sAngle', 'sS', 'cDiam', 'cWire', 'cR25', 'cR75', 'cHeatAl', 'cHeatSt'].forEach(function (k) { $(k).value = DEF[k]; });
  }
  function syncSegs() { ['source', 'bundle', 'loadMode', 'thermal', 'method', 'solar', 'atmosphere'].forEach(function (id) { $(id).dispatchEvent(new Event('change', { bubbles: false })); }); }
  function applyPreset(key, go) {
    var q = QUICK[key];
    if (!q) return false;
    setDefaults();
    Object.keys(q.set).forEach(function (k) { $(k).value = q.set[k]; });
    setEnd('start', q.start[0], q.start[1], q.startName, true);
    setEnd('finish', q.finish[0], q.finish[1], q.finishName, true);
    document.querySelectorAll('.quick-start-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-preset') === key); });
    syncSegs();
    syncForm();
    fitEnds();
    updateStale();
    if (persist) persist.schedule();
    if (go) run();
    return q.name;
  }
  document.querySelectorAll('.quick-start-btn').forEach(function (b) { b.addEventListener('click', function () { applyPreset(b.getAttribute('data-preset'), true); }); });

  /* ── Wiring ── */
  [['source', 'Weather source'], ['bundle', 'Conductors a phase'], ['loadMode', 'Current'], ['thermal', 'Conductor temperature'], ['method', 'Standard'], ['solar', 'Solar heating'], ['atmosphere', 'Atmosphere']].forEach(function (s) {
    SharedSeg.fromSelect($(s[0]), { ariaLabel: s[1], labelOf: function (o) { return o.textContent.trim(); } });
  });
  if (window.SharedSlider) SharedSlider.scan();
  document.querySelectorAll('.end-find').forEach(function (b) { b.addEventListener('click', function () { var w = b.getAttribute('data-end'); findEnd(w).then(function (ok) { if (ok) fitEnds(); }); }); });
  document.querySelectorAll('.end-pick').forEach(function (b) { b.addEventListener('click', function () { var w = b.getAttribute('data-end'); setPicking(picking === w ? null : w); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && picking) setPicking(null); });
  ['start', 'finish'].forEach(function (w) {
    var inp = $(w);
    inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-autocomplete', 'list'); inp.setAttribute('aria-controls', w + 'List'); inp.setAttribute('aria-expanded', 'false');
    inp.addEventListener('input', function () { suggest(w); });
    inp.addEventListener('focus', function () { if (parseCoord(inp.value)) setTimeout(function () { inp.select(); }, 0); else if (inp.value.trim()) suggest(w); });
    inp.addEventListener('blur', function () { setTimeout(function () { if (document.activeElement !== inp) hideList(w); }, 120); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (moveAt(w, e.key === 'ArrowDown' ? 1 : -1)) e.preventDefault(); return; }
      if (e.key === 'Escape') { if (!$(w + 'List').hidden) { e.preventDefault(); e.stopPropagation(); hideList(w); } return; }
      if (e.key === 'Enter') { e.preventDefault(); findEnd(w).then(function (ok) { if (ok) fitEnds(); }); }
    });
    inp.addEventListener('change', function () { readEnd(w); placeMarker(w); if (!ends[w] && inp.value.trim()) showEndSub(w, 'Press Enter or the magnifier to find this place.'); updateStale(); });
  });
  var form = document.querySelector('.controls');
  form.addEventListener('input', function (e) {
    if (e.target.closest('.end-wrap')) { updateStale(); return; }
    document.querySelectorAll('.quick-start-btn.active').forEach(function (b) { b.classList.remove('active'); });
    changed();
  });
  // Picking the file's current reads it from the CSV, so the weather source follows.
  $('loadMode').addEventListener('change', function () { if ($('loadMode').value === 'file' && $('source').value !== 'csv') { $('source').value = 'csv'; } });
  form.addEventListener('change', function (e) { if (!e.target.closest('.end-wrap')) changed(); });
  $('runBtn').addEventListener('click', function () { run(); });
  document.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); if (!$('runBtn').disabled || running) run(); } });
  $('fitBtn').addEventListener('click', fitEnds);
  $('csvOpen').addEventListener('click', function () { $('csvFile').value = ''; $('csvFile').click(); });
  $('csvFile').addEventListener('change', function () { openCsvFile($('csvFile').files[0]); });
  $('csvTemplate').addEventListener('click', function () { save('dlr-weather-template.csv', TEMPLATE, 'text/csv'); });
  var drop = $('csvDrop');
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
  drop.addEventListener('drop', function (e) { var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) openCsvFile(f); });
  SharedFold.attach($('tableCard'), { key: TOOL + '-table', bodies: ['.table-wrap', '.table-foot'] });

  /* ── Mini cache, scenario files and AI links ── */
  initMap();
  setDefaults();
  var restored = false;
  persist = Persist.init(TOOL, {
    extra: {
      save: function () { return { labels: { start: labels.start, finish: labels.finish }, csv: packCsv(csv) }; },
      restore: function (d) {
        if (!d || typeof d !== 'object') return;
        if (d.labels && typeof d.labels === 'object') {
          namedAt.start = namedAt.finish = '';
          labels.start = typeof d.labels.start === 'string' ? d.labels.start.slice(0, 200) : '';
          labels.finish = typeof d.labels.finish === 'string' ? d.labels.finish.slice(0, 200) : '';
        }
        csv = unpackCsv(d.csv);
      }
    },
    onRestore: function () {
      restored = true;
      if (!persist) return;
      afterRestore();
      if (started) startRun();
    }
  });
  function afterRestore() {
    // A select value that is gone falls back to its default; old state never leaves a blank.
    ['source', 'tz', 'conductor', 'bundle', 'loadMode', 'thermal', 'method', 'solar', 'atmosphere'].forEach(function (id) { if (!$(id).value) $(id).value = DEF[id]; });
    ['start', 'finish'].forEach(function (w) { ends[w] = null; readEnd(w); if (!namedAt[w] && ends[w]) namedAt[w] = coordText(ends[w].lat, ends[w].lon); showEndSub(w); if (!ends[w] && $(w).value.trim()) showEndSub(w, 'Press Enter or the magnifier to find this place.'); placeMarker(w); });
    document.querySelectorAll('.quick-start-btn.active').forEach(function (b) { b.classList.remove('active'); });
    result = null; solvedKey = null; refusedKey = null;
    syncSegs(); syncForm(); fitEnds(); updateStale();
  }
  SharedScenario.mount('.quick-start-row', { tool: TOOL, persist: persist });
  if (window.SharedAgent) SharedAgent.register({
    tool: TOOL,
    // A Quick Start from a link sets its line without rating it: the link says whether to run.
    preset: function (key) { return applyPreset(String(key).toLowerCase(), false); }
  });

  /* ── Start ──
     Weather that needs no download (a Quick Start's, a file's, or the last NASA download of
     these very ends and dates) rates the line at once; anything else waits for the reader. */
  var started = false;
  function startRun() {
    var p = params();
    if (blocker(p)) { updateStale(); return; }
    if (/[#&]load/.test(location.hash)) { updateStale(); return; }
    if (p.source === 'csv' || bakedFor(p) || loadKept(nasaKey(p))) run();
    else updateStale();
  }
  if (restored) afterRestore();
  else applyPreset('bunbury', false);
  syncForm();
  startRun();
  started = true;

  window.__DLR_TOUR = {
    ensureResults: function () { if (!running && isStale()) return run(); return pending; }
  };
  // For the audit, the guide and the checks.
  window.DLRApp = {
    get result() { return result; }, get running() { return running; }, get stale() { return isStale(); },
    run: run, applyPreset: applyPreset, params: params, setEnd: setEnd, takeCsv: takeCsv, parseCsv: parseCsv, charts: charts, map: function () { return map; },
    clock: makeClock, csvHours: csvHours, zoneOf: function (lat, lon) { return loadZoneMap().then(function (list) { return list ? zoneIn(list, lat, lon) : null; }); }
  };
})();
