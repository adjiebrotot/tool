/* The plot on a map: the reader finds the place on OpenStreetMap and draws the land's corners,
   or clicks inside a plot that is already mapped (a substation, a field, a parcel of land use) to
   take its outline. Then, for the Quick Builder, the side the road comes in from.

   Leaflet (1.9.4, from cdnjs, as the Transmission Line Router loads it) is fetched the first
   time the dialog opens, so the tool itself loads nothing extra. Tiles from tile.openstreetmap.org
   with its attribution; place search by Photon, which ranks a place near the map's middle first;
   mapped outlines by Overpass (is_in at the click, then the smallest closed way round it).

   openPlotMap({ ll, access, name, title, askAccess }) resolves with { ll: [[lat, lon], ...]
   anticlockwise, access: the side the road comes in from (from corner i to corner i + 1) or -1,
   name }, or null when it is closed without one. */

import { area, perimeter, selfCross, simplify, llToXY, xyToLL } from '../plot.js';
import { h } from './fields.js';

const LEAFLET = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
const PHOTON = 'https://photon.komoot.io/api/';
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const MAX_CORNERS = 120;

let leafletP = null;
function loadLeaflet() {
  if (window.L && window.L.map) return Promise.resolve(window.L);
  if (leafletP) return leafletP;
  leafletP = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = LEAFLET + 'leaflet.min.css';
    document.head.appendChild(css);
    const s = document.createElement('script');
    s.src = LEAFLET + 'leaflet.min.js';
    s.onload = () => resolve(window.L);
    s.onerror = () => { leafletP = null; reject(new Error('The map could not load.')); };
    document.head.appendChild(s);
  });
  return leafletP;
}

// Metres round a point, for the figures and the checks: the outline in a local plane
const local = ll => (ll.length ? llToXY(ll, { lat: ll[0][0], lon: ll[0][1], a: 0 }) : []);
export function plotFigures(ll) {
  const pg = local(ll);
  return { pg, A: Math.abs(area(pg)), L: perimeter(pg), cross: pg.length > 3 && selfCross(pg) };
}
// The outline anticlockwise (on the ground: east right, north up), and the access side with it
function anticlockwise(ll, access) {
  if (ll.length < 3 || area(local(ll)) >= 0) return { ll, access };
  const n = ll.length, out = ll.slice().reverse();
  // Side i (corner i to i + 1) becomes side n - 2 - i of the reversed outline
  return { ll: out, access: access >= 0 ? ((n - 2 - access) % n + n) % n : -1 };
}
// A latitude and longitude typed or pasted: "-6.2, 106.8" or "-6.2 106.8"
function parseLL(s) {
  const m = String(s).trim().match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const a = +m[1], b = +m[2];
  return Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : null;
}

