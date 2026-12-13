/* The drawing on screen: the sheet from sheet.js, panned and zoomed by its viewBox, with the
   pointer turned into picks, drags and drops.

   A shape names what it belongs to in data-o (an element, a bay, a busbar, an item, the site);
   every shape of one owner lights up together on hover and selection. Dragging previews by
   moving those shapes and commits once, on release, so Undo takes a whole drag back:
     equipment   along its bay, on the plan or in the section through that bay (0.05 m steps)
     an item     anywhere on the plan (0.5 m steps)
     a bay       to another column or side of its yard (swaps with a bay already there)
     a busbar    moves its whole yard (0.5 m steps)
   A component dragged from the Components panel drops into the bay under the pointer, an item
   where it falls, a whole bay at the column under the pointer. */

import { draw, ghostSvg, effSheet } from '../sheet.js';
import { DEFS } from '../library.js';
import { findAny } from '../model.js';
import { yardSpot } from '../edit.js';

const SNAP_EL = 0.05, SNAP_IT = 0.5;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const snap = (v, s) => Math.round(v / s) * s;

export function createStage(app, host) {
  let svg = null, map = null, idx = new Map(), cam = null, sheetKey = '';
  let hov = null;

  /* ---- Camera: a centre on the paper (mm) and a zoom (screen px per paper mm) ---- */
  // The canvas edges the panels cover, in px from each side of `ref` (the drawing, or the 3D view)
  function insets(ref) {
    const r = (ref || host).getBoundingClientRect(), out = { l: 12, r: 12, t: 12, b: 40 };
    const pal = document.getElementById('sdbPalette'), side = document.getElementById('sdbSide');
    const top = parseFloat(getComputedStyle(document.getElementById('sdbApp')).getPropertyValue('--sdb-dock-top')) || 72;
    out.t = top;
    if (window.innerWidth > 767) {
      if (pal && !pal.classList.contains('is-free') && !pal.classList.contains('is-folded')) out.l = pal.getBoundingClientRect().right - r.left + 12;
      if (side && !side.classList.contains('is-free')) out.r = r.right - side.getBoundingClientRect().left + 12;
    } else if (side && !side.classList.contains('is-folded')) out.b = r.bottom - side.getBoundingClientRect().top + 8;
    return out;
  }
  function fit() {
    if (!map) return;
    const r = host.getBoundingClientRect(), i = insets();
    const w = Math.max(80, r.width - i.l - i.r), h = Math.max(80, r.height - i.t - i.b);
    const z = Math.min(w / map.SW, h / map.SH) * 0.96;
    // The centre of the free area, as a paper point
    const fx = i.l + w / 2, fy = i.t + h / 2;
    cam = { z, cx: map.SW / 2 - (fx - r.width / 2) / z, cy: map.SH / 2 - (fy - r.height / 2) / z, fitZ: z };
    applyCam();
  }
  function applyCam() {
    if (!svg || !cam) return;
    const r = host.getBoundingClientRect();
    const w = r.width / cam.z, h = r.height / cam.z;
    svg.setAttribute('viewBox', (cam.cx - w / 2) + ' ' + (cam.cy - h / 2) + ' ' + w + ' ' + h);
    status();
  }
  function zoomAt(f, sx, sy) {
    if (!cam) return;
    const r = host.getBoundingClientRect();
    if (sx == null) { const i = insets(); sx = r.left + (i.l + r.width - i.r) / 2; sy = r.top + (i.t + r.height - i.b) / 2; }
    const before = toPaper(sx, sy);
    cam.z = Math.max(cam.fitZ / 5, Math.min(cam.fitZ * 80, cam.z * f));
    const after = toPaper(sx, sy);
    cam.cx += before[0] - after[0]; cam.cy += before[1] - after[1];
    applyCam();
  }
  function toPaper(sx, sy) {
    const r = host.getBoundingClientRect();
    return [cam.cx + (sx - r.left - r.width / 2) / cam.z, cam.cy + (sy - r.top - r.height / 2) / cam.z];
  }
  function toModel(sx, sy) { const p = toPaper(sx, sy); return map.toModel(p[0], p[1]); }

  /* ---- Drawing ---- */
  function viewId() { return app.view === 'sec' ? app.sec : app.view === 'sld' ? 'sld' : 'plan'; }
  function render(opts = {}) {
    const v = viewId();
    const out = draw(app.S, app.d, v, { secBay: app.sec });
    host.innerHTML = out.svg;
    svg = host.firstElementChild;
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    const prevKind = map ? map.kind : '';
    map = out.map;
    idx = new Map();
    for (const n of svg.querySelectorAll('[data-o]')) {
      const o = n.getAttribute('data-o');
      if (!idx.has(o)) idx.set(o, []);
      idx.get(o).push(n);
    }
    const key = v + '|' + map.SW + '|' + map.SH + '|' + (v === 'plan' ? map.scale + '|' + map.rot : '');
    if (!cam || opts.fit || (key !== sheetKey && (prevKind !== map.kind || v !== 'plan' || !sheetKey.startsWith('plan')))) { sheetKey = key; fit(); }
    else { sheetKey = key; applyCam(); }
    mark();
  }
  function owners(id) {
    // What lights up for a selection: the thing, and for a yard its busbars too.
    const f = id && findAny(app.d, id);
    const ids = [id];
    if (f && f.kind === 'yard') for (const b of f.yard.buses) ids.push(b.id);
    return ids;
  }
  function mark() {
    if (!svg) return;
    for (const n of svg.querySelectorAll('.is-sel,.is-err')) n.classList.remove('is-sel', 'is-err');
    for (const c of app.checks) if (c.sev === 'error' && c.o) for (const n of idx.get(c.o) || []) n.classList.add('is-err');
    if (app.sel) for (const id of owners(app.sel)) for (const n of idx.get(id) || []) n.classList.add('is-sel');
    if (hov) setHov(hov, true);
  }
  function setHov(id, force) {
    if (hov === id && !force) return;
    if (hov) for (const n of idx.get(hov) || []) n.classList.remove('is-hov');
    hov = id;
    if (hov) for (const n of idx.get(hov) || []) n.classList.add('is-hov');
  }

  /* ---- Status line: the scale, the sheet and where the pointer is ---- */
  let lastPt = null;
  function status() {
    const el = document.getElementById('sdbStatus');
    if (!el || !map) return;
    const shn = effSheet(app.S, app.d);
    let s = map.kind === 'sld' ? 'Not to scale, on ' + shn : '1:' + map.scale + ' on ' + shn;
    if (lastPt && map.kind !== 'sld') {
      const m = map.toModel(lastPt[0], lastPt[1]);
      s += map.kind === 'plan' ? '   E ' + m[0].toFixed(2) + '  N ' + m[1].toFixed(2) + ' m' : '   x ' + m[0].toFixed(2) + '  z ' + m[1].toFixed(2) + ' m';
    }
    el.textContent = s;
  }

  /* ---- What a drag does with the thing under the pointer ---- */
  function dragPlan(o) {
    const f = findAny(app.d, o);
    if (!f) return null;
    const kind = map.kind;
    if (f.kind === 'el') {
      const rec = app.S.els[o];
      if (!rec) return null;
      let ax;
      if (kind === 'plan') ax = [Math.cos(rec.F.yaw), Math.sin(rec.F.yaw)];
      else if (kind === 'sec' && map.V.bay && map.V.bay.id === f.bay.id) ax = [1, 0];
      else return null;
      return { f, kind: 'el', ax, ids: [o], x0: f.el.x };
    }
    if (f.kind === 'item') {
      if (kind !== 'plan') return null;
      return { f, kind: 'item', ids: [o] };
    }
    if (f.kind === 'bay' && kind === 'plan' && !f.bay.inline) return { f, kind: 'bay', ids: [o, ...f.bay.eq.map(e => e.id)] };
    if ((f.kind === 'bus' || f.kind === 'yard') && kind === 'plan') {
      const y = f.yard, ids = [y.id, ...y.buses.map(b => b.id)];
      for (const b of y.bays) { ids.push(b.id); for (const e of b.eq) ids.push(e.id); }
      for (const it of app.d.items) if (it.yard === y.id && feedsOf(y, it.id)) ids.push(it.id);
      return { f, kind: 'yard', ids };
    }
    return null;
  }
  function feedsOf(y, itemId) { return y.bays.some(b => b.feeds && b.feeds.item === itemId); }

  function preview(D, dx, dy) {
    // dx, dy in paper mm
    for (const id of D.ids) for (const n of idx.get(id) || []) {
      n.setAttribute('transform', 'translate(' + dx.toFixed(3) + ' ' + dy.toFixed(3) + ')');
      n.classList.add('is-drag');
    }
  }
  function ghost(html) {
    const g = svg && svg.querySelector('.sd-overlay');
    if (g) g.innerHTML = html || '';
  }

  // The model move a drag stands for, from the pointer's paper delta.
  function dragDelta(D, p0, p1) {
    const k = map.k, [mdx, mdy] = map.dModel(p1[0] - p0[0], p1[1] - p0[1]);
    if (D.kind === 'el') {
      let t = mdx * D.ax[0] + mdy * D.ax[1];
      t = snap(t, SNAP_EL);
      const [px, py] = map.dPaper(D.ax[0] * t, D.ax[1] * t);
      return { t, px, py, label: 'x = ' + (D.x0 + t).toFixed(2) + ' m' };
    }
    if (D.kind === 'item' || D.kind === 'yard') {
      const tx = snap(mdx, SNAP_IT), ty = snap(mdy, SNAP_IT);
      const [qx, qy] = map.dPaper(tx, ty);
      return { tx, ty, px: qx, py: qy, label: (tx >= 0 ? '+' : '') + tx.toFixed(1) + ', ' + (ty >= 0 ? '+' : '') + ty.toFixed(1) + ' m' };
    }
    if (D.kind === 'bay') {
      const m = map.toModel(p1[0], p1[1]);
      const spot = yardSpot(D.f.yard, m[0], m[1]);
      return { spot, px: p1[0] - p0[0], py: p1[1] - p0[1], label: 'Column ' + (spot.col + 1) + (spot.side > 0 ? ', front' : ', back') };
    }
    return null;
  }

  function commitDrag(D, r) {
    if (D.kind === 'el') {
      if (!r.t) return;
      app.commit('Move ' + (D.f.el.desig || 'equipment'), d => { const f = findAny(d, D.f.el.id); if (f) f.el.x = Math.round((f.el.x + r.t) * 100) / 100; });
    } else if (D.kind === 'item') {
      if (!r.tx && !r.ty) return;
      app.commit('Move ' + (D.f.item.desig || 'item'), d => { const it = d.items.find(i => i.id === D.f.item.id); if (it) { it.x = Math.round((it.x + r.tx) * 100) / 100; it.y = Math.round((it.y + r.ty) * 100) / 100; } });
    } else if (D.kind === 'yard') {
      if (!r.tx && !r.ty) return;
      app.commit('Move ' + D.f.yard.name, d => {
        const y = d.yards.find(v => v.id === D.f.yard.id);
        if (!y) return;
        y.x = Math.round((y.x + r.tx) * 100) / 100; y.y = Math.round((y.y + r.ty) * 100) / 100;
        // Its transformers go with it
        for (const it of d.items) if (it.yard === y.id && feedsOf(y, it.id)) { it.x = Math.round((it.x + r.tx) * 100) / 100; it.y = Math.round((it.y + r.ty) * 100) / 100; }
      });
    } else if (D.kind === 'bay') {
      const { col, side } = r.spot;
      if (col !== D.f.bay.col || side !== D.f.bay.side) app.moveBay(D.f.bay.id, col, side);
    }
  }

  /* ---- Pointer ---- */
  const pts = new Map();
  let gest = null;
  host.addEventListener('pointerdown', e => {
    if (!map) return;
    host.focus({ preventScroll: true });
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) {   // pinch
      const [a, b] = [...pts.values()];
      gest = { kind: 'pinch', d0: Math.hypot(a[0] - b[0], a[1] - b[1]), z0: cam.z, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      return;
    }
    if (e.button !== 0 && e.button !== 1) return;
    const t = e.target.closest && e.target.closest('[data-o]');
    const o = t && e.button === 0 && !e.shiftKey ? t.getAttribute('data-o') : null;
    gest = { kind: 'press', o, sx: e.clientX, sy: e.clientY, p0: toPaper(e.clientX, e.clientY), cx: cam.cx, cy: cam.cy, moved: false, pan: !o || e.button === 1 };
    host.setPointerCapture(e.pointerId);
  });
  host.addEventListener('pointermove', e => {
    if (!map) return;
    lastPt = toPaper(e.clientX, e.clientY);
    if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (gest && gest.kind === 'pinch' && pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const dd = Math.hypot(a[0] - b[0], a[1] - b[1]);
      zoomAt(gest.z0 * dd / gest.d0 / cam.z, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      return;
    }
    if (!gest) {
      const t = e.target.closest && e.target.closest('[data-o]');
      setHov(t ? t.getAttribute('data-o') : null);
      status();
      return;
    }
    const dx = e.clientX - gest.sx, dy = e.clientY - gest.sy;
    if (!gest.moved && Math.hypot(dx, dy) < 4) return;
    if (!gest.moved) {
      gest.moved = true;
      if (!gest.pan) {
        gest.D = dragPlan(gest.o);
        if (!gest.D) gest.pan = true;
        else { host.classList.add('is-dragging'); setHov(null); if (app.sel !== gest.o) app.select(gest.o, { quiet: true }); }
      }
      if (gest.pan) host.classList.add('is-panning');
    }
    if (gest.pan) {
      cam.cx = gest.cx - dx / cam.z; cam.cy = gest.cy - dy / cam.z;
      applyCam();
      return;
    }
    const r = dragDelta(gest.D, gest.p0, toPaper(e.clientX, e.clientY));
    gest.r = r;
    preview(gest.D, r.px, r.py);
    let g = '';
    if (r.label) {
      const p = toPaper(e.clientX, e.clientY);
      g += '<text class="sd-ghost-t" x="' + (p[0] + 4 / cam.z * 4).toFixed(2) + '" y="' + (p[1] - 4 / cam.z * 4).toFixed(2) + '" style="font-size:' + (12 / cam.z).toFixed(3) + 'px">' + r.label + '</text>';
    }
    if (gest.D.kind === 'bay' && r.spot) g += bayGhost(gest.D, r.spot);
    ghost(g);
    status();
  });
  function bayGhost(D, spot) {
    const yi = app.S.yards.find(v => v.id === D.f.yard.id);
    const bi = app.S.bays.find(b => b.id === D.f.bay.id);
    if (!yi || !bi) return '';
    const c = yi.c, y = D.f.yard, r = y.rot * Math.PI / 180;
    // The strip the bay would take: its own strip, moved to the new column and side
    const L = Math.max(...bi.strip.map(p => Math.hypot(p[0] - bi.F.origin[0], p[1] - bi.F.origin[1])));
    const u0 = spot.col * c.W, u1 = u0 + c.W, s0 = 0, s1 = spot.side * Math.min(L, 120);
    const W = (u, s) => [y.x + u * Math.cos(r) - s * Math.sin(r), y.y + u * Math.sin(r) + s * Math.cos(r)];
    const P = p => { const q = map.toPaper(p[0], p[1]); return q[0].toFixed(2) + ',' + q[1].toFixed(2); };
    const poly = [W(u0, s0), W(u1, s0), W(u1, s1), W(u0, s1)].map(P).join(' ');
    const bad = y.bays.some(b => b.inline && spot.col >= b.col && spot.col < b.col + (b.span || 1));
    return '<polygon class="sd-ghost' + (bad ? ' sd-ghost-bad' : '') + '" points="' + poly + '"/>';
  }
  function endPointer(e) {
    pts.delete(e.pointerId);
    if (!gest) return;
    if (gest.kind === 'pinch') { if (pts.size === 0) gest = null; return; }
    const G = gest; gest = null;
    host.classList.remove('is-panning', 'is-dragging');
    if (e.type === 'pointercancel') { if (G.D) render(); return; }
    if (!G.moved) {
      // A click: select what is under it, or nothing
      app.select(G.o || null);
      return;
    }
    if (G.D && G.r) { ghost(''); commitDrag(G.D, G.r); render(); }
  }
  host.addEventListener('pointerup', endPointer);
  host.addEventListener('pointercancel', endPointer);
  host.addEventListener('pointerleave', () => { if (!gest) { setHov(null); lastPt = null; status(); } });
  host.addEventListener('wheel', e => {
    if (!cam) return;
    e.preventDefault();
    if (e.ctrlKey || !e.shiftKey && Math.abs(e.deltaX) < 1) zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY);
    else { cam.cx += e.deltaX / cam.z; cam.cy += e.deltaY / cam.z; applyCam(); }
  }, { passive: false });
  host.addEventListener('dblclick', e => {
    // The pointer is captured by the stage, so the event's target is the stage: look under it
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const t = under && under.closest && host.contains(under) ? under.closest('[data-o]') : null;
    if (!t) { fit(); return; }
    // Double-click a switch (breaker, disconnector, earthing switch) in any drawing: it opens or
    // closes, and every view follows
    if (app.toggleSwitch(t.getAttribute('data-o'))) return;
    // Double-click a bay's other equipment in the plan or the single line diagram: its section
    const f = findAny(app.d, t.getAttribute('data-o'));
    const bay = f && (f.kind === 'el' || f.kind === 'bay') ? f.bay : null;
    if (bay && (map.kind === 'plan' || map.kind === 'sld')) app.showSection('sec:' + bay.id);
  });
  host.addEventListener('keydown', e => {
    if (!cam) return;
    const step = 60 / cam.z;
    if (e.key === '+' || e.key === '=') { zoomAt(1.25); e.preventDefault(); }
    else if (e.key === '-' || e.key === '_') { zoomAt(0.8); e.preventDefault(); }
    else if (e.key === '0') { fit(); e.preventDefault(); }
    else if (!app.sel && e.key.startsWith('Arrow')) {
      if (e.key === 'ArrowLeft') cam.cx -= step; if (e.key === 'ArrowRight') cam.cx += step;
      if (e.key === 'ArrowUp') cam.cy -= step; if (e.key === 'ArrowDown') cam.cy += step;
      applyCam(); e.preventDefault();
    }
  });

  /* ---- Drop from the Components panel ----
     While a part is dragged over the drawing, what it would make is drawn where it would land:
     the equipment in its bay at the place it takes (and what it pushes along, fainter), a bay at
     its column, plant at the pointer. The bay or switchyard it goes into lights up, and a line
     by the pointer says where it goes, or why it cannot go there. */
  const DT = PART_MIME;
  let dropRaf = 0, dropEv = null, dropKey = '', dropRes = null, dropLit = [];
  function dropSpot(x, y) {
    const m = toModel(x, y);
    const under = document.elementFromPoint(x, y);
    const t = under && under.closest && host.contains(under) ? under.closest('[data-o]') : null;
    return { m, o: t ? t.getAttribute('data-o') : null, kind: map.kind, secBay: map.V && map.V.bay ? map.V.bay.id : null };
  }
  function light(ids) {
    for (const n of dropLit) n.classList.remove('is-target');
    dropLit = [];
    for (const id of ids) for (const n of idx.get(id) || []) { n.classList.add('is-target'); dropLit.push(n); }
  }
  function showDrop() {
    dropRaf = 0;
    const e = dropEv, part = dragging.part;
    if (!e || !part || !map) return;
    const at = dropSpot(e.x, e.y);
    const key = JSON.stringify([part, at.o, Math.round(at.m[0] / SNAP_EL), Math.round(at.m[1] / SNAP_EL), map.kind]);
    if (key !== dropKey) { dropKey = key; dropRes = app.previewDrop(part, at); }
    const r = dropRes, p = toPaper(e.x, e.y), fs = 12 / cam.z;
    let g = '';
    if (r.warn) light([]);
    else {
      light(r.target ? owners(r.target) : []);
      g += ghostSvg(r.S, map, r.ids, r.moved);
    }
    const msg = r.warn || r.text;
    if (msg) {
      // Right of the pointer, or left of it where a panel would cover it
      const hr = host.getBoundingClientRect(), left = e.x + 18 + msg.length * 6.6 > hr.right - insets().r + 12;
      g += '<text class="sd-ghost-t' + (r.warn ? ' sd-ghost-tbad' : '') + '" x="' + (p[0] + (left ? -1 : 1) * fs * 1.4).toFixed(2) + '" y="' + (p[1] - fs * 1.2).toFixed(2) + '" text-anchor="' + (left ? 'end' : 'start') + '" style="font-size:' + fs.toFixed(3) + 'px;stroke-width:' + (fs * 0.28).toFixed(3) + 'px">' + esc(msg) + '</text>';
    }
    ghost(g);
  }
  function endDrop() {
    if (dropRaf) cancelAnimationFrame(dropRaf);
    dropRaf = 0; dropEv = null; dropKey = ''; dropRes = null;
    host.classList.remove('is-drop');
    light([]); ghost('');
  }
  host.addEventListener('dragover', e => {
    if (!map || ![...e.dataTransfer.types].includes(DT)) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    host.classList.add('is-drop');
    dropEv = { x: e.clientX, y: e.clientY };
    if (!dropRaf) dropRaf = requestAnimationFrame(showDrop);
  });
  host.addEventListener('dragleave', e => { if (!e.relatedTarget || !host.contains(e.relatedTarget)) endDrop(); });
  window.addEventListener('dragend', endDrop);
  host.addEventListener('drop', e => {
    endDrop();
    if (!map) return;
    let part;
    try { part = JSON.parse(e.dataTransfer.getData(DT)); } catch (_) { return; }
    if (!part) return;
    e.preventDefault();
    app.dropPart(part, dropSpot(e.clientX, e.clientY));
  });

  window.addEventListener('resize', () => { if (cam) applyCam(); });

  return {
    render, fit, mark, insets,
    zoom: f => zoomAt(f),
    get map() { return map; },
    // A bay's local x at a model point on the plan (for a drop into a bay)
    bayX(bayId, m) {
      const b = app.S.bays.find(v => v.id === bayId);
      if (!b) return null;
      if (map.kind === 'sec') return m[0];
      if (map.kind === 'sld') return null;
      return (m[0] - b.F.origin[0]) * Math.cos(b.F.yaw) + (m[1] - b.F.origin[1]) * Math.sin(b.F.yaw);
    },
    svgString: () => svg ? svg.outerHTML : '',
  };
}

export const PART_MIME = 'application/x-sd-part';
// The part a drag from the Components panel carries: a drag's data cannot be read until the drop
export const dragging = { part: null };
export function partLabel(type) { const d = DEFS[type]; return d ? d.short || d.name : type; }
