/* Transmission Line Optimal Router: the dialog where the reader draws the areas of one of their
   own land types on the map, the way the Substation Designer's builder draws a plot
   (substation-designer/builder/js/ui/plotmap.js). A land type may have any number of areas,
   each a polygon: click the map at each corner, then the first corner again (or double-click)
   to close it, and the next click starts another. Drag a corner to move it, drag a dot halfway
   along a side to add a corner there, double-click a corner to take it out. Click an area to
   pick it and change or remove it.

   Leaflet is the page's own (index.html loads it for the route map). The map opens on the
   corridor round the straight line from start to finish, with the ends, the straight line, the
   corridor's outline and the other land types' areas drawn faintly for reference.

   TLRAreaMap.open({ title, name, colour, polys, ends: { start, finish } ([lat, lon] or null),
   ring (the corridor's outline, [[lat, lon], ...]), view ({ center, zoom }, where there are no
   ends), others: [{ name, colour, polys }] }) resolves with the areas, [[[lat, lon], ...], ...],
   or null when the dialog is closed without saving. TLRAreaMap.figures(polys) gives { n, m2 }. */
(function () {
  'use strict';
  var MAX_CORNERS = 400, MAX_AREAS = 50;

  function h(tag, attrs) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) el.appendChild(arguments[i]);
    return el;
  }
  function icon(name) { return SharedIcon.svg(name); }

  // A polygon in metres, in a plane at its first corner: its area and whether two sides cross.
  function plane(poly) {
    var lat0 = poly[0][0], lon0 = poly[0][1], kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110540;
    return poly.map(function (q) { return [(q[1] - lon0) * kx, (q[0] - lat0) * ky]; });
  }
  function areaM2(poly) {
    if (!poly || poly.length < 3) return 0;
    var p = plane(poly), a = 0;
    for (var i = 0; i < p.length; i++) { var j = (i + 1) % p.length; a += p[i][0] * p[j][1] - p[j][0] * p[i][1]; }
    return Math.abs(a / 2);
  }
  function crosses(poly) {
    var n = poly.length;
    if (n < 4) return false;
    var p = plane(poly);
    var side = function (a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); };
    for (var i = 0; i < n; i++) {
      var a = p[i], b = p[(i + 1) % n];
      for (var j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;          // the two sides that meet at the first corner
        var c = p[j], d = p[(j + 1) % n];
        var d1 = side(a, b, c), d2 = side(a, b, d), d3 = side(c, d, a), d4 = side(c, d, b);
        if (((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0)) && d1 && d2 && d3 && d4) return true;
      }
    }
    return false;
  }
  function figures(polys) {
    var m2 = 0;
    (polys || []).forEach(function (q) { m2 += areaM2(q); });
    return { n: (polys || []).length, m2: m2 };
  }
  function areaText(m2) {
    if (m2 >= 1e6) return (m2 / 1e6).toFixed(m2 >= 1e8 ? 0 : 2) + ' km²';
    if (m2 >= 1e4) return (m2 / 1e4).toFixed(1) + ' ha';
    return Math.round(m2).toLocaleString('en') + ' m²';
  }

  function open(opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var L = window.L, map = null, done = false;
      var polys = (opts.polys || []).map(function (q) { return q.map(function (p) { return [+p[0], +p[1]]; }); });
      var cur = [], sel = -1;
      var colour = opts.colour || '#ff4fa3';
      var lastFocus = document.activeElement;

      // ---- The dialog
      var msg = h('p', { class: 'tlr-am-msg', role: 'status', 'aria-live': 'polite' });
      var fig = h('span', { class: 'tlr-am-fig' });
      var bUndo = h('button', { type: 'button', class: 'btn-secondary', text: 'Undo corner', onclick: undo });
      var bDel = h('button', { type: 'button', class: 'btn-secondary', html: icon('trash') + 'Remove area', onclick: removeArea });
      var bClear = h('button', { type: 'button', class: 'btn-secondary', html: icon('trash') + 'Clear', title: 'Remove every area of this land type', onclick: function () { polys = []; cur = []; sel = -1; draw(); } });
      var bOk = h('button', { type: 'button', class: 'btn-primary', text: 'Save areas', onclick: finish });
      [bDel, bClear].forEach(function (b) { b.classList.add('has-ico'); });
      var mapEl = h('div', { class: 'tlr-am-map' });
      var sw = h('span', { class: 'tlr-am-sw', 'aria-hidden': 'true' });
      sw.style.background = colour;
      var dlg = h('div', { class: 'tlr-am card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tlrAmTitle', tabindex: '-1' },
        h('div', { class: 'tlr-am-head' }, sw,
          h('h2', { id: 'tlrAmTitle', text: opts.title || 'Draw the land on the map' }),
          h('span', { class: 'tlr-am-close', html: SharedIcon.button('close', 'Close without saving') })),
        h('div', { class: 'tlr-am-bar' }, h('div', { class: 'tlr-am-tools' }, bUndo, bDel, bClear)),
        mapEl,
        h('div', { class: 'tlr-am-foot' }, h('div', { class: 'tlr-am-say' }, msg, fig),
          h('button', { type: 'button', class: 'btn-secondary', text: 'Cancel', onclick: function () { close(null); } }), bOk));
      dlg.querySelector('.tlr-am-close button').addEventListener('click', function () { close(null); });
      var ov = h('div', { class: 'tlr-am-ov' }, dlg);
      document.body.appendChild(ov);
      document.documentElement.classList.add('tlr-modal-open');
      dlg.focus();
      ov.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          e.preventDefault(); e.stopPropagation();
          // Esc lets go of the area being drawn or picked first, then closes.
          if (cur.length) { cur = []; draw(); } else if (sel >= 0) { sel = -1; draw(); } else close(null);
          return;
        }
        if ((e.key === 'Delete' || e.key === 'Backspace') && sel >= 0 && e.target === dlg) { e.preventDefault(); removeArea(); return; }
        if (e.key === 'Tab') {
          var f = Array.prototype.filter.call(dlg.querySelectorAll('button, input, [tabindex]:not([tabindex="-1"])'), function (x) { return !x.disabled && x.offsetParent; });
          if (!f.length) return;
          var a = f[0], b = f[f.length - 1];
          if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); }
          else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
        }
      });
      ov.addEventListener('mousedown', function (e) { if (e.target === ov) ov.__down = true; });
      ov.addEventListener('click', function (e) { if (e.target === ov && ov.__down) close(null); ov.__down = false; });

      function close(res) {
        if (done) return;
        done = true;
        if (map) map.remove();
        ov.remove();
        if (!document.querySelector('.tlr-am-ov')) document.documentElement.classList.remove('tlr-modal-open');
        if (lastFocus && lastFocus.focus) lastFocus.focus();
        resolve(res);
      }
      function finish() {
        if (cur.length >= 3) closeCur();
        if (polys.some(crosses)) return;
        close(polys.map(function (q) { return q.map(function (p) { return [+p[0].toFixed(6), +p[1].toFixed(6)]; }); }));
      }
      function closeCur() {
        if (cur.length < 3) return;
        polys.push(cur); cur = []; sel = -1;
      }
      function undo() {
        if (cur.length) cur.pop();
        else if (polys.length) { cur = polys.pop(); cur.pop(); sel = -1; }      // reopen the last area drawn
        draw();
      }
      function removeArea() {
        if (cur.length) cur = [];
        else if (sel >= 0) { polys.splice(sel, 1); sel = -1; }
        draw();
      }
      function say() {
        var F = figures(polys), bad = polys.some(crosses);
        msg.classList.toggle('is-bad', bad);
        if (bad) msg.textContent = 'The sides of an area cross: drag a corner until they do not, or remove the area.';
        else if (cur.length === 0 && sel >= 0) msg.textContent = 'Drag a corner to move it, drag a dot halfway along a side to add one, double-click a corner to take it out. Click the map to let go of the area.';
        else if (cur.length === 0) msg.textContent = polys.length ? 'Click the map to start another area, or click an area to change it.' : 'Click the map at each corner of the land.';
        else if (cur.length < 3) msg.textContent = 'Click the next corner.';
        else msg.textContent = 'Click the next corner, or the first one again to close the area.';
        fig.textContent = F.n ? F.n + (F.n === 1 ? ' area, ' : ' areas, ') + areaText(F.m2) + (F.n > 1 ? ' in all' : '') : 'No area yet';
        bOk.disabled = bad;
        bUndo.disabled = !cur.length && !polys.length;
        bDel.disabled = !cur.length && sel < 0;
        bClear.disabled = !cur.length && !polys.length;
      }

      // ---- The map
      if (!L || !L.map) { msg.textContent = 'The map library did not load. Check the connection and reload the page.'; bOk.disabled = true; return; }
      map = L.map(mapEl, { zoomControl: true, doubleClickZoom: false, worldCopyJump: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
      }).addTo(map);
      map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      // What the areas are drawn against: the corridor, the straight line, the ends and the other land types.
      var ref = L.layerGroup().addTo(map), ends = opts.ends || {}, lineC = opts.lineColour || '#5a6478';
      (opts.others || []).forEach(function (o) {
        (o.polys || []).forEach(function (q) {
          L.polygon(q, { color: o.colour, weight: 1.5, opacity: 0.8, fillOpacity: 0.12, dashArray: '4 4', interactive: false }).addTo(ref);
        });
      });
      if (opts.ring && opts.ring.length) L.polygon(opts.ring, { color: lineC, weight: 1, opacity: 0.7, fill: false, dashArray: '2 5', interactive: false }).addTo(ref);
      if (ends.start && ends.finish) L.polyline([ends.start, ends.finish], { color: lineC, weight: 2, dashArray: '6 6', opacity: 0.9, interactive: false }).addTo(ref);
      ['start', 'finish'].forEach(function (w) {
        if (!ends[w]) return;
        L.marker(ends[w], { icon: L.divIcon({ className: '', html: '<div class="tl-marker' + (w === 'finish' ? ' b' : '') + '">' + (w === 'finish' ? 'B' : 'A') + '</div>', iconSize: [26, 26], iconAnchor: [13, 13] }), interactive: false, keyboard: false }).addTo(ref);
      });
      // The first view: the corridor round the straight line, and every area already drawn.
      var pts = [];
      (opts.ring || []).forEach(function (q) { pts.push(q); });
      if (ends.start) pts.push(ends.start);
      if (ends.finish) pts.push(ends.finish);
      polys.forEach(function (q) { pts = pts.concat(q); });
      if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [24, 24], maxZoom: 17 });
      else if (pts.length) map.setView(pts[0], 14);
      else if (opts.view && opts.view.center) map.setView(opts.view.center, opts.view.zoom || 11);
      else map.setView([0, 115], 3);
      var layer = L.layerGroup().addTo(map), shapes = [];
      map.on('click', onClick);
      map.on('dblclick', function (e) { if (cur.length >= 3) { L.DomEvent.stop(e); closeCur(); draw(); } });
      draw();
      setTimeout(function () { if (map) map.invalidateSize(); }, 50);

      function px(ll) { return map.latLngToContainerPoint(L.latLng(ll[0], ll[1])); }
      function onClick(e) {
        var ll = [e.latlng.lat, e.latlng.lng], p = e.containerPoint;
        if (!cur.length && sel >= 0) { sel = -1; draw(); return; }
        if (cur.length >= 3) { var a = px(cur[0]); if (Math.hypot(a.x - p.x, a.y - p.y) < 12) { closeCur(); draw(); return; } }
        // A double-click's second click lands where the first did: one corner, not two.
        if (cur.length) { var z = px(cur[cur.length - 1]); if (Math.hypot(z.x - p.x, z.y - p.y) < 5) return; }
        if (!cur.length && polys.length >= MAX_AREAS) { say(); msg.textContent = 'A land type holds ' + MAX_AREAS + ' areas at most.'; return; }
        if (cur.length >= MAX_CORNERS) return;
        cur.push(ll);
        draw();
      }
      function icon2(cls, s) { return L.divIcon({ className: cls, iconSize: [s, s] }); }
      function corners(list, editable, onChange) {
        list.forEach(function (p, i) {
          var first = !editable && i === 0;
          var m = L.marker(p, { icon: icon2('tlr-am-corner' + (first ? ' is-first' : ''), 14), draggable: true, keyboard: false, title: 'Corner ' + (i + 1) });
          m.on('drag', function (ev) { var q = ev.target.getLatLng(); list[i] = [q.lat, q.lng]; onChange(); });
          m.on('dragend', function () { draw(); });
          // A double-click on a corner of a picked area takes it out. On the area being drawn the
          // second click of a double-click lands on the corner the first one placed: that closes it.
          m.on('dblclick', function (ev) {
            L.DomEvent.stop(ev);
            if (!editable) { if (list.length >= 3) { closeCur(); draw(); } return; }
            if (list.length > 3) { list.splice(i, 1); draw(); }
          });
          m.on('contextmenu', function (ev) { L.DomEvent.stop(ev); if (!editable || list.length > 3) { list.splice(i, 1); draw(); } });
          m.on('click', function (ev) {
            L.DomEvent.stop(ev);
            if (first && list.length >= 3) { closeCur(); draw(); }
          });
          m.addTo(layer);
        });
        if (!editable) return;
        list.forEach(function (p, i) {
          var q = list[(i + 1) % list.length], mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], k = -1;
          var m = L.marker(mid, { icon: icon2('tlr-am-mid', 10), draggable: true, keyboard: false, title: 'Drag to add a corner' });
          m.on('dragstart', function () { if (list.length < MAX_CORNERS) { list.splice(i + 1, 0, mid); k = i + 1; } });
          m.on('drag', function (ev) { var q2 = ev.target.getLatLng(); if (k >= 0) { list[k] = [q2.lat, q2.lng]; onChange(); } });
          m.on('dragend', function () { draw(); });
          m.on('click', function (ev) { L.DomEvent.stop(ev); });
          m.addTo(layer);
        });
      }
      function draw() {
        if (!map) { say(); return; }
        layer.clearLayers(); shapes = [];
        polys.forEach(function (q, i) {
          var bad = crosses(q), on = i === sel;
          var s = L.polygon(q, { color: bad ? (getComputedStyle(document.body).getPropertyValue('--negative').trim() || '#e63939') : colour, weight: on ? 3 : 2, opacity: 1,
                                 fillColor: colour, fillOpacity: on ? 0.38 : 0.26, interactive: !cur.length, bubblingMouseEvents: false, className: 'tlr-am-shape' });
          s.on('click', function (ev) { L.DomEvent.stop(ev); if (cur.length) return; sel = i === sel ? -1 : i; draw(); });
          s.addTo(layer); shapes[i] = s;
        });
        if (sel >= 0 && polys[sel]) corners(polys[sel], true, function () { shapes[sel].setLatLngs(polys[sel]); say(); });
        if (cur.length) {
          var line = L.polyline(cur, { color: colour, weight: 2.5, dashArray: '6 5', interactive: false }).addTo(layer);
          corners(cur, false, function () { line.setLatLngs(cur); say(); });
        }
        mapEl.classList.toggle('is-drawing', cur.length > 0);
        say();
      }
    });
  }

  window.TLRAreaMap = { open: open, figures: figures, areaText: areaText, crosses: crosses };
})();