export function openPlotMap(opts = {}) {
  return new Promise(resolve => {
    let L = null, map = null, done = false;
    let pts = (opts.ll || []).map(p => [+p[0], +p[1]]);
    let closed = pts.length >= 3, access = opts.access >= 0 ? opts.access : -1, mode = 'draw', name = opts.name || '';
    const askAccess = opts.askAccess !== false;
    const lastFocus = document.activeElement;

    // ---- The dialog
    const msg = h('p', { class: 'sdb-pm-msg', role: 'status', 'aria-live': 'polite' });
    const fig = h('span', { class: 'sdb-pm-fig' });
    const input = h('input', { type: 'search', class: 'sdb-pm-q', placeholder: 'Find a place, or paste a latitude, longitude', 'aria-label': 'Find a place', autocomplete: 'off' });
    const list = h('ul', { class: 'sdb-pm-list', role: 'listbox', hidden: '' });
    const bDraw = h('button', { type: 'button', class: 'btn-secondary is-on', text: 'Draw corners', onclick: () => setMode('draw') });
    const bPick = h('button', { type: 'button', class: 'btn-secondary', text: 'Take a mapped outline', title: 'Click inside a plot that is already on OpenStreetMap', onclick: () => setMode('pick') });
    const bRoad = askAccess ? h('button', { type: 'button', class: 'btn-secondary', text: 'Road side', title: 'Click the side of the plot the road comes in from', onclick: () => setMode('access') }) : null;
    const bUndo = h('button', { type: 'button', class: 'btn-secondary', text: 'Undo corner', onclick: undo });
    const bClear = h('button', { type: 'button', class: 'btn-secondary', text: 'Clear', onclick: () => { pts = []; closed = false; access = -1; setMode('draw'); draw(); } });
    const bOk = h('button', { type: 'button', class: 'btn-primary', text: opts.okText || 'Use this plot', onclick: finish });
    const mapEl = h('div', { class: 'sdb-pm-map' });
    const dlg = h('div', { class: 'sdb-dlg sdb-pm', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sdbPmTitle', tabindex: '-1' },
      h('div', { class: 'sdb-dlg-head' },
        h('h2', { id: 'sdbPmTitle', text: opts.title || 'Draw the plot on the map' }),
        h('button', { type: 'button', class: 'btn-bare sdb-dlg-close', title: 'Close', 'aria-label': 'Close', html: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>', onclick: () => close(null) })),
      h('div', { class: 'sdb-pm-bar' },
        h('div', { class: 'sdb-pm-search' }, input, list),
        h('div', { class: 'sdb-pm-tools' }, bDraw, bPick, bRoad, bUndo, bClear)),
      mapEl,
      h('div', { class: 'sdb-pm-foot' }, h('div', { class: 'sdb-pm-say' }, msg, fig),
        h('button', { type: 'button', class: 'btn-secondary', text: 'Cancel', onclick: () => close(null) }), bOk));
    const ov = h('div', { class: 'sdb-overlay sdb-pm-ov' }, dlg);
    document.body.appendChild(ov);
    document.body.classList.add('sdb-modal-open');
    dlg.focus();
    ov.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); if (!list.hidden) hideList(); else close(null); return; }
      if (e.key === 'Tab') {
        const f = [...dlg.querySelectorAll('button, input, [tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent);
        if (!f.length) return;
        const a = f[0], b = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); }
        else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
      }
    });
    ov.addEventListener('click', e => { if (e.target === ov) close(null); });

    function close(res) {
      if (done) return;
      done = true;
      if (map) map.remove();
      ov.remove();
      if (!document.querySelector('.sdb-overlay:not([hidden])')) document.body.classList.remove('sdb-modal-open');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
      resolve(res);
    }
    function finish() {
      const F = plotFigures(pts);
      if (!closed || pts.length < 3 || F.cross || F.A < 100) return;
      const r = anticlockwise(pts, access);
      close({ ll: r.ll.map(p => [+p[0].toFixed(7), +p[1].toFixed(7)]), access: r.access, name });
    }
    function undo() {
      if (closed && pts.length >= 3) { closed = false; access = -1; }
      else pts.pop();
      draw();
    }
    function setMode(m) {
      mode = m;
      for (const [b, k] of [[bDraw, 'draw'], [bPick, 'pick'], [bRoad, 'access']]) if (b) { b.classList.toggle('is-on', mode === k); b.setAttribute('aria-pressed', String(mode === k)); }
      if (mapEl) mapEl.dataset.mode = mode;
      say();
    }
    function say(text) {
      const F = plotFigures(pts);
      const n = pts.length;
      msg.classList.toggle('is-bad', !!(closed && (F.cross || F.A < 100)));
      if (text) msg.textContent = text;
      else if (mode === 'pick') msg.textContent = 'Click inside a plot that is mapped on OpenStreetMap (a substation, a field, an industrial lot) to take its outline.';
      else if (mode === 'access') msg.textContent = closed ? 'Click the side of the plot the road comes in from. The entrance and the gate go there.' : 'Close the outline first, then click the side the road comes in from.';
      else if (closed && F.cross) msg.textContent = 'Its sides cross: drag a corner until they do not.';
      else if (closed && F.A < 100) msg.textContent = 'That is too small for a substation.';
      else if (closed) msg.textContent = 'Drag a corner to move it, drag a small dot to add one, double-click a corner to take it out.' + (askAccess ? (access >= 0 ? ' The road comes in on side ' + (access + 1) + '.' : ' Then pick the road side, or leave it and the builder picks one.') : '');
      else if (n === 0) msg.textContent = 'Find the place, then click the map at each corner of the plot. Or take an outline already on the map.';
      else if (n < 3) msg.textContent = 'Click the next corner.';
      else msg.textContent = 'Click the next corner, or the first one again to close the outline.';
      fig.textContent = n >= 3 ? n + ' corners, ' + Math.round(F.A).toLocaleString('en') + ' m² (' + (F.A / 1e4).toFixed(2) + ' ha), ' + Math.round(F.L) + ' m round' : '';
      bOk.disabled = !(closed && n >= 3 && !F.cross && F.A >= 100);
      bUndo.disabled = !n;
      bClear.disabled = !n;
    }

    // ---- Place search (Photon), suggestions under the field
    let sTimer = 0, sCtl = null, shown = [], at = -1;
    function hideList() { list.hidden = true; list.innerHTML = ''; shown = []; at = -1; }
    function showList(items) {
      shown = items; at = -1; list.innerHTML = '';
      items.forEach((x, i) => {
        const li = h('li', { role: 'option', class: 'sdb-pm-opt', onmousedown: e => { e.preventDefault(); go(x); } }, h('b', { text: x.main }), h('span', { text: x.sub }));
        li.dataset.i = i;
        list.appendChild(li);
      });
      list.hidden = !items.length;
    }
    function search(q) {
      const c = map ? map.getCenter() : null;
      let url = PHOTON + '?limit=6&lang=en&q=' + encodeURIComponent(q);
      if (c) url += '&lat=' + c.lat.toFixed(4) + '&lon=' + c.lng.toFixed(4) + '&location_bias_scale=0.3';
      if (sCtl) sCtl.abort();
      sCtl = window.AbortController ? new AbortController() : null;
      return fetch(url, { signal: sCtl && sCtl.signal }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(fc => (fc.features || []).map(f => {
        const p = f.properties || {}, g = f.geometry.coordinates;
        const where = [p.city || p.county, p.state, p.country].filter((x, i, a) => x && x !== p.name && a.indexOf(x) === i);
        return { lat: +g[1], lon: +g[0], main: p.name || where[0] || 'Place', sub: where.join(', '), ext: p.extent };
      }));
    }
    function go(x) {
      hideList();
      input.value = x.main + (x.sub ? ', ' + x.sub : '');
      if (!name) name = x.main;
      if (!map) return;
      if (x.ext && x.ext.length === 4) map.fitBounds([[x.ext[1], x.ext[0]], [x.ext[3], x.ext[2]]], { maxZoom: 18 });
      else map.setView([x.lat, x.lon], 17);
    }
    input.addEventListener('input', () => {
      clearTimeout(sTimer);
      const q = input.value.trim();
      if (q.length < 2 || parseLL(q)) { hideList(); return; }
      sTimer = setTimeout(() => search(q).then(showList, e => { if (!e || e.name !== 'AbortError') hideList(); }), 250);
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!shown.length) return;
        e.preventDefault();
        at = (at + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length;
        [...list.children].forEach((li, i) => li.classList.toggle('is-at', i === at));
        return;
      }
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const q = input.value.trim(), c = parseLL(q);
      if (c) { hideList(); if (map) map.setView(c, 17); return; }
      if (shown.length) { go(shown[Math.max(0, at)]); return; }
      if (q.length >= 2) { say('Searching OpenStreetMap…'); search(q).then(r => { if (r.length) go(r[0]); else say('No place found for that. Try a town or a road nearby.'); }, () => say('Place search did not answer. Paste a latitude and longitude instead.')); }
    });
    input.addEventListener('blur', () => setTimeout(hideList, 150));

    // ---- The map
    let layer = null, shapeLayer = null;
    say('Loading the map…');
    loadLeaflet().then(Lf => {
      if (done) return;
      L = Lf;
      map = L.map(mapEl, { zoomControl: true, doubleClickZoom: false, worldCopyJump: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
      }).addTo(map);
      map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      if (pts.length >= 3) map.fitBounds(pts, { padding: [40, 40], maxZoom: 18 });
      else if (opts.center) map.setView(opts.center, 17);
      else map.setView([0, 115], 3);
      layer = L.layerGroup().addTo(map);
      map.on('click', onClick);
      map.on('dblclick', e => { if (mode === 'draw' && !closed && pts.length >= 3) { L.DomEvent.stop(e); closed = true; draw(); } });
      setMode(closed && askAccess && access < 0 && opts.askAccessFirst ? 'access' : 'draw');
      draw();
      setTimeout(() => map.invalidateSize(), 50);
      if (!pts.length) input.focus();
    }, err => say(err.message + ' Check the connection and open it again.'));

    const px = ll => map.latLngToContainerPoint(L.latLng(ll[0], ll[1]));
    function sideNear(e, tol) {
      let best = -1, bd = tol;
      for (let i = 0; i < pts.length; i++) {
        const a = px(pts[i]), b = px(pts[(i + 1) % pts.length]), p = e.containerPoint;
        const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
        const d = Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    }
    function onClick(e) {
      const ll = [e.latlng.lat, e.latlng.lng];
      if (mode === 'pick') { pickOutline(ll); return; }
      if (mode === 'access') {
        if (!closed) return;
        const i = sideNear(e, 30);
        if (i >= 0) { access = i; setMode('draw'); draw(); }
        return;
      }
      if (closed) return;
      if (pts.length >= 3) { const a = px(pts[0]); if (Math.hypot(a.x - e.containerPoint.x, a.y - e.containerPoint.y) < 12) { closed = true; draw(); return; } }
      if (pts.length >= MAX_CORNERS) return;
      pts.push(ll);
      draw();
    }
    // A plot already mapped: the smallest closed way that holds the click, simplified to 0.3 m
    function pickOutline(ll) {
      say('Asking OpenStreetMap what is mapped there…');
      const q = '[out:json][timeout:25];is_in(' + ll[0].toFixed(7) + ',' + ll[1].toFixed(7) + ')->.a;way(pivot.a);out geom;way(around:5,' + ll[0].toFixed(7) + ',' + ll[1].toFixed(7) + ')[power=substation];out geom;';
      const ask = k => fetch(OVERPASS[k], { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
        .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
        .catch(err => (k + 1 < OVERPASS.length ? ask(k + 1) : Promise.reject(err)));
      ask(0).then(js => {
        let best = null;
        for (const w of js.elements || []) {
          const g = (w.geometry || []).map(p => [p.lat, p.lon]);
          if (g.length < 4 || g[0][0] !== g[g.length - 1][0] || g[0][1] !== g[g.length - 1][1]) continue;
          g.pop();
          const F = plotFigures(g);
          if (F.A < 100 || F.A > 5e6) continue;
          if (!insideLL(ll, g)) continue;
          if (!best || F.A < best.A) best = { g, A: F.A, tags: w.tags || {} };
        }
        if (!best) { say('Nothing closed is mapped round that point. Draw the corners instead.'); return; }
        // Simplified in metres, back to latitude and longitude
        const o = { lat: best.g[0][0], lon: best.g[0][1], a: 0 };
        let pg = simplify(llToXY(best.g, o), 0.3);
        if (pg.length > MAX_CORNERS) pg = simplify(pg, 1.5);
        pts = xyToLL(pg, o); closed = true; access = -1;
        if (best.tags.name && !name) name = best.tags.name;
        setMode('draw'); draw();
        say('Took the outline of ' + (best.tags.name || describeTags(best.tags)) + ', ' + pts.length + ' corners. Drag a corner to change it.');
      }, () => say('OpenStreetMap did not answer. Draw the corners instead, or try again in a moment.'));
    }
    function describeTags(t) {
      if (t.power === 'substation') return 'a mapped substation';
      if (t.landuse) return 'an area of ' + t.landuse.replace(/_/g, ' ') + ' land';
      return 'a mapped area';
    }
    function insideLL(p, g) {
      let c = false;
      for (let i = 0, j = g.length - 1; i < g.length; j = i++) {
        const a = g[i], b = g[j];
        if ((a[0] > p[0]) !== (b[0] > p[0]) && p[1] < (b[1] - a[1]) * (p[0] - a[0]) / (b[0] - a[0]) + a[1]) c = !c;
      }
      return c;
    }

    // Draw the outline, its corners (drag, double-click to take out), the dots mid-side (drag to
    // add a corner) and the road side
    function draw() {
      if (!map || !layer) { say(); return; }
      layer.clearLayers();
      shapeLayer = null;
      const n = pts.length;
      if (n >= 2) {
        shapeLayer = closed ? L.polygon(pts, { className: 'sdb-pm-shape', weight: 2.5 }) : L.polyline(pts, { className: 'sdb-pm-shape', weight: 2.5, dashArray: '6 5' });
        shapeLayer.addTo(layer);
      }
      if (closed && access >= 0 && n >= 3) L.polyline([pts[access], pts[(access + 1) % n]], { className: 'sdb-pm-road', weight: 7, interactive: false }).addTo(layer);
      const icon = (cls, s) => L.divIcon({ className: cls, iconSize: [s, s] });
      pts.forEach((p, i) => {
        const m = L.marker(p, { icon: icon('sdb-pm-corner' + (i === 0 && !closed ? ' is-first' : ''), 14), draggable: true, keyboard: false, title: 'Corner ' + (i + 1) });
        m.on('drag', ev => { const q = ev.target.getLatLng(); pts[i] = [q.lat, q.lng]; redrawShape(); });
        m.on('dragend', () => draw());
        m.on('dblclick contextmenu', ev => { L.DomEvent.stop(ev); if (pts.length > 3 || !closed) { pts.splice(i, 1); if (access >= pts.length) access = -1; if (pts.length < 3) closed = false; draw(); } });
        m.on('click', ev => { if (i === 0 && !closed && pts.length >= 3 && mode === 'draw') { L.DomEvent.stop(ev); closed = true; draw(); } });
        m.addTo(layer);
      });
      if (closed) pts.forEach((p, i) => {
        const q = pts[(i + 1) % n], mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        const m = L.marker(mid, { icon: icon('sdb-pm-mid', 10), draggable: true, keyboard: false, title: 'Drag to add a corner' });
        let k = -1;
        m.on('dragstart', () => { pts.splice(i + 1, 0, mid); k = i + 1; if (access > i) access++; else if (access === i) access = -1; });
        m.on('drag', ev => { const q2 = ev.target.getLatLng(); if (k >= 0) { pts[k] = [q2.lat, q2.lng]; redrawShape(); } });
        m.on('dragend', () => draw());
        m.addTo(layer);
      });
      say();
    }
    function redrawShape() {
      if (shapeLayer) shapeLayer.setLatLngs(pts);
      say();
    }
  });
}
