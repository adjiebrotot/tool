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
   where it falls, a whole bay at the column under the pointer.

   The single line diagram is edited the way a diagramming tool is (sldedit.js): a part dropped on
   it goes where it falls in the circuit, a bay dragged sideways or a symbol dragged along its bay
   takes its new place in the order, and a drag from a port (the free end of a bay, or a winding
   nothing feeds yet) draws a wire to what it connects to.

   Roads and cable trenches are drawn, not dropped (net.js): with the tool on, a click or a drag
   from point to point lays a piece, and the next starts where it ended until Esc, a right-click
   or a click on the same point. A point snaps to the end of another piece, then onto one's
   centre line (a branch), else to a 15° bearing and a half metre length from the last point (Alt
   draws freely). A selected piece shows a handle at each end, which moves every end that meets
   there, and one in the middle, which bends it in two.

   Selected plant shows the handles its component offers (grips.js): on the plan a box with a
   handle on each edge and corner it can stretch and a round one to turn it, in an elevation one
   on top for its height. A drag previews the item as it would be and commits on release. The gate
   drags along the fence, round a corner onto the next side. */

import { draw, viewsOf, warmView, ghostSvg, sldGhost, effSheet, elevOrigin } from '../sheet.js';
import { styleOf, scaleText, sheetLabel } from '../drawstyle.js';
import { layoutItem, layoutRoutes } from '../layout.js';
import * as GR from '../grips.js';
import { DEFS } from '../library.js';
import { findAny, feedsItem, enText, allBays, isFree, deg360 } from '../model.js';
import { pinOf } from '../pins.js';
import { isOpen } from '../findings.js';
import { isIndoor } from '../indoor.js';
import { yardSpot, midYard } from '../edit.js';
import { midFree, moveFree } from '../standalone.js';
import * as NET from '../net.js';
import * as OL from '../outline.js';
import { memberOf } from '../group.js';
import { wallAt } from '../cableway.js';
import { createDraft } from './draft.js';
import { createWiring } from './wiring.js';
import { treeOf, joinTree, readyPatch, settle } from './patch.js';

const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const snap = (v, s) => Math.round(v / s) * s;

export function createStage(app, host) {
  let svg = null, map = null, idx = new Map(), cam = null, sheetKey = '', lastSvg = '';
  // Input updates the paper camera immediately. Paint the latest viewBox once per
  // frame, so even the last wheel step gets a native-resolution vector drawing.
  let camFrame = 0, drawnZoom = 0;
  let hov = null, drawnRev = -1, drawnView = '', drawnRs = false, drawnSec = '', tree = null;
  // The sheets left a moment ago, as they were: going back to one puts it back, and draws only what changed since
  const left = new Map(), KEEP = 4;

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
  function fit(rendering = false) {
    if (!map || host.hidden) return;
    const r = host.getBoundingClientRect(), i = insets();
    const w = Math.max(80, r.width - i.l - i.r), h = Math.max(80, r.height - i.t - i.b);
    const z = Math.min(w / map.SW, h / map.SH) * 0.96;
    // The centre of the free area, as a paper point
    const fx = i.l + w / 2, fy = i.t + h / 2;
    cam = { z, cx: map.SW / 2 - (fx - r.width / 2) / z, cy: map.SH / 2 - (fy - r.height / 2) / z, fitZ: z };
    commitCam(rendering, r);
  }
  function applyCam() {
    if (!camFrame) camFrame = requestAnimationFrame(() => commitCam());
  }
  function commitCam(rendering = false, r = host.getBoundingClientRect()) {
    if (camFrame) cancelAnimationFrame(camFrame);
    camFrame = 0;
    if (!svg || !cam || !r.width || !r.height) return;
    const w = r.width / cam.z, h = r.height / cam.z;
    const box = [cam.cx - w / 2, cam.cy - h / 2, w, h].join(' ');
    if (svg.getAttribute('viewBox') !== box) svg.setAttribute('viewBox', box);
    status();
    // A pan moves the handles with the sheet. Only zoom changes their paper size.
    if (!rendering && drawnZoom !== cam.z) {
      if (app.sel) drawHandles();
      if (route) drawRoute();
      if (draft.on) draft.redraw();
      if (wiring.on) wiring.draw();
      drawPorts();
    }
    drawnZoom = cam.z;
  }
  function zoomAt(f, sx, sy) {
    if (!cam) return;
    const r = host.getBoundingClientRect();
    if (sx == null) { const i = insets(); sx = r.left + (i.l + r.width - i.r) / 2; sy = r.top + (i.t + r.height - i.b) / 2; }
    const before = toPaper(sx, sy, r);
    cam.z = Math.max(cam.fitZ / 5, Math.min(cam.fitZ * 80, cam.z * f));
    const after = toPaper(sx, sy, r);
    cam.cx += before[0] - after[0]; cam.cy += before[1] - after[1];
    applyCam();
  }
  function toPaper(sx, sy, r = host.getBoundingClientRect()) {
    return [cam.cx + (sx - r.left - r.width / 2) / cam.z, cam.cy + (sy - r.top - r.height / 2) / cam.z];
  }
  function toModel(sx, sy) { const p = toPaper(sx, sy); return map.toModel(p[0], p[1]); }

  /* ---- Drawing ---- */
  function viewId() { return app.view === 'sec' ? app.sec : app.view === 'sld' ? 'sld' : 'plan'; }
  // (held while a change is made whose drawing comes in another view: app.js make)
  let held = false;
  function render(opts = {}) {
    if (held) return;
    const v = viewId();
    if (draft.on && !draft.can(draft.tool.k, v)) draft.stop();
    if (wiring.on && v !== wiring.view) wiring.stop();
    const prevKind = map ? map.kind : '', turned = v !== drawnView && turnTo(v);
    // Returning from 3D or another sheet often needs only the new selection and camera.
    const reuse = current(v) && !opts.force && !svg.querySelector('.is-drag');
    if (reuse) {
      if (opts.fit || turned) { sheetKey = keyOf(v); fit(true); } else commitCam(true);
      mark();
      drawPorts();
      if (route) drawRoute();
      if (wiring.on) wiring.draw();
      return;
    }
    // (the rolling sphere over the sheet while its switch is on, never on the single line diagram)
    const P = prep && prep.S === app.S && prep.v === v && prep.sec === app.sec && prep.rs === !!app.rs && prep.found === app.found() ? prep : null;
    const out = P ? P.out : draw(app.S, app.d, v, { secBay: app.sec, rs: !!app.rs && v !== 'sld' });
    drawnView = v;
    drawnRs = !!app.rs;
    drawnRev = app.rev;
    drawnSec = app.sec;
    map = out.map;
    // An edit that leaves this sheet as it was (a figure on another sheet, a name not drawn here)
    // keeps the sheet on screen, and any other changes only what it altered on it (patch.js):
    // parsing and laying out a big drawing again is most of an edit's time
    const soiled = dirt();
    if (out.svg !== lastSvg || !svg || !svg.isConnected || soiled.size) {
      const made = P && P.was === tree && P.fits && [...soiled].every(n => P.soiled.has(n)), now = made ? P.now : treeOf(out.svg);
      if (svg && svg.isConnected && (made || readyPatch(tree, now, soiled))) { settle(now); tree = now; }
      else {
        // (read in already where it was made ready: preparing)
        if (P && P.node) { host.replaceChildren(P.node); svg = P.node; tree = P.now; }
        else {
          host.innerHTML = out.svg;
          svg = host.firstElementChild;
          tree = now && joinTree(now, svg) ? now : null;
        }
        svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      }
      lastSvg = out.svg;
      idx = ownersIn(svg);
    }
    const key = keyOf(v);
    if (!cam || opts.fit || (key !== sheetKey && (prevKind !== map.kind || v !== 'plan' || !sheetKey.startsWith('plan')))) { sheetKey = key; fit(true); }
    else { sheetKey = key; commitCam(true); }
    if (route && map.kind !== 'plan') stopRoute();
    mark();
    drawPorts();
    if (route) drawRoute();
    if (draft.on) draft.redraw();
    if (wiring.on) wiring.draw();
  }
  // The shapes of a drawing by what owns them
  function ownersIn(svg) {
    const m = new Map();
    for (const n of svg.querySelectorAll('[data-o]')) for (const o of [n.getAttribute('data-o'), n.getAttribute('data-ru')]) if (o) { const l = m.get(o); if (l) l.push(n); else m.set(o, [n]); }
    return m;
  }
  /* A sheet put by, or the one under the 3D view, brought up to the design as it stands, a step at
     a time (app.js catchUp). Null where none is behind. */
  function freshen() {
    const three = app.view === '3d', ids = new Set(['sld', ...viewsOf(app.S, app.d).map(v => v.id)]);
    for (const v of [...left.keys()]) if (!ids.has(v)) left.delete(v);
    const v = [...left.keys(), ...(three && svg && ids.has(drawnView) ? [drawnView] : [])].find(v => !current(v));
    return v ? freshening(v, v === drawnView) : null;
  }
  function* freshening(v, here) {
    const K = here ? { svg, tree } : left.get(v), rs = !!app.rs, sec = app.sec, S = app.S, still = () => app.S === S && !!app.rs === rs && app.sec === sec && (here ? app.view === '3d' && svg === K.svg && tree === K.tree : left.get(v) === K);
    warmView(S, v, app.d);
    yield;
    if (!still()) return;
    const out = draw(S, app.d, v, { secBay: sec, rs: rs && v !== 'sld' });
    yield;
    if (!still()) return;
    const now = treeOf(out.svg), fits = readyPatch(K.tree, now, new Set(K.svg.querySelectorAll('.is-drag,.is-ghosted')));
    yield;
    if (!still()) return;
    // (one that has to be read in whole is drawn when it is asked for)
    if (!fits) { if (here) { drawnView = ''; svg.remove(); svg = null; tree = null; lastSvg = ''; } else left.delete(v); return; }
    settle(now);
    const N = { svg: K.svg, tree: now, map: out.map, idx: ownersIn(K.svg), text: out.svg, rev: app.rev, rs, sec };
    if (!here) { left.set(v, N); return; }
    ({ tree, map, idx } = N);
    lastSvg = N.text; drawnRev = N.rev; drawnRs = rs; drawnSec = sec; hov = null;
  }
  // The shapes a drag has moved or faded
  const dirt = (of = svg && svg.isConnected ? svg : null) => of ? new Set(of.querySelectorAll('.is-drag,.is-ghosted')) : new Set();
  /* The drawing of a change still being worked out (app.js app.soon), or of a view asked for (app.js
     openView), made ready a step at a time: S, d the scene and the design as they will be, v the
     sheet. render() takes it when they are the ones shown. */
  let prep = null;
  function prepare(S, d, v = viewId()) {
    prep = null;
    return S && v ? preparing(S, d, v) : null;
  }
  function* preparing(S, d, v) {
    const K = v !== drawnView ? left.get(v) : svg && svg.isConnected ? { svg, tree } : null;
    const P = { S, v, sec: app.sec, rs: !!app.rs, found: app.found(), was: K ? K.tree : null, soiled: K ? dirt(K.svg) : new Set() };
    warmView(S, v, d);
    yield;
    P.out = draw(S, d, v, { secBay: P.sec, rs: P.rs && v !== 'sld' });
    prep = P;
    yield;
    P.now = treeOf(P.out.svg);
    P.fits = !!K && readyPatch(P.was, P.now, P.soiled);
    if (P.fits) return;
    yield;
    const box = document.createElement('div');
    box.innerHTML = P.out.svg;
    const node = box.firstElementChild;
    if (!(P.now && joinTree(P.now, node))) P.now = null;
    P.node = node;
  }
  // Whether a view is on the page, or put by, as the design stands now
  function current(v) {
    const k = v === drawnView ? { rev: drawnRev, rs: drawnRs, sec: drawnSec, svg } : left.get(v);
    return !!(k && k.svg && k.rev === app.rev && k.rs === !!app.rs && (v !== 'plan' || k.sec === app.sec) && (v !== drawnView || svg.isConnected));
  }
  // Another view in the place of the one on the page, which is put by as it is
  const keyOf = v => v + '|' + map.SW + '|' + map.SH + '|' + (v === 'plan' ? map.scale + '|' + map.rot : '');
  function turnTo(v) {
    // (what a drag let go has moved on it is put right when it is brought up to date; one under way is not put by)
    const moved = svg && !!svg.querySelector('.is-drag');
    if (svg && svg.isConnected && drawnView && !(moved && gest)) {
      ghost(''); setHov(null);
      left.set(drawnView, { svg, tree, map, idx, text: lastSvg, rev: moved ? -1 : drawnRev, rs: drawnRs, sec: drawnSec });
      if (left.size > KEEP) left.delete(left.keys().next().value);
    }
    const k = left.get(v);
    left.delete(v);
    // (a sheet not drawn yet: the one on the page stays on it until the new one is ready)
    if (!k) { tree = null; lastSvg = ''; return false; }
    host.replaceChildren(k.svg);
    ({ svg, tree, map, idx } = k);
    lastSvg = k.text; drawnRev = k.rev; drawnRs = k.rs; drawnSec = k.sec; drawnView = v; drawnZoom = 0;
    return true;
  }
  // What a shape picks: one of a bay's own conductors, else its owner
  const pickOf = n => n ? n.getAttribute('data-ru') || n.getAttribute('data-o') : null;
  /* The shape under the pointer; where that is bare ground or a bay's strip, a conductor within a few
     pixels of it, thin as it is drawn */
  function under(e, x = e.clientX, y = e.clientY) {
    const at = (dx, dy) => { const n = document.elementFromPoint(x + dx, y + dy); return n && host.contains(n) && n.closest ? n.closest('[data-o]') : null; };
    const t = e.target.closest && host !== e.target ? e.target.closest('[data-o]') : at(0, 0);
    if (t && !t.classList.contains('sd-pick')) return t;
    const r = COARSE ? 9 : 5, cond = n => n && (n.hasAttribute('data-ru') || (app.d.wires || []).some(w => w.id === n.getAttribute('data-o')));
    for (const k of [0.6, 1]) for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) { const n = at(dx * r * k, dy * r * k); if (cond(n)) return n; }
    return t;
  }
  function owners(id) {
    // What lights up for a selection: the thing, and for a yard its busbars too.
    const f = id && findAny(app.d, id);
    const ids = [id];
    if (f && f.kind === 'yard') for (const b of f.yard.buses) ids.push(b.id);
    return ids;
  }
  function mark() {
    if (!svg || held) return;
    for (const n of svg.querySelectorAll('.is-sel,.is-err')) n.classList.remove('is-sel', 'is-err');
    for (const c of app.found()) if (c.sev === 'error' && c.o && isOpen(c)) for (const n of idx.get(c.o) || []) n.classList.add('is-err');
    if (app.sel) for (const id of owners(app.sel)) for (const n of idx.get(id) || []) n.classList.add('is-sel');
    for (const m of app.multi || []) for (const id of owners(m)) for (const n of idx.get(id) || []) n.classList.add('is-sel');
    for (const n of svg.querySelectorAll('.is-offer')) n.classList.remove('is-offer');
    if (app.offer) for (const m of app.offer.ids) for (const id of owners(m)) for (const n of idx.get(id) || []) n.classList.add('is-offer');
    if (hov) setHov(hov, true);
    drawHandles();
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
    const st = styleOf(app.d), shn = sheetLabel(effSheet(app.S, app.d));
    let s = map.kind === 'sld' ? 'Not to scale, on ' + shn : scaleText(map.scale, st) + ' on ' + shn;
    if (lastPt && map.kind !== 'sld') {
      const m = map.toModel(lastPt[0], lastPt[1]);
      s += map.kind === 'plan' ? '   ' + enText(app.d, m, 2) + ' m' : '   x ' + m[0].toFixed(2) + '  z ' + m[1].toFixed(2) + ' m';
    }
    if (el.textContent !== s) el.textContent = s;
  }

  /* ---- What a drag does with the thing under the pointer ---- */
  function dragPlan(o) {
    if (o === 'gate') {
      const g = app.S.site && app.S.site.gate;
      return g && map.kind === 'plan' ? { kind: 'gate', ids: ['gate'], c0: [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2] } : null;
    }
    const f = findAny(app.d, o);
    if (!f) return null;
    // What is drawn on the sheet, a section line (draft.js)
    if (f.kind === 'mark' || f.kind === 'cut') return { f, kind: 'draft', ids: [o] };
    // A conductor: the run of it taken hold of is bent, or its bend moved (wiring.js)
    if (f.kind === 'wire') return map.kind === 'plan' ? { f, kind: 'cwire', ids: [o], how: null } : null;
    if (f.kind === 'run') return dragPlan(f.bay.id);
    const kind = map.kind;
    // A member of the selection set: the whole set moves (group.js)
    const mem = kind === 'plan' && app.multi.length > 1 ? memberOf(app.d, o) : null;
    if (mem && app.multi.includes(mem)) {
      const ids = new Set();
      for (const id of app.multi) {
        const g = findAny(app.d, id);
        if (!g) continue;
        ids.add(id);
        if (g.kind === 'bay') for (const e of g.bay.eq) ids.add(e.id);
        if (g.kind === 'yard') {
          for (const b of g.yard.buses) ids.add(b.id);
          for (const b of allBays(g.yard)) { ids.add(b.id); for (const e of b.eq) ids.add(e.id); }
          if (!isIndoor(g.yard)) for (const it of app.d.items) if (it.yard === g.yard.id && feedsOf(g.yard, it.id)) ids.add(it.id);
        }
      }
      const gm = findAny(app.d, mem), ref = gm.kind === 'yard' ? [gm.yard.x, gm.yard.y] : gm.kind === 'bay' ? midFree(gm.yard, gm.bay).p : [gm.item.x, gm.item.y];
      return { f: gm, kind: 'group', ids: [...ids], ref };
    }
    // On the single line diagram a bay moves along its busbars, a symbol along its bay: in the order
    if (kind === 'sld') {
      if (f.kind === 'bay' && !f.bay.inline) return { f, kind: 'sldbay', ids: [o, ...f.bay.eq.map(e => e.id)] };
      if (f.kind === 'el' && !f.el.bus && !f.el.link) return { f, kind: 'sldel', ids: [o] };
      return null;
    }
    // A switchboard's panels stand in their line-up: a drag on any of it moves the whole board
    // (its place in the line-up is a panel's own property)
    const board = (f.kind === 'el' || f.kind === 'bay') && isIndoor(f.yard);
    // What stands on its own is moved where it stands, a piece of several along and across them
    if (kind === 'plan' && f.bay && isFree(f.bay) && (f.kind === 'bay' || f.bay.eq.length < 2)) return { f, kind: 'free', ids: [f.bay.id, ...f.bay.eq.map(e => e.id)], ref: midFree(f.yard, f.bay).p };
    if (f.kind === 'el' && !board) {
      const rec = app.S.els[o];
      if (!rec) return null;
      let ax;
      if (kind === 'plan') ax = [Math.cos(rec.F.yaw), Math.sin(rec.F.yaw)];
      else if (kind === 'sec' && map.V.bay && map.V.bay.id === f.bay.id) ax = [1, 0];
      else return null;
      return { f, kind: 'el', ax, ids: [o], x0: f.el.x, y0: f.el.dy || 0 };
    }
    if (f.kind === 'item') {
      if (kind !== 'plan') return null;
      return { f, kind: 'item', ids: [o], ref: [f.item.x, f.item.y] };
    }
    if (f.kind === 'bay' && kind === 'plan' && !f.bay.inline && !board) return { f, kind: 'bay', ids: [o, ...f.bay.eq.map(e => e.id)] };
    if ((f.kind === 'bus' || f.kind === 'yard' || board) && kind === 'plan') {
      const y = f.yard, ids = [y.id, ...y.buses.map(b => b.id)];
      for (const b of allBays(y)) { ids.push(b.id); for (const e of b.eq) ids.push(e.id); }
      if (!isIndoor(y)) for (const it of app.d.items) if (it.yard === y.id && feedsOf(y, it.id)) ids.push(it.id);
      return { f: board ? Object.assign({}, f, { kind: 'yard' }) : f, kind: 'yard', ids };
    }
    return null;
  }
  function feedsOf(y, itemId) { return y.bays.some(b => feedsItem(b, itemId)); }

  function preview(D, dx, dy) {
    // dx, dy in paper mm; the gate is drawn afresh where it goes (it may turn a corner)
    if (D.kind === 'gate') { for (const n of idx.get('gate') || []) n.classList.add('is-drag', 'is-ghosted'); return; }
    for (const id of D.ids) for (const n of idx.get(id) || []) {
      n.setAttribute('transform', 'translate(' + dx.toFixed(3) + ' ' + dy.toFixed(3) + ')');
      n.classList.add('is-drag');
    }
  }
  function ghost(html) {
    const g = svg && svg.querySelector('.sd-overlay');
    if (!g) return;
    g.innerHTML = html || '';
    // (a line by the pointer on a card of the paper's colour, legible over the preview under it)
    for (const t of g.querySelectorAll('.sd-ghost-t')) {
      let b;
      try { b = t.getBBox(); } catch (_) { continue; }
      if (!b || !b.width) continue;
      const fs = parseFloat(t.style.fontSize) || 3, px = fs * 0.45, py = fs * 0.25;
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('class', 'sd-ghost-pill' + (t.classList.contains('sd-ghost-tbad') ? ' is-bad' : ''));
      r.setAttribute('x', (b.x - px).toFixed(2)); r.setAttribute('y', (b.y - py).toFixed(2));
      r.setAttribute('width', (b.width + 2 * px).toFixed(2)); r.setAttribute('height', (b.height + 2 * py).toFixed(2));
      r.setAttribute('rx', (fs * 0.35).toFixed(2));
      r.style.strokeWidth = (fs * 0.08).toFixed(3) + 'px';
      t.parentNode.insertBefore(r, t);
    }
  }

  // The model move a drag stands for, from the pointer's paper delta.
  function dragDelta(D, p0, p1) {
    // (on the single line diagram a drag is a place in the order, not a distance)
    if (D.kind === 'sldbay' || D.kind === 'sldel') {
      const m = map.toModel(p1[0], p1[1]), bay = D.kind === 'sldbay';
      const order = bay ? app.sldBayOrder(D.f.bay.id, m) : app.sldEqOrder(D.f.el.id, m);
      return { order, px: bay ? p1[0] - p0[0] : 0, py: bay ? 0 : p1[1] - p0[1], label: order ? order.text : '' };
    }
    if (D.kind === 'draft') {
      const dp = [p1[0] - p0[0], p1[1] - p0[1]];
      const res = draft.dragged(D.ids[0], dp);
      return { res, px: res.move ? dp[0] : 0, py: res.move ? dp[1] : 0, svg: res.svg, label: '' };
    }
    if (D.kind === 'cwire') {
      if (!D.how) D.how = wiring.grab(map.toModel(p0[0], p0[1]));
      const res = D.how && wiring.dragged(D.how, map.toModel(p1[0], p1[1]), mods.alt);
      return { res, px: 0, py: 0, svg: (res && res.svg) || ' ', label: res ? res.label : '' };
    }
    const k = map.k, [mdx, mdy] = map.dModel(p1[0] - p0[0], p1[1] - p0[1]);
    if (D.kind === 'el') {
      const st = mods.alt ? 0.01 : app.snapEl();
      let t = mdx * D.ax[0] + mdy * D.ax[1];
      // Alt: across the bay as well (el.dy), off its centre line; on the plan only
      let t2 = mods.alt && map.kind === 'plan' ? -mdx * D.ax[1] + mdy * D.ax[0] : 0;
      t = snap(t, st); t2 = snap(t2, st);
      const [px, py] = map.dPaper(D.ax[0] * t - D.ax[1] * t2, D.ax[1] * t + D.ax[0] * t2);
      return { t, t2, px, py, label: 'x = ' + (D.x0 + t).toFixed(2) + ' m' + (t2 || D.y0 ? ', across ' + (D.y0 + t2).toFixed(2) + ' m' : '') };
    }
    if (D.kind === 'item' || D.kind === 'yard' || D.kind === 'group' || D.kind === 'free') {
      const st = mods.alt ? 0.01 : app.snapItem();
      let tx = mdx, ty = mdy;
      tx = snap(tx, st); ty = snap(ty, st);
      // Tracking: the grabbed thing's centre lines up with another piece of plant's, within a few pixels
      const guides = [];
      if (D.ref && !mods.alt) {
        const tol = 8 / cam.z / map.k, moving = new Set(D.ids), c = [D.ref[0] + tx, D.ref[1] + ty];
        let bx = null, by = null;
        for (const it of app.d.items) {
          if (moving.has(it.id) || DEFS[it.type].route) continue;
          if (Math.abs(it.x - c[0]) < tol && (!bx || Math.abs(it.x - c[0]) < Math.abs(bx.x - c[0]))) bx = it;
          if (Math.abs(it.y - c[1]) < tol && (!by || Math.abs(it.y - c[1]) < Math.abs(by.y - c[1]))) by = it;
        }
        if (bx) { tx = Math.round((bx.x - D.ref[0]) * 100) / 100; guides.push([[bx.x, bx.y], [bx.x, D.ref[1] + ty]]); }
        if (by) { ty = Math.round((by.y - D.ref[1]) * 100) / 100; guides.push([[by.x, by.y], [D.ref[0] + tx, by.y]]); }
      }
      const [qx, qy] = map.dPaper(tx, ty);
      return { tx, ty, px: qx, py: qy, guides, label: (tx >= 0 ? '+' : '') + tx.toFixed(2) + ', ' + (ty >= 0 ? '+' : '') + ty.toFixed(2) + ' m' + (guides.length ? ', in line' : '') };
    }
    if (D.kind === 'gate') {
      const m0 = map.toModel(p0[0], p0[1]), m1 = map.toModel(p1[0], p1[1]);
      const g = GR.gateAt(app.d.site, [D.c0[0] + m1[0] - m0[0], D.c0[1] + m1[1] - m0[1]]);
      return { g, px: 0, py: 0, label: g ? g.label : '' };
    }
    if (D.kind === 'bay') {
      const m = map.toModel(p1[0], p1[1]);
      const spot = yardSpot(D.f.yard, m[0], m[1]);
      return { spot, px: p1[0] - p0[0], py: p1[1] - p0[1], label: spot.end ? 'In line, at the ' + (spot.end < 0 ? 'start' : 'end') + ' of the busbar' : 'Column ' + (spot.col + 1) + (spot.side > 0 ? ', front' : ', back') };
    }
    return null;
  }

  function commitDrag(D, r) {
    if (D.kind === 'draft') { draft.dragCommit(D.ids[0], r.res); return; }
    if (D.kind === 'cwire') { wiring.drop(r.res); return; }
    if (D.kind === 'el') {
      if (!r.t && !r.t2) return;
      app.commit('Move ' + (D.f.el.desig || 'equipment'), d => {
        const f = findAny(d, D.f.el.id);
        if (!f) return;
        f.el.x = Math.round((f.el.x + r.t) * 100) / 100;
        if (r.t2) { const y = Math.round(((f.el.dy || 0) + r.t2) * 100) / 100; if (Math.abs(y) < 0.005) delete f.el.dy; else f.el.dy = y; }
      });
    } else if (D.kind === 'free') {
      if (r.tx || r.ty) app.commit('Move ' + app.nameOf(D.f.bay.id), d => { moveFree(d, D.f.bay.id, r.tx, r.ty); });
    } else if (D.kind === 'group') {
      app.moveGroup(r.tx, r.ty);
    } else if (D.kind === 'item' && DEFS[D.f.item.type].route) {
      if (!r.tx && !r.ty) return;
      app.commit('Move ' + (D.f.item.desig || 'it'), d => { NET.moveRoute(d, D.f.item.id, r.tx, r.ty); });
    } else if (D.kind === 'item') {
      if (!r.tx && !r.ty) return;
      app.commit('Move ' + (D.f.item.desig || 'item'), d => { const it = d.items.find(i => i.id === D.f.item.id); if (it) { it.x = Math.round((it.x + r.tx) * 100) / 100; it.y = Math.round((it.y + r.ty) * 100) / 100; } });
    } else if (D.kind === 'yard') {
      if (!r.tx && !r.ty) return;
      app.commit('Move ' + D.f.yard.name, d => {
        const y = d.yards.find(v => v.id === D.f.yard.id);
        if (!y) return;
        y.x = Math.round((y.x + r.tx) * 100) / 100; y.y = Math.round((y.y + r.ty) * 100) / 100;
        // Its transformers go with it (a switchboard's stay: they stand in the yard they belong to)
        if (!isIndoor(y)) for (const it of d.items) if (it.yard === y.id && feedsOf(y, it.id)) { it.x = Math.round((it.x + r.tx) * 100) / 100; it.y = Math.round((it.y + r.ty) * 100) / 100; }
      });
    } else if (D.kind === 'gate') {
      app.moveGate(r.g);
    } else if (D.kind === 'sldbay' || D.kind === 'sldel') {
      if (r.order) app.reorder(r.order);
    } else if (D.kind === 'bay') {
      const { col, side, end } = r.spot;
      // (past an end of the busbar, in line with it: the bay stands at that end)
      if (end) { if (end !== D.f.bay.end) app.standBay(D.f.bay.id, end < 0 ? 'start' : 'end'); }
      else if (col !== D.f.bay.col || side !== D.f.bay.side || D.f.bay.end) app.moveBay(D.f.bay.id, col, side);
    }
  }

  /* ---- The selection window: the owners whose drawing lies wholly inside it (dragged left to
     right), or that it touches (right to left, a crossing window), as a CAD editor picks ---- */
  function windowPick(a, b) {
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), cross = b[0] < a[0];
    const out = [];
    for (const [id, nodes] of idx) {
      const m = memberOf(app.d, id);
      if (!m || out.includes(m)) continue;
      let bx = null;
      for (const n of nodes) {
        if (!n.getBBox || n.closest('.sd-labels')) continue;
        let q;
        try { q = n.getBBox(); } catch (err) { continue; }
        if (!q || (!q.width && !q.height)) continue;
        bx = bx ? [Math.min(bx[0], q.x), Math.min(bx[1], q.y), Math.max(bx[2], q.x + q.width), Math.max(bx[3], q.y + q.height)] : [q.x, q.y, q.x + q.width, q.y + q.height];
      }
      if (!bx) continue;
      const inside = bx[0] >= x0 && bx[2] <= x1 && bx[1] >= y0 && bx[3] <= y1;
      const touch = bx[0] <= x1 && bx[2] >= x0 && bx[1] <= y1 && bx[3] >= y0;
      if (cross ? touch : inside) out.push(m);
    }
    return out;
  }

  /* ---- Pointer ---- */
  const mods = { alt: false };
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
    if (route && e.button === 0 && !e.shiftKey && map.kind === 'plan') {
      const s = routeHit(e);
      gest = { kind: 'route', sx: e.clientX, sy: e.clientY, moved: false, hadA: !!route.a };
      if (!route.a) { route.a = s.p; route.W = s.P ? s.P.W : null; }
      route.hover = s;
      host.setPointerCapture(e.pointerId);
      drawRoute();
      return;
    }
    if (wiring.on && e.button === 0) {
      gest = { kind: 'cwtool', sx: e.clientX, sy: e.clientY, moved: false };
      host.setPointerCapture(e.pointerId);
      wiring.down(e);
      return;
    }
    const wh = e.button === 0 && e.target.closest && e.target.closest('[data-w]');
    if (wh) {
      gest = { kind: 'cwh', k: wh.getAttribute('data-w'), sx: e.clientX, sy: e.clientY, moved: false };
      host.setPointerCapture(e.pointerId);
      return;
    }
    if (draft.on && e.button === 0) {
      gest = { kind: 'draft', sx: e.clientX, sy: e.clientY, moved: false };
      host.setPointerCapture(e.pointerId);
      draft.down(e);
      return;
    }
    const mh = e.button === 0 && e.target.closest && e.target.closest('[data-mh]');
    if (mh) {
      gest = { kind: 'mh', k: mh.getAttribute('data-mh'), sx: e.clientX, sy: e.clientY, moved: false };
      host.setPointerCapture(e.pointerId);
      return;
    }
    const oc = e.button === 0 && e.target.closest && e.target.closest('[data-oc],[data-om]');
    if (oc && app.sel === 'site') {
      const [which, k] = (oc.getAttribute('data-oc') || oc.getAttribute('data-om')).split(':');
      gest = { kind: 'outline', which, i: +k, insert: oc.hasAttribute('data-om'), sx: e.clientX, sy: e.clientY, moved: false };
      host.setPointerCapture(e.pointerId);
      return;
    }
    const gg = e.button === 0 && e.target.closest && e.target.closest('[data-gg]');
    const G0 = gg && gateNow();
    if (G0) {
      gest = { kind: 'gatew', keep: gg.getAttribute('data-gg') === 'a' ? 'b' : 'a', G0, cur: getComputedStyle(gg).cursor, sx: e.clientX, sy: e.clientY, moved: false };
      host.setPointerCapture(e.pointerId);
      return;
    }
    if (e.button === 0 && e.target.closest && e.target.closest('[data-spin]')) {
      gest = { kind: 'spin', F: spinOf(), sx: e.clientX, sy: e.clientY, moved: false };
      host.setPointerCapture(e.pointerId);
      return;
    }
    const gp = e.button === 0 && e.target.closest && e.target.closest('[data-g]');
    if (gp && grip) {
      const m = toModel(e.clientX, e.clientY);
      gest = { kind: 'grip', k: gp.getAttribute('data-g'), cur: getComputedStyle(gp).cursor, sx: e.clientX, sy: e.clientY, m0: m, moved: false, F: grip.F };
      host.setPointerCapture(e.pointerId);
      return;
    }
    const hd = e.button === 0 && e.target.closest && e.target.closest('[data-h]');
    if (hd && handles) {
      const k = hd.getAttribute('data-h');
      gest = { kind: 'handle', k, sx: e.clientX, sy: e.clientY, moved: false, from: k === 'm' ? handles.mid : handles.e[+k] };
      host.setPointerCapture(e.pointerId);
      return;
    }
    const pt = e.button === 0 && map.kind === 'sld' && e.target.closest && e.target.closest('[data-port]');
    if (pt) {
      const [k, a, w] = pt.getAttribute('data-port').split(':');
      gest = { kind: 'wire', from: k === 'end' ? { kind: 'end', bay: a } : { kind: 'term', item: a, w }, a: [+pt.getAttribute('cx'), +pt.getAttribute('cy')], sx: e.clientX, sy: e.clientY, moved: false };
      host.setPointerCapture(e.pointerId);
      return;
    }
    const t = under(e);
    const oAny = t && e.button === 0 ? (e.shiftKey ? t.getAttribute('data-o') : pickOf(t)) : null;
    const o = oAny && !e.shiftKey ? oAny : null;
    // Shift: a click adds to or takes out of the selection set; a drag from empty ground picks by a window
    const win = e.button === 0 && e.shiftKey && !oAny && map.kind === 'plan';
    gest = { kind: 'press', o, oShift: e.shiftKey ? oAny : null, win, sx: e.clientX, sy: e.clientY, p0: toPaper(e.clientX, e.clientY), cx: cam.cx, cy: cam.cy, moved: false, pan: (!o && !win) || e.button === 1 };
    host.setPointerCapture(e.pointerId);
  });
  let lastMove = null;
  host.addEventListener('pointermove', e => { lastMove = e; onMove(e); });
  function onMove(e) {
    if (!map) return;
    mods.alt = e.altKey;
    lastPt = toPaper(e.clientX, e.clientY);
    if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (gest && gest.kind === 'pinch' && pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const dd = Math.hypot(a[0] - b[0], a[1] - b[1]);
      zoomAt(gest.z0 * dd / gest.d0 / cam.z, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      return;
    }
    if (route && (!gest || gest.kind === 'route')) {
      if (gest && Math.hypot(e.clientX - gest.sx, e.clientY - gest.sy) >= 4) gest.moved = true;
      route.hover = routeHit(e);
      drawRoute();
      status();
      return;
    }
    if (wiring.on && (!gest || gest.kind === 'cwtool')) {
      if (gest && Math.hypot(e.clientX - gest.sx, e.clientY - gest.sy) >= 5) gest.moved = true;
      wiring.move(e);
      status();
      return;
    }
    if (gest && gest.kind === 'cwh') {
      if (!gest.moved && Math.hypot(e.clientX - gest.sx, e.clientY - gest.sy) < 3) return;
      gest.moved = true;
      host.classList.add('is-dragging');
      for (const n of idx.get(app.sel) || []) n.classList.add('is-ghosted');
      gest.r = wiring.dragged(gest.k, toModel(e.clientX, e.clientY), e.altKey);
      ghost(gest.r ? gest.r.svg + (gest.r.label ? tipAt(e, gest.r.label, gest.r.bad) : '') : '');
      status();
      return;
    }
    if (draft.on && (!gest || gest.kind === 'draft')) {
      if (gest && Math.hypot(e.clientX - gest.sx, e.clientY - gest.sy) >= 5) gest.moved = true;
      draft.move(e);
      status();
      return;
    }
    if (gest && gest.kind === 'mh') {
      if (!gest.moved && Math.hypot(e.clientX - gest.sx, e.clientY - gest.sy) < 3) return;
      gest.moved = true;
      host.classList.add('is-dragging');
      for (const n of idx.get(app.sel) || []) n.classList.add('is-ghosted');
      gest.r = draft.handleMove(gest.k, e);
      status();
      return;
    }
    if (gest && gest.kind === 'wire') {
      if (!gest.moved && Math.hypot(e.clientX - gest.sx, e.clientY - gest.sy) < 3) return;
      gest.moved = true;
      host.classList.add('is-dragging');
      wireMove(gest, e);
      return;
    }
    if (gest && gest.kind === 'handle') {
      if (!gest.moved && Math.hypot(e.clientX - gest.sx, e.clientY - gest.sy) < 4) return;
      gest.moved = true;
      handleMove(gest, e);
      status();
      return;
    }
    if (gest && gest.kind === 'outline') {
      if (!gest.moved && Math.hypot(e.clientX - gest.sx, e.clientY - gest.sy) < 3) return;
      gest.moved = true;
      host.classList.add('is-dragging');
      const m = toModel(e.clientX, e.clientY);
      gest.res = (gest.insert ? OL.cornerInsert : OL.cornerMove)(app.d.site, gest.which, gest.i, m, e.altKey);
      ghost(gest.res ? outlineGhost(gest.res) + tipAt(e, gest.res.label) : '');
      status();
      return;
    }
    if (gest && gest.kind === 'gatew') {
      if (!gest.moved && Math.hypot(e.clientX - gest.sx, e.clientY - gest.sy) < 3) return;
      gest.moved = true;
      if (gest.cur) { host.style.setProperty('--sdb-grip-cursor', gest.cur); host.setAttribute('data-grip-cursor', ''); }
      host.classList.add('is-dragging');
      for (const n of idx.get('gate') || []) n.classList.add('is-ghosted');
      gest.g = GR.gateSpan(app.d.site, gest.G0, gest.keep, toModel(e.clientX, e.clientY));
      ghost(gest.g ? gateGhost(gest.g) + tipAt(e, gest.g.label) : '');
      status();
      return;
    }
    if (gest && gest.kind === 'grip') {
      if (!gest.moved && Math.hypot(e.clientX - gest.sx, e.clientY - gest.sy) < 3) return;
      gest.moved = true;
      // The handle's own cursor stays on while it is dragged (its dot is hidden then)
      if (gest.cur) { host.style.setProperty('--sdb-grip-cursor', gest.cur); host.setAttribute('data-grip-cursor', ''); }
      host.classList.add('is-dragging');
      gripMove(gest, e);
      status();
      return;
    }
    if (gest && gest.kind === 'spin') {
      if (!gest.moved && Math.hypot(e.clientX - gest.sx, e.clientY - gest.sy) < 3) return;
      gest.moved = true;
      host.classList.add('is-dragging');
      spinMove(gest, e);
      status();
      return;
    }
    if (!gest) {
      const t = under(e);
      setHov(pickOf(t));
      status();
      return;
    }
    const dx = e.clientX - gest.sx, dy = e.clientY - gest.sy;
    if (!gest.moved && Math.hypot(dx, dy) < 4) return;
    if (!gest.moved) {
      gest.moved = true;
      if (!gest.pan) {
        // (a pinned thing does not follow the pointer: its pin says why)
        const pin = pinOf(app.d, gest.o);
        if (pin) app.toast(app.nameOf(gest.o) + (pin === 'own' ? ' is pinned.' : ' is pinned with its ' + (pin === 'bay' ? 'bay' : 'switchyard') + '.') + ' Take the pin off in Properties to move it.', 'warn');
        gest.D = pin ? null : dragPlan(gest.o);
        if (!gest.D) gest.pan = true;
        else { host.classList.add('is-dragging'); setHov(null); if (app.sel !== gest.o) app.select(gest.o, { quiet: true }); }
      }
      if (gest.pan) host.classList.add('is-panning');
    }
    if (gest.win) {
      gest.p1 = toPaper(e.clientX, e.clientY);
      const [a, b] = [gest.p0, gest.p1], cross = b[0] < a[0];
      ghost('<rect class="sd-win' + (cross ? ' is-cross' : '') + '" x="' + Math.min(a[0], b[0]).toFixed(2) + '" y="' + Math.min(a[1], b[1]).toFixed(2) + '" width="' + Math.abs(b[0] - a[0]).toFixed(2) + '" height="' + Math.abs(b[1] - a[1]).toFixed(2) + '" style="stroke-width:' + (1.2 / cam.z).toFixed(3) + 'px;stroke-dasharray:' + (cross ? (6 / cam.z).toFixed(2) + ' ' + (4 / cam.z).toFixed(2) : 'none') + '"/>' + tipAt(e, cross ? 'Crossing: takes what it touches' : 'Window: takes what is wholly inside'));
      return;
    }
    if (gest.pan) {
      cam.cx = gest.cx - dx / cam.z; cam.cy = gest.cy - dy / cam.z;
      applyCam();
      return;
    }
    const r = dragDelta(gest.D, gest.p0, toPaper(e.clientX, e.clientY));
    gest.r = r;
    let g = '';
    // (on the single line diagram: the diagram as the new order would leave it)
    if (gest.D.kind === 'sldbay' || gest.D.kind === 'sldel') { const pv = app.previewOrder(r.order); g += pv && pv.warn == null ? sldPreview(pv) : sldPreview(null); }
    else if (r.svg) { for (const n of idx.get(gest.D.ids[0]) || []) n.classList.add('is-ghosted', 'is-drag'); g += r.svg; }
    else preview(gest.D, r.px, r.py);
    if (r.label) g += tipAt(e, r.label);
    if (gest.D.kind === 'bay' && r.spot) g += bayGhost(gest.D, r.spot);
    if (gest.D.kind === 'gate' && r.g) g += gateGhost(r.g);
    for (const [a, b] of r.guides || []) g += '<line class="sd-track" x1="' + map.toPaper(a[0], a[1]).map(v => v.toFixed(2)).join('" y1="') + '" x2="' + map.toPaper(b[0], b[1]).map(v => v.toFixed(2)).join('" y2="') + '" style="stroke-width:' + (1 / cam.z).toFixed(3) + 'px;stroke-dasharray:' + (5 / cam.z).toFixed(2) + ' ' + (3 / cam.z).toFixed(2) + '"/>';
    // A road or trench moved whole: the network as it would join up again where it lands
    if (gest.D.kind === 'item' && DEFS[gest.D.f.item.type].route && (r.tx || r.ty)) {
      const id = gest.D.f.item.id, tx = r.tx, ty = r.ty;
      g = netPreview('mv' + id + ':' + tx + ',' + ty, nd => NET.moveRoute(nd, id, tx, ty)) + g;
    }
    ghost(g);
    status();
  }
  /* ---- Turning a switchyard, or what stands on its own: a handle out along it, dragged round its
     middle by 5° (Alt: by a tenth) ---- */
  function spinOf() {
    const f = app.sel && map && map.kind === 'plan' && !route && app.multi.length < 2 ? findAny(app.d, app.sel) : null;
    if (!f || pinOf(app.d, app.sel)) return null;
    if (f.bay && isFree(f.bay) && (f.kind === 'bay' || f.bay.eq.length < 2)) { const m = midFree(f.yard, f.bay), xs = f.bay.eq.map(e => e.x); return { id: f.bay.id, free: true, name: app.nameOf(f.bay.id), p: m.p, deg: m.deg, half: (Math.max(...xs) - Math.min(...xs)) / 2 + 2, ids: [f.bay.id, ...f.bay.eq.map(e => e.id)] }; }
    if (f.kind !== 'yard') return null;
    const y = f.yard, m = midYard(app.d, y), ids = [y.id, ...y.buses.map(b => b.id)];
    for (const b of allBays(y)) { ids.push(b.id); for (const e of b.eq) ids.push(e.id); }
    if (!isIndoor(y)) for (const it of app.d.items) if (it.yard === y.id && feedsOf(y, it.id)) ids.push(it.id);
    return { id: y.id, name: y.name, p: m.p, deg: m.deg, half: m.half + 3, ids };
  }
  function drawSpin() {
    const old = svg.querySelector('.sd-spin');
    if (old) old.remove();
    const F = cam && spinOf();
    if (!F) return;
    const r = F.deg * Math.PI / 180, out = F.half + 26 / cam.z / map.k, at = l => map.toPaper(F.p[0] + l * Math.cos(r), F.p[1] + l * Math.sin(r)), a = at(F.half), b = at(out), sw = (1.4 / cam.z).toFixed(3), f2 = v => v.toFixed(2);
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    el.setAttribute('class', 'sd-grips sd-spin');
    el.innerHTML = '<line class="sd-grip-stem" x1="' + f2(a[0]) + '" y1="' + f2(a[1]) + '" x2="' + f2(b[0]) + '" y2="' + f2(b[1]) + '" style="stroke-width:' + sw + 'px"/><circle class="sd-grip sd-grip-rot" data-spin="1" cx="' + f2(b[0]) + '" cy="' + f2(b[1]) + '" r="' + ((COARSE ? 9 : 5) * 1.15 / cam.z).toFixed(3) + '" style="stroke-width:' + sw + 'px"><title>Drag to turn it, by 5° (Alt: by 0.1°)</title></circle>';
    svg.appendChild(el);
  }
  function spinMove(G, e) {
    const m = toModel(e.clientX, e.clientY), F = G.F, st = e.altKey ? 0.1 : 5;
    const want = Math.atan2(m[1] - F.p[1], m[0] - F.p[0]) * 180 / Math.PI;
    G.by = Math.round((Math.round(want / st) * st - F.deg) * 10) / 10;
    // (paper runs down where the plan runs north)
    const ax = map.dPaper(1, 0), ay = map.dPaper(0, 1), sg = Math.sign(ax[0] * ay[1] - ax[1] * ay[0]) || 1, c = map.toPaper(F.p[0], F.p[1]);
    for (const id of F.ids) for (const n of idx.get(id) || []) { n.setAttribute('transform', 'rotate(' + (sg * G.by).toFixed(2) + ' ' + c[0].toFixed(3) + ' ' + c[1].toFixed(3) + ')'); n.classList.add('is-drag'); }
    ghost(tipAt(e, F.name + ' turned ' + deg360(F.deg + G.by) + '°'));
  }
  function spinUp(G) {
    ghost('');
    const done = () => { for (const id of G.F.ids) for (const n of idx.get(id) || []) { n.removeAttribute('transform'); n.classList.remove('is-drag'); } };
    if (!G.by) { done(); drawHandles(); return; }
    land(() => app.turnBy(G.F.id, G.by), done);
  }
  function bayGhost(D, spot) {
    const bi = app.S.bays.find(b => b.id === D.f.bay.id);
    return bi ? bayStrip(D.f.yard, bi, spot, D.f.bay) : '';
  }
  // A new bay before it is laid out: the strip it would take, as deep as one of its yard's
  function stripGhost(r) {
    const y = map.kind === 'plan' && app.d.yards.find(v => v.id === r.yard), bi = y && app.S.bays.find(b => b.yardId === y.id && !b.bay.inline);
    return bi && r.spot.col != null ? bayStrip(y, bi, Object.assign({ side: 1 }, r.spot), null) : '';
  }
  // The strip of bay bi of yard y, moved to a column and side (own: the bay itself, where it is one that moves)
  function bayStrip(y, bi, spot, own) {
    const yi = app.S.yards.find(v => v.id === y.id);
    if (!yi || !yi.G || !yi.gr) return '';
    const c = yi.c;
    const L = Math.max(...bi.strip.map(p => Math.hypot(p[0] - bi.F.origin[0], p[1] - bi.F.origin[1])));
    let u0 = yi.gr.edge(spot.col), u1 = yi.gr.edge(spot.col + 1), s0 = 0, s1 = spot.side * Math.min(L, 120);
    // (in line past an end of the busbar: on from that end, as wide as a bay)
    const B = spot.end && yi.buses.length ? yi.buses.slice().sort((a, b) => spot.end < 0 ? a.u0 - b.u0 : b.u1 - a.u1)[0] : null;
    if (B) { u0 = spot.end < 0 ? B.u0 : B.u1; u1 = u0 + spot.end * Math.min(L, 120); s0 = B.s - c.W / 2; s1 = B.s + c.W / 2; }
    const k = B ? yi.G.legAt((B.u0 + B.u1) / 2) : yi.G.legOf(spot.col), W = (u, s) => yi.G.at(u, s, k);
    const P = p => { const q = map.toPaper(p[0], p[1]); return q[0].toFixed(2) + ',' + q[1].toFixed(2); };
    const poly = [W(u0, s0), W(u1, s0), W(u1, s1), W(u0, s1)].map(P).join(' ');
    const bad = B ? y.bays.some(b => b !== own && b.end === spot.end && !b.inline) : y.bays.some(b => b.inline && spot.col >= b.col && spot.col < b.col + (b.span || 1));
    return '<polygon class="sd-ghost' + (bad ? ' sd-ghost-bad' : '') + '" points="' + poly + '"/>';
  }
  // The gate where a drag would put it: the opening and its two leaves swinging in
  function gateGhost(G) {
    const P = q => map.toPaper(q[0], q[1]).map(v => v.toFixed(2)).join(',');
    const lw = G.gw / 2, sw = (1.6 / cam.z).toFixed(3);
    let path = '';
    for (const [h, sg] of [[G.a, 1], [G.b, -1]]) {
      const ux = (G.b[0] - G.a[0]) / (G.gw || 1) * sg, uy = (G.b[1] - G.a[1]) / (G.gw || 1) * sg, pts = [];
      for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI / 2; pts.push(P([h[0] + lw * (ux * Math.cos(t) + G.in[0] * Math.sin(t)), h[1] + lw * (uy * Math.cos(t) + G.in[1] * Math.sin(t))])); }
      path += 'M' + P(h) + 'L' + pts.join('L') + 'Z';
    }
    return '<path class="sd-ghost" d="' + path + '" style="stroke-width:' + sw + 'px"/>' +
      '<line class="sd-gate-gh" x1="' + P(G.a).replace(',', '" y1="') + '" x2="' + P(G.b).replace(',', '" y2="') + '" style="stroke-width:' + (5 / cam.z).toFixed(3) + 'px"/>';
  }
  function endPointer(e) {
    pts.delete(e.pointerId);
    if (!gest) return;
    if (gest.kind === 'pinch') { if (pts.size === 0) gest = null; return; }
    const G = gest; gest = null;
    // (a road or trench let go: the network as it will join up stays drawn until it does)
    const net = e.type !== 'pointercancel' && G.moved && (G.kind === 'handle' ? !!G.to : !!(G.D && G.r && G.D.kind === 'item' && DEFS[G.D.f.item.type].route));
    if (!net) clearNetPreview();
    host.classList.remove('is-panning', 'is-dragging');
    host.removeAttribute('data-grip-cursor');
    if (G.kind === 'draft') { if (e.type !== 'pointercancel') draft.up(G, e); return; }
    if (G.kind === 'cwtool') { if (e.type !== 'pointercancel') wiring.up(G, e); return; }
    if (G.kind === 'cwh') {
      ghost('');
      for (const n of idx.get(app.sel) || []) n.classList.remove('is-ghosted');
      if (e.type !== 'pointercancel' && G.moved && G.r) wiring.drop(G.r); else drawHandles();
      return;
    }
    if (G.kind === 'mh') {
      ghost('');
      for (const n of idx.get(app.sel) || []) n.classList.remove('is-ghosted');
      if (e.type !== 'pointercancel' && G.moved && G.r) draft.handleUp(G.r); else drawHandles();
      return;
    }
    if (G.kind === 'spin') { if (e.type === 'pointercancel') G.by = 0; spinUp(G); return; }
    if (G.kind === 'route') { if (e.type !== 'pointercancel') routeUp(G, e); return; }
    if (G.kind === 'wire') {
      ghost(''); light([]); sldPreview(null);
      if (e.type === 'pointercancel') return;
      if (!G.moved) app.select(G.from.kind === 'end' ? G.from.bay : G.from.item);
      else app.connect(G.from, dropSpot(e.clientX, e.clientY));
      return;
    }
    if (G.kind === 'outline') {
      ghost('');
      if (e.type !== 'pointercancel' && G.moved && G.res && !G.res.bad) { ghost(outlineGhost(G.res)); land(() => app.setOutline(G.which, G.res.pg), () => ghost('')); }
      else { if (G.res && G.res.bad) app.toast(G.res.bad + ': the outline is as it was.'); drawHandles(); }
      return;
    }
    if (G.kind === 'gatew') {
      ghost('');
      for (const n of idx.get('gate') || []) n.classList.remove('is-ghosted');
      if (!(e.type !== 'pointercancel' && G.moved && G.g && app.sizeGate(G.g))) drawHandles();
      return;
    }
    if (G.kind === 'grip') {
      const done = () => { ghost(''); for (const n of idx.get(G.F.id) || []) n.classList.remove('is-ghosted'); };
      if (e.type !== 'pointercancel' && G.moved && GR.gripChanged(G.F, G.res)) land(() => app.grip(G.F.id, G.res), done);
      else { done(); drawHandles(); }
      return;
    }
    if (G.kind === 'handle') {
      if (!net) { ghost(''); drawHandles(); return; }
      const H = handles;
      ghost(netPv.g);
      land(() => { if (G.k === 'm') app.bendRoute(H.id, G.from, G.to); else app.moveNode(H.type, G.from, G.to); }, () => { clearNetPreview(); ghost(''); });
      return;
    }
    if (e.type === 'pointercancel') { if (G.D) { sldPreview(null); ghost(''); render(); } if (G.win) ghost(''); return; }
    if (G.win) { ghost(''); if (G.moved) app.selectMany(windowPick(G.p0, G.p1 || G.p0)); return; }
    if (!G.moved) {
      // A click: select what is under it, or nothing; with Shift, in or out of the set
      if (G.oShift) app.toggleMember(G.oShift);
      else app.select(G.o || null);
      return;
    }
    if (G.D && G.r) {
      const sld = G.D.kind === 'sldbay' || G.D.kind === 'sldel', rev = app.rev;
      if (!sld) ghost(net ? netPv.g : '');
      land(() => commitDrag(G.D, G.r), () => { if (net) clearNetPreview(); ghost(''); sldPreview(null); });
      if (!app.busy() && app.rev === rev) render();   // no commit to clear the drag preview
    }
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
  host.addEventListener('contextmenu', e => { if (route) { e.preventDefault(); routeEsc(); } else if (wiring.on) { e.preventDefault(); wiring.finish(); } else if (draft.on) { e.preventDefault(); draft.finish(); } });
  host.addEventListener('dblclick', e => {
    if (route || wiring.on) return;
    if (draft.on) { draft.finish(); return; }
    // The pointer is captured by the stage, so the event's target is the stage: look under it
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    // Double-click a bend of the selected conductor: it is taken out
    const wb = hit && hit.closest && host.contains(hit) ? hit.closest('[data-w]') : null;
    if (wb) { wiring.unbend(wb.getAttribute('data-w')); return; }
    // Double-click a corner of the selected land or fence: it is taken out
    const oc = hit && hit.closest && host.contains(hit) ? hit.closest('[data-oc]') : null;
    if (oc && app.sel === 'site') {
      const [which, k] = oc.getAttribute('data-oc').split(':');
      const r = OL.cornerDelete(app.d.site, which, +k);
      if (r) app.setOutline(which, r.pg, r.label); else app.toast('An outline keeps three corners at least, and its sides cannot cross.');
      return;
    }
    const t = hit && hit.closest && host.contains(hit) ? hit.closest('[data-o]') : null;
    if (!t) { fit(); return; }
    if (draft.editWords(t.getAttribute('data-o'), e)) return;
    if (t.getAttribute('data-o').startsWith('c') && (app.d.cuts || []).some(c => c.id === t.getAttribute('data-o'))) { app.showSection('cut:' + t.getAttribute('data-o')); return; }
    // Double-click a switch (breaker, disconnector, earthing switch) in any drawing: it opens or
    // closes, and every view follows
    if (app.toggleSwitch(t.getAttribute('data-o'))) return;
    // Double-click a bay's other equipment in the plan or the single line diagram: its section
    const f = findAny(app.d, t.getAttribute('data-o'));
    if (f && f.kind === 'wire') return;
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

  /* ---- Drawing roads and trenches ---- */
  let route = null;          // { type, a: the point the next piece starts from, or null, W, hover }
  let handles = null;        // the selected piece's handles: { id, type, e: [end, end], mid }
  const pxM = px => px / cam.z / map.k;        // screen pixels to model metres
  const P2 = q => { const v = map.toPaper(q[0], q[1]); return v[0].toFixed(2) + '" y="' + v[1].toFixed(2); };
  const XY = (q, n) => { const v = map.toPaper(q[0], q[1]); return 'x' + n + '="' + v[0].toFixed(2) + '" y' + n + '="' + v[1].toFixed(2) + '"'; };
  function defW(type) { return type === 'road' ? 4.5 : 0.9; }
  // Where the pointer snaps: a node or a centre line of the network, else a bearing and length from `from`, else the grid
  function snapAt(m, from, free, skip) {
    const type = route ? route.type : handles.type;
    const hit = NET.snapRoute(app.d, type, m, pxM(14), skip || []);
    if (hit) return hit;
    const square = square0(m, from, free), wall = type === 'trench' && !free ? wallAt(app.S, square.p, from, Math.min(1.5, pxM(14))) : null;
    return wall || square;
  }
  function square0(m, from, free) {
    if (from && !free) {
      const st = 15 * Math.PI / 180, a = Math.round(Math.atan2(m[1] - from[1], m[0] - from[0]) / st) * st;
      const L = Math.max(0.5, Math.round(Math.hypot(m[0] - from[0], m[1] - from[1]) * 2) / 2);
      return { p: [Math.round((from[0] + L * Math.cos(a)) * 100) / 100, Math.round((from[1] + L * Math.sin(a)) * 100) / 100], kind: null };
    }
    return { p: free ? [Math.round(m[0] * 100) / 100, Math.round(m[1] * 100) / 100] : [Math.round(m[0] * 2) / 2, Math.round(m[1] * 2) / 2], kind: null };
  }
  function routeHit(e) { return snapAt(toModel(e.clientX, e.clientY), route.a, e.altKey); }
  function band(a, b, W, cls) {
    return '<line class="sd-rt-band' + (cls || '') + '" ' + XY(a, 1) + ' ' + XY(b, 2) + ' style="stroke-width:' + (W * map.k).toFixed(3) + 'px"/>' +
      '<line class="sd-rt-cl" ' + XY(a, 1) + ' ' + XY(b, 2) + ' style="stroke-width:' + (1.5 / cam.z).toFixed(3) + 'px;stroke-dasharray:' + (6 / cam.z).toFixed(2) + ' ' + (4 / cam.z).toFixed(2) + '"/>';
  }
  function dot(q, cls) { return '<circle class="sd-rt-snap' + (cls ? ' ' + cls : '') + '" cx="' + P2(q).replace('" y="', '" cy="') + '" r="' + (5 / cam.z).toFixed(3) + '" style="stroke-width:' + (1.5 / cam.z).toFixed(3) + 'px"/>'; }
  function label(q, text, bad) {
    const v = map.toPaper(q[0], q[1]), fs = 12 / cam.z;
    return '<text class="sd-ghost-t' + (bad ? ' sd-ghost-tbad' : '') + '" x="' + (v[0] + fs).toFixed(2) + '" y="' + (v[1] - fs).toFixed(2) + '" style="font-size:' + fs.toFixed(3) + 'px;stroke-width:' + (fs * 0.28).toFixed(3) + 'px">' + esc(text) + '</text>';
  }
  function joinWord(s) {
    if (!s || !s.kind) return '';
    if (s.kind === 'wall') return ', into ' + s.name;
    const it = app.d.items.find(i => i.id === s.id);
    return it ? (s.kind === 'node' ? ', joins ' : ', branches off ') + (it.desig || '') : '';
  }
  /* The network as one edit would leave it, drawn over the sheet the way a city builder shows a
     road before it is laid: the pieces the edit adds or changes and the pieces they join, with
     the bends, fillets, kerb openings and duct crossings they would really get; the pieces they
     stand in for fade. mutate(d) makes the edit on a copy of the design; key: when to redo it. */
  let netPv = { key: '', g: '', dim: [] };
  function undim() { for (const n of netPv.dim) n.classList.remove('is-ghosted'); netPv.dim = []; }
  function netPreview(key, mutate) {
    if (key === netPv.key && netPv.dim.every(n => n.isConnected)) return netPv.g;
    undim();
    let g = '';
    const dim = [];
    try {
      const d0 = app.d, nd = Object.assign({}, d0, { items: JSON.parse(JSON.stringify(d0.items)) });
      mutate(nd);
      const was = new Map(d0.items.map(i => [i.id, JSON.stringify(i)])), kinds = [...NET.ROUTE_TYPES, 'duct'];
      const changed = nd.items.filter(i => kinds.includes(i.type) && was.get(i.id) !== JSON.stringify(i)).map(i => i.id);
      const gone = d0.items.filter(i => kinds.includes(i.type) && !nd.items.some(j => j.id === i.id)).map(i => i.id);
      const net = NET.analyse(nd), old = (app.S && app.S.net) || {}, build = new Set(changed);
      for (const id of [...changed, ...gone]) for (const N of [net[id], old[id]]) if (N) for (const l of N.links || []) build.add(l.id);
      for (const it of nd.items) if (it.type === 'trench' &&
        JSON.stringify(net[it.id]?.ducts) !== JSON.stringify(old[it.id]?.ducts)) build.add(it.id);
      const ids = [...build].filter(id => nd.items.some(i => i.id === id));
      g = ghostSvg(layoutRoutes(nd, ids, net), map, ids);
      for (const id of [...ids, ...gone]) if (was.has(id)) for (const n of idx.get(id) || []) { n.classList.add('is-ghosted'); dim.push(n); }
    } catch (err) { console.error(err); g = ''; }
    netPv = { key, g, dim };
    return g;
  }
  function clearNetPreview() { undim(); netPv = { key: '', g: '', dim: [] }; }
  function drawRoute() {
    if (!route || !svg || !map || map.kind !== 'plan') return;
    const s = route.hover, W = route.W || defW(route.type), word = app.routeWord(route.type);
    let g = '';
    if (route.a && s) {
      const L = Math.hypot(s.p[0] - route.a[0], s.p[1] - route.a[1]), brg = ((90 - Math.atan2(s.p[1] - route.a[1], s.p[0] - route.a[0]) * 180 / Math.PI) % 360 + 360) % 360;
      const short = L < NET.minLen(route.type);
      if (!short) {
        const a = route.a, b = s.p, type = route.type;
        const pv = netPreview(type + a.join() + '>' + b.join(), nd => NET.addRoute(nd, type, a, b));
        g += pv ? pv + band(a, b, 0.01) : band(a, b, W);
      } else clearNetPreview();
      g += dot(route.a, 'is-start');
      g += dot(s.p, s.kind ? 'is-join' : '');
      g += label(s.p, short ? 'Click again here to finish' : L.toFixed(1) + ' m, bearing ' + Math.round(brg) + '°' + joinWord(s));
    } else if (s) {
      g += dot(s.p, s.kind ? 'is-join' : '');
      g += label(s.p, 'Click or drag to draw the ' + word + joinWord(s));
    }
    ghost(g);
  }
  function routeUp(G, e) {
    clearNetPreview();
    const s = route.hover || routeHit(e);
    const a = route.a, L = a ? Math.hypot(s.p[0] - a[0], s.p[1] - a[1]) : 0;
    if (a && L >= NET.minLen(route.type)) {
      const ids = app.addRoute(route.type, a, s.p);
      // On to the next piece from where this one ended, unless it joined the network there
      if (ids.length && route) { route.a = s.kind ? null : s.p; route.W = null; if (!s.kind) { const it = app.d.items.find(i => i.id === ids[ids.length - 1]); if (it) route.W = NET.paramsOf(it).W; } }
    } else if (G.hadA && !G.moved) route.a = null;   // a click on the same point: this stroke is done
    drawRoute();
  }
  function startRoute(type, at) {
    draft.stop(); wiring.stop();
    route = { type, a: null, W: null, hover: null };
    host.classList.add('is-route'); host.parentNode.classList.add('has-route');
    if (app.sel) app.select(null);
    if (at) { const s = snapAt(at, null, false); route.a = s.p; route.W = s.P ? s.P.W : null; route.hover = s; }
    drawHandles();
    drawRoute();
    host.focus({ preventScroll: true });
    // A bar over the drawing says what the tool does and ends it (a phone has no Esc or right-click)
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'sdb-route-bar';
      bar.setAttribute('role', 'status');
      bar.innerHTML = '<span class="sdb-route-txt"></span><button type="button" class="btn-secondary btn-sm">Done</button>';
      bar.querySelector('button').addEventListener('click', () => stopRoute());
      host.parentNode.appendChild(bar);
    }
    bar.querySelector('.sdb-route-txt').textContent = 'Drawing a ' + app.routeWord(type) + ': click point to point. ' + 'Ends snap to other ' + (type === 'road' ? 'roads' : 'trenches') + '.' + ' Esc or right-click to finish.';
    bar.hidden = false;
  }
  let bar = null;
  function stopRoute() { if (!route) return; route = null; host.classList.remove('is-route'); host.parentNode.classList.remove('has-route'); if (bar) bar.hidden = true; clearNetPreview(); ghost(''); drawHandles(); }
  function routeEsc() {
    if (!route) return false;
    if (route.a) { route.a = null; clearNetPreview(); drawRoute(); } else stopRoute();
    return true;
  }

  /* The selected piece's handles: an end moves every end that meets it, the middle bends it */
  function drawHandles() {
    if (!svg) return;
    const old = svg.querySelector('.sd-rt-handles');
    if (old) old.remove();
    handles = null;
    drawGrips();
    drawSpin();
    drawGate();
    drawOutline();
    drawPins();
    drawDraft();
    drawWiring();
    const it = app.sel && map && map.kind === 'plan' && !route ? app.d.items.find(i => i.id === app.sel) : null;
    if (!it || !DEFS[it.type] || !DEFS[it.type].route) return;
    const e = NET.endsOf(it), mid = [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2];
    handles = { id: it.id, type: it.type, e, mid };
    const r = 6 / cam.z, sw = 1.6 / cam.z;
    const c = (q, k, cls, tip) => '<circle class="sd-rt-h' + cls + '" data-h="' + k + '" cx="' + P2(q).replace('" y="', '" cy="') + '" r="' + r.toFixed(3) + '" style="stroke-width:' + sw.toFixed(3) + 'px"><title>' + tip + '</title></circle>';
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('class', 'sd-rt-handles');
    g.innerHTML = c(e[0], 0, '', 'Drag to move this end, and every end it meets') + c(e[1], 1, '', 'Drag to move this end, and every end it meets') + c(mid, 'm', ' is-mid', 'Drag to bend it in two here');
    svg.appendChild(g);
  }
  // The handles of the conductor selected (wiring.js)
  function drawWiring() {
    const old = svg.querySelector('.sd-wire-ui');
    if (old) old.remove();
    const html = cam ? wiring.handlesSvg() : '';
    if (!html) return;
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    el.setAttribute('class', 'sd-rt-handles sd-wire-ui');
    el.innerHTML = html;
    svg.appendChild(el);
  }
  // The handles of the mark or section line selected (draft.js)
  function drawDraft() {
    const old = svg.querySelector('.sd-draft-ui');
    if (old) old.remove();
    const html = cam ? draft.handlesSvg() : '';
    if (!html) return;
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    el.setAttribute('class', 'sd-grips sd-draft-ui');
    el.innerHTML = html;
    svg.appendChild(el);
  }
  const PIN = 'M9 3h6l-1 6 4 4v2h-5v6l-1 1-1-1v-6H6v-2l4-4z';
  /* ---- Pins (pins.js): a small pin on each thing pinned itself, on the plan ---- */
  function drawPins() {
    const old = svg.querySelector('.sd-pins');
    if (old) old.remove();
    if (!map || map.kind !== 'plan' || !cam) return;
    const at = [], d = app.d;
    for (const it of d.items) if (it.pin) at.push([it.x, it.y]);
    for (const y of d.yards) {
      if (y.pin) at.push([y.x, y.y]);
      for (const b of allBays(y)) {
        const B = app.S.bays.find(v => v.id === b.id);
        if (!B) continue;
        if (b.pin) at.push(B.F.toWorld([Math.max(0, ...b.eq.map(e => e.x)) + 1.5, 0, 0]));
        for (const e of b.eq) if (e.pin) at.push(B.F.toWorld([e.x, e.dy || 0, 0]));
      }
    }
    for (const w of d.wires || []) if (w.pin && app.S.wires[w.id]) { const r = app.S.wires[w.id].route; at.push(r[r.length >> 1]); }
    if (!at.length) return;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'), k = 0.62 / cam.z;
    g.setAttribute('class', 'sd-pins');
    g.innerHTML = at.map(p => { const q = map.toPaper(p[0], p[1]); return '<g transform="translate(' + q[0].toFixed(2) + ' ' + q[1].toFixed(2) + ') scale(' + k.toFixed(4) + ')"><circle r="13"/><path d="' + PIN + '" transform="translate(-9.6 -9.6) scale(.8)"/></g>'; }).join('');
    svg.appendChild(g);
  }
  /* ---- The gate: a wide band across the opening to pick it up by, and when it is selected a
     square at each end to stretch it (the other end stays put) ---- */
  function gateNow() {
    const g = app.S.site && app.S.site.gate;
    if (!g || !(app.d.site.gateW > 0)) return null;
    const gw = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]);
    return gw > 0.1 ? { side: g.side, edge: g.edge, a: g.a, b: g.b, gw } : null;
  }
  function drawGate() {
    const old = svg.querySelector('.sd-gate-ui');
    if (old) old.remove();
    const G = map && map.kind === 'plan' && !route && cam ? gateNow() : null;
    if (!G) return;
    const P = q => map.toPaper(q[0], q[1]), pa = P(G.a), pb = P(G.b);
    const ln = (cls, w, extra) => '<line class="' + cls + '" x1="' + pa[0].toFixed(2) + '" y1="' + pa[1].toFixed(2) + '" x2="' + pb[0].toFixed(2) + '" y2="' + pb[1].toFixed(2) + '" style="stroke-width:' + w + 'px"' + (extra || '') + '/>';
    let g = ln('sd-gate-hit', 12, ' data-o="gate"><title>Gate: drag to move it along the fence</title></line') ;
    if (app.sel === 'gate') {
      const sw = (1.4 / cam.z).toFixed(3), hs = (COARSE ? 9 : 5) / cam.z, cur = resizeCursor(pb[0] - pa[0], pb[1] - pa[1]);
      g += ln('sd-grip-box', sw, ' stroke-dasharray="' + (5 / cam.z).toFixed(2) + ' ' + (3 / cam.z).toFixed(2) + '"');
      for (const [k, p] of [['a', pa], ['b', pb]]) g += '<rect class="sd-grip" data-gg="' + k + '" x="' + (p[0] - hs).toFixed(2) + '" y="' + (p[1] - hs).toFixed(2) + '" width="' + (2 * hs).toFixed(3) + '" height="' + (2 * hs).toFixed(3) + '" style="stroke-width:' + sw + 'px;cursor:' + cur + '"><title>Drag to stretch the gate from this end</title></rect>';
    }
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    el.setAttribute('class', 'sd-grips sd-gate-ui');
    el.innerHTML = g;
    svg.appendChild(el);
  }

  /* ---- The land and the fence, when the site is selected: a square at each corner of the land,
     a dot at each corner of the fence (drag to move it, double-click to take it out), and a
     smaller dot in the middle of each side to pull a new corner out of (outline.js) ---- */
  function drawOutline() {
    const old = svg.querySelector('.sd-outline-ui');
    if (old) old.remove();
    if (!(app.sel === 'site' && map && map.kind === 'plan' && !route && cam && app.S.site)) return;
    const st = app.S.site, P = q => map.toPaper(q[0], q[1]), sw = (1.4 / cam.z).toFixed(3), hs = (COARSE ? 9 : 5) / cam.z, r = (COARSE ? 8 : 4.5) / cam.z;
    let g = '';
    const sides = (pg, which) => {
      for (let i = 0; i < pg.length; i++) {
        const a = pg[i], b = pg[(i + 1) % pg.length];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) * map.k * cam.z < 40) continue;   // too short on the screen
        const m = P([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
        g += '<circle class="sd-grip sd-om" data-om="' + which + ':' + i + '" cx="' + m[0].toFixed(2) + '" cy="' + m[1].toFixed(2) + '" r="' + (r * 0.7).toFixed(3) + '" style="stroke-width:' + sw + 'px"><title>Drag to add a corner to the ' + which + ' here</title></circle>';
      }
    };
    sides(st.boundary, 'land'); sides(st.fence, 'fence');
    st.boundary.forEach((q, i) => { const p = P(q); g += '<rect class="sd-grip sd-oc is-land" data-oc="land:' + i + '" x="' + (p[0] - hs).toFixed(2) + '" y="' + (p[1] - hs).toFixed(2) + '" width="' + (2 * hs).toFixed(3) + '" height="' + (2 * hs).toFixed(3) + '" style="stroke-width:' + sw + 'px"><title>Land corner ' + (i + 1) + ': drag to move it (Alt: off the grid), double-click to take it out</title></rect>'; });
    st.fence.forEach((q, i) => { const p = P(q); g += '<circle class="sd-grip sd-oc" data-oc="fence:' + i + '" cx="' + p[0].toFixed(2) + '" cy="' + p[1].toFixed(2) + '" r="' + r.toFixed(3) + '" style="stroke-width:' + sw + 'px"><title>Fence corner ' + (i + 1) + ': drag to move it (Alt: off the grid), double-click to take it out</title></circle>'; });
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    el.setAttribute('class', 'sd-grips sd-outline-ui');
    el.innerHTML = g;
    svg.appendChild(el);
  }
  // The outline where a drag would leave it
  function outlineGhost(res) {
    const P = q => map.toPaper(q[0], q[1]).map(v => v.toFixed(2)).join(',');
    return '<polygon class="sd-ghost' + (res.bad ? ' sd-ghost-bad' : '') + '" points="' + res.pg.map(P).join(' ') + '" style="stroke-width:' + (1.6 / cam.z).toFixed(3) + 'px"/>';
  }

  /* ---- Plant handles (grips.js) ---- */
  let grip = null;           // the selected item's handles: { F, kind: 'plan' | 'elev' }
  // The cursor for a handle that stretches along paper direction (dx, dy)
  function resizeCursor(dx, dy) {
    const a = ((Math.atan2(dy, dx) * 180 / Math.PI) % 180 + 180) % 180;
    return a < 22.5 || a >= 157.5 ? 'ew-resize' : a < 67.5 ? 'nwse-resize' : a < 112.5 ? 'ns-resize' : 'nesw-resize';
  }
  // A corner always sizes on the slant, whatever the box's proportions: ↘↖ or ↙↗ by the quarter it is in
  function cornerCursor(dx, dy) { return dx * dy > 0 ? 'nwse-resize' : 'nesw-resize'; }
  function drawGrips() {
    const old = svg.querySelector('.sd-grips');
    if (old) old.remove();
    grip = null;
    const it = app.sel && map && !route && map.kind !== 'sld' ? app.d.items.find(i => i.id === app.sel) : null;
    const R = it && GR.gripsOf(it) && app.S.items[it.id];
    const F = R && GR.gripFrame(R);
    if (!F || !cam) return;
    // A finger needs a bigger target than a mouse
    const sw = (1.4 / cam.z).toFixed(3), hs = (COARSE ? 9 : 5) / cam.z, P = q => map.toPaper(q[0], q[1]);
    const sq = (p, k, cur, tip) => '<rect class="sd-grip" data-g="' + k + '" x="' + (p[0] - hs).toFixed(2) + '" y="' + (p[1] - hs).toFixed(2) + '" width="' + (2 * hs).toFixed(3) + '" height="' + (2 * hs).toFixed(3) + '" style="stroke-width:' + sw + 'px;cursor:' + cur + '"><title>' + tip + '</title></rect>';
    let g = '';
    if (map.kind === 'plan') {
      if (!F.G.x && !F.G.y && !F.G.rot) return;
      const b = F.box, W = (u, v) => P(GR.toWorld(F, u, v));
      const corners = [W(b.x0, b.y0), W(b.x1, b.y0), W(b.x1, b.y1), W(b.x0, b.y1)];
      g += '<polygon class="sd-grip-box" points="' + corners.map(q => q[0].toFixed(2) + ',' + q[1].toFixed(2)).join(' ') + '" style="stroke-width:' + sw + 'px;stroke-dasharray:' + (5 / cam.z).toFixed(2) + ' ' + (3 / cam.z).toFixed(2) + '"/>';
      const c0 = W((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
      for (const H of GR.planHandles(F)) {
        const p = W(H.at[0], H.at[1]), cur = (H.k.length > 2 ? cornerCursor : resizeCursor)(p[0] - c0[0], p[1] - c0[1]);
        const what = H.k.length > 2 ? 'Drag to size it from this corner' : 'Drag to stretch it from this side';
        g += sq(p, H.k, cur, what + ' (Alt: about its middle)');
      }
      if (F.G.rot) {
        const q = GR.rotHandle(F, pxM(26)), pr = W(q[0], q[1]), pe = W(q[0], b.y1);
        g += '<line class="sd-grip-stem" x1="' + pe[0].toFixed(2) + '" y1="' + pe[1].toFixed(2) + '" x2="' + pr[0].toFixed(2) + '" y2="' + pr[1].toFixed(2) + '" style="stroke-width:' + sw + 'px"/>';
        g += '<circle class="sd-grip sd-grip-rot" data-g="r" cx="' + pr[0].toFixed(2) + '" cy="' + pr[1].toFixed(2) + '" r="' + (hs * 1.15).toFixed(3) + '" style="stroke-width:' + sw + 'px"><title>Drag to turn it, by 15° (Alt: by 1°)</title></circle>';
      }
      grip = { F, kind: 'plan' };
    } else {
      // An elevation: the height, where the item is drawn in it
      const o = elevOrigin(map), nodes = idx.get(F.id) || [];
      if (!F.G.z || !o || !nodes.length) return;
      const h = map.V.h, u = (F.c[0] - o[0]) * h[0] + (F.c[1] - o[1]) * h[1];
      const p = map.toPaper(u, F.top);
      let x0 = Infinity, x1 = -Infinity;
      for (const n of nodes) { try { const bb = n.getBBox(); if (bb.width || bb.height) { x0 = Math.min(x0, bb.x); x1 = Math.max(x1, bb.x + bb.width); } } catch (_) { /* not drawn */ } }
      if (isFinite(x0)) g += '<line class="sd-grip-box" x1="' + x0.toFixed(2) + '" y1="' + p[1].toFixed(2) + '" x2="' + x1.toFixed(2) + '" y2="' + p[1].toFixed(2) + '" style="stroke-width:' + sw + 'px;stroke-dasharray:' + (5 / cam.z).toFixed(2) + ' ' + (3 / cam.z).toFixed(2) + '"/>';
      g += sq(p, 'z', 'ns-resize', 'Drag to set its height');
      grip = { F, kind: 'elev', u };
    }
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    el.setAttribute('class', 'sd-grips');
    el.innerHTML = g;
    svg.appendChild(el);
  }
  function gripMove(G, e) {
    const F = G.F, m = toModel(e.clientX, e.clientY);
    let res;
    if (G.k === 'z') res = GR.dragHeight(F, F.P[F.G.z.k], m[1] - G.m0[1]);
    else res = GR.dragPlan(F, G.k, m, { mid: e.altKey, free: e.altKey });
    G.res = res;
    const key = JSON.stringify(res);
    if (key !== G.key) {
      G.key = key;
      // The item as it would be, drawn over the sheet in place of the one there
      const nd = GR.grippedItem(F.it, res);
      let g = '';
      try { g = ghostSvg(layoutItem(app.d, nd), map, [F.id]); } catch (err) { console.error(err); }
      for (const n of idx.get(F.id) || []) n.classList.add('is-ghosted');
      G.ghost = g;
    }
    ghost(G.ghost + tipAt(e, res.label));
  }
  // A line by the pointer: right of it, or left of it where a panel would cover it
  function tipAt(e, msg, bad = false) {
    const p = toPaper(e.clientX, e.clientY), fs = 12 / cam.z;
    const hr = host.getBoundingClientRect(), left = e.clientX + 18 + msg.length * 6.6 > hr.right - insets().r + 12;
    return '<text class="sd-ghost-t' + (bad ? ' sd-ghost-tbad' : '') + '" x="' + (p[0] + (left ? -1 : 1) * fs).toFixed(2) + '" y="' + (p[1] - fs).toFixed(2) + '" text-anchor="' + (left ? 'end' : 'start') + '" style="font-size:' + fs.toFixed(3) + 'px;stroke-width:' + (fs * 0.28).toFixed(3) + 'px">' + esc(msg) + '</text>';
  }
  function handleMove(G, e) {
    const m = toModel(e.clientX, e.clientY), H = handles;
    const meet = G.k === 'm' ? [H.id] : app.d.items.filter(i => i.type === H.type && NET.endsOf(i).some(q => Math.hypot(q[0] - G.from[0], q[1] - G.from[1]) < NET.TOL)).map(i => i.id);
    const s = snapAt(m, null, e.altKey, meet);
    G.to = s.p;
    let g = '';
    const from = G.from, to = s.p, type = H.type, id = H.id;
    g += netPreview(G.k + from.join() + '>' + to.join(), G.k === 'm'
      ? nd => { const m = NET.splitRoute(nd, id, from); if (m) NET.moveNode(nd, type, m, to); }
      : nd => NET.moveNode(nd, type, from, to));
    if (G.k === 'm') g += band(H.e[0], s.p, 0.01) + band(s.p, H.e[1], 0.01);
    else for (const mid of meet) {
      const it = app.d.items.find(i => i.id === mid), q = NET.endsOf(it), far = Math.hypot(q[0][0] - G.from[0], q[0][1] - G.from[1]) < NET.TOL ? q[1] : q[0];
      g += band(far, s.p, 0.01);
    }
    g += dot(s.p, s.kind ? 'is-join' : '') + label(s.p, enText(app.d, s.p) + joinWord(s));
    ghost(g);
  }

  /* ---- Wires on the single line diagram ----
     A port at the free end of each bay and at each winding nothing feeds yet. A drag from one draws
     a wire to the pointer; what it would connect to lights up, the diagram as it would be is drawn
     faintly, and a line by the pointer says what it makes (app.previewWire). Release connects. */
  const SVGNS = 'http://www.w3.org/2000/svg';
  function drawPorts() {
    if (!svg) return;
    let g = svg.querySelector('.sd-ports');
    const H = map && map.kind === 'sld' ? map.sld : null;
    if (!H || (!H.ends.length && !H.terms.length)) { if (g) g.remove(); return; }
    if (!g) { g = document.createElementNS(SVGNS, 'g'); g.setAttribute('class', 'sd-ports'); svg.insertBefore(g, svg.querySelector('.sd-overlay')); }
    const r = ((COARSE ? 7 : 4.5) / cam.z).toFixed(3), out = [];
    const port = (key, x, y, tip) => { const p = map.toPaper(x, y); out.push('<circle class="sd-port" data-port="' + esc(key) + '" cx="' + p[0].toFixed(2) + '" cy="' + p[1].toFixed(2) + '" r="' + r + '"><title>' + tip + '</title></circle>'); };
    for (const E of H.ends) if (E.mode === 'free') port('end:' + E.bay, E.x, E.y, 'Drag to connect this bay: to plant, a busbar or the end of another bay');
    for (const T of H.terms) port('term:' + T.item + ':' + T.w, T.x, T.y, 'Drag to a busbar, the end of a bay or another winding');
    g.innerHTML = out.join('');
  }
  function wireMove(G, e) {
    const at = dropSpot(e.clientX, e.clientY), r = app.previewWire(G.from, at), p = toPaper(e.clientX, e.clientY);
    const ok = r.warn == null;
    light(ok && r.target ? owners(r.target) : []);
    let g = ok ? sldPreview(r) : (sldPreview(null), '');
    g += '<line class="sd-wire' + (r.warn ? ' is-bad' : '') + '" x1="' + G.a[0].toFixed(2) + '" y1="' + G.a[1].toFixed(2) + '" x2="' + p[0].toFixed(2) + '" y2="' + p[1].toFixed(2) + '"/>';
    const msg = ok ? r.text : r.warn || (G.from.kind === 'end' ? 'To plant, a busbar or the end of another bay' : 'To a busbar, the free end of a bay or another winding');
    if (msg) g += tipAt(e, msg).replace('class="sd-ghost-t"', 'class="sd-ghost-t' + (r.warn ? ' sd-ghost-tbad' : '') + '"');
    ghost(g);
  }

  /* ---- A change previewed on the single line diagram ----
     The diagram as the change would leave it, over the one on screen (sheet.js sldGhost): what is
     new in the preview's colour, what moves or is numbered afresh fainter at its new place, and the
     shapes on screen that show where those were faded meanwhile. One preview result (app.js
     sldPreview) is drawn once, however often the pointer moves over the same target. */
  const ghCache = new WeakMap();
  let ghDim = [], ghFor = null;
  function sldPreview(r) {
    // (its verdict on its way: what was shown stays until it is in)
    if (r && r.wait && r.warn == null && map && map.kind === 'sld') return ghFor && ghFor.map === map ? ghFor.svg : '';
    if (!r || !r.S || !r.d || !map || map.kind !== 'sld') {
      for (const n of ghDim) n.classList.remove('is-ghosted');
      ghDim = []; ghFor = null;
      return '';
    }
    let gh = ghCache.get(r);
    if (!gh || gh.map !== map) {
      try { gh = Object.assign(sldGhost(map, r.S, r.d, r.anchor || null, r.ids || []), { map }); } catch (err) { console.error(err); gh = { svg: '', dim: [], map }; }
      ghCache.set(r, gh);
    }
    if (ghFor !== gh || ghDim.some(n => !n.isConnected)) {
      for (const n of ghDim) n.classList.remove('is-ghosted');
      ghDim = [];
      for (const id of gh.dim) for (const n of idx.get(id) || []) { n.classList.add('is-ghosted'); ghDim.push(n); }
      ghFor = gh;
    }
    return gh.svg;
  }

  /* ---- Drop from the Components panel ----
     While a part is dragged over the drawing, what it would make is drawn where it would land:
     the equipment in its bay at the place it takes (and what it pushes along, fainter), a bay at
     its column, plant at the pointer. The bay or switchyard it goes into lights up, and a line
     by the pointer says where it goes, or why it cannot go there. */
  const DT = PART_MIME;
  let dropRaf = 0, dropEv = null, dropKey = '', dropRes = null, dropLit = [];
  function dropSpot(x, y) {
    const m = toModel(x, y);
    const hit = document.elementFromPoint(x, y);
    const t = hit && hit.closest && host.contains(hit) ? hit.closest('[data-o]') : null;
    return { m, o: t ? t.getAttribute('data-o') : null, kind: map.kind, secBay: map.V && map.V.bay ? map.V.bay.id : null };
  }
  function light(ids) {
    for (const n of dropLit) n.classList.remove('is-target');
    dropLit = [];
    for (const id of ids) for (const n of idx.get(id) || []) { n.classList.add('is-target'); dropLit.push(n); }
  }
  // What a drop would make, drawn once for each answer however often the pointer moves
  const drawnDrop = new WeakMap();
  function dropGhost(r) {
    const k = drawnDrop.get(r);
    if (k && k.map === map) return k.svg;
    const g = ghostSvg(r.S, map, r.ids, r.moved, r.d, r.id);
    drawnDrop.set(r, { map, svg: g });
    return g;
  }
  // The drawing of an answer: its own, or until its verdict is in, what can be said of it already
  function shownDrop(r) {
    const L = r.wait && r.last && r.last.warn == null ? r.last : null;
    if (map.kind === 'sld') return sldPreview(r);
    if (r.S) return dropGhost(r);
    if (!L || !L.S) return r.spot ? stripGhost(r) : '';
    // What it was a moment ago, brought under the pointer
    const a = L.at && r.at && map.kind === 'plan' ? map.toPaper(L.at[0], L.at[1]) : null, b = a && map.toPaper(r.at[0], r.at[1]);
    return a ? '<g transform="translate(' + (b[0] - a[0]).toFixed(3) + ' ' + (b[1] - a[1]).toFixed(3) + ')">' + dropGhost(L) + '</g>' : dropGhost(L);
  }
  // A verdict is in (app.js lookFor): what waited for it is looked at again, where the pointer is
  function lookAgain() {
    if (dropEv) { dropKey = ''; if (!dropRaf) dropRaf = requestAnimationFrame(showDrop); }
    else if (gest && gest.moved && lastMove) onMove(lastMove);
    else if (wiring.on) wiring.draw();
  }
  // A line by the pointer: where the part goes, or why it cannot go there
  function dropWords(msg, p, x, warn) {
    if (!msg) return '';
    // Right of the pointer, or left of it where a panel would cover it
    const fs = 12 / cam.z, hr = host.getBoundingClientRect(), left = x + 18 + msg.length * 6.6 > hr.right - insets().r + 12;
    return '<text class="sd-ghost-t' + (warn ? ' sd-ghost-tbad' : '') + '" x="' + (p[0] + (left ? -1 : 1) * fs * 1.4).toFixed(2) + '" y="' + (p[1] - fs * 1.2).toFixed(2) + '" text-anchor="' + (left ? 'end' : 'start') + '" style="font-size:' + fs.toFixed(3) + 'px;stroke-width:' + (fs * 0.28).toFixed(3) + 'px">' + esc(msg) + '</text>';
  }
  function showDrop() {
    dropRaf = 0;
    const e = dropEv, part = dragging.part;
    if (!e || !part || !map) return;
    const at = dropSpot(e.x, e.y);
    const key = JSON.stringify([part, at.o, Math.round(at.m[0] / 0.05), Math.round(at.m[1] / 0.05), map.kind]);
    if (key !== dropKey) { dropKey = key; dropRes = app.previewDrop(part, at); }
    // (while the verdict here is on its way: the last one on the same place, app.js lookFor)
    const r = dropRes, L = r.wait && r.last || null, warn = r.warn || (L && L.warn) || '', p = toPaper(e.x, e.y);
    // (a conductor: the connection points it can start at are marked all the while)
    let g = part.kind === 'wire' ? wiring.marks(part.type) : '';
    if (warn) { light([]); sldPreview(null); }
    else { light(r.target ? owners(r.target) : []); g += shownDrop(r); }
    ghost(g + dropWords(warn || r.text, p, e.x, !!warn));
  }
  /* Let go: what the drag showed stays where it is, drawn as it will be, while the change is made
     behind it (app.js app.soon). act() makes it; tidy() takes away what the drag left, just before
     the new drawing comes in its place. */
  function land(act, tidy) {
    host.classList.add('is-landing');
    app.soon(act, () => { host.classList.remove('is-landing'); if (tidy) tidy(); });
  }
  function endDrop() {
    if (dropRaf) cancelAnimationFrame(dropRaf);
    dropRaf = 0; dropEv = null; dropKey = ''; dropRes = null;
    host.classList.remove('is-drop');
    light([]); sldPreview(null); ghost('');
  }
  host.addEventListener('dragover', e => {
    if (!map || ![...e.dataTransfer.types].includes(DT)) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    host.classList.add('is-drop');
    dropEv = { x: e.clientX, y: e.clientY };
    if (!dropRaf) dropRaf = requestAnimationFrame(showDrop);
  });
  host.addEventListener('dragleave', e => { if (!e.relatedTarget || !host.contains(e.relatedTarget)) endDrop(); });
  const dragDone = () => { endDrop(); document.body.classList.remove('is-part-drag'); };
  window.addEventListener('dragend', dragDone);
  host.addEventListener('drop', e => {
    dragDone();
    if (!map) return;
    let part;
    try { part = JSON.parse(e.dataTransfer.getData(DT)); } catch (_) { return; }
    if (!part) return;
    e.preventDefault();
    const at = dropSpot(e.clientX, e.clientY), v = app.previewDrop(part, at);
    if (v.warn) { app.dropPart(part, at); return; }
    // (let go before anything could be drawn of it: the words say where it is going)
    ghost(shownDrop(v) || dropWords(v.text, toPaper(e.clientX, e.clientY), e.clientX, false));
    land(() => app.dropPart(part, at), () => { sldPreview(null); ghost(''); });
  });

  /* ---- Drawing on the sheets ---- */
  const wiring = createWiring(app, { host, toModel, tipAt, ghost, sldPreview, coarse: COARSE, stopTools: () => { draft.stop(); stopRoute(); }, handles: () => { if (svg && cam) drawHandles(); }, get map() { return map; }, get zoom() { return cam ? cam.z : 1; } });
  const draft = createDraft(app, { host, toModel, toPaper, tipAt, ghost, viewId, stopRoute: () => { stopRoute(); wiring.stop(); }, handles: () => { if (svg && cam) drawHandles(); }, get map() { return map; }, get zoom() { return cam ? cam.z : 1; } });

  new ResizeObserver(() => { if (cam && !host.hidden) commitCam(); }).observe(host);

  return {
    render, current, lookAgain, prepare, freshen, hold: on => { held = on; }, busy: () => !!(gest || dropEv), fit: () => fit(), mark, insets, startRoute, stopRoute: () => { stopRoute(); wiring.stop(); }, draft, wiring, viewId,
    // Esc: the box open by the pointer, a point set, then the tool itself
    toolEsc: () => draft.esc() || routeEsc() || wiring.esc(),
    centre: () => map && cam ? map.toModel(cam.cx, cam.cy) : null,
    get drawing() { return route ? route.type : null; },
    zoom: f => zoomAt(f),
    get map() { return map; },
    // A bay's local x at a model point on the plan (for a drop into a bay)
    bayX(bayId, m, kind) {
      const b = app.S.bays.find(v => v.id === bayId);
      if (!b) return null;
      kind = kind || map.kind;
      if (kind === 'sec') return m[0];
      if (kind === 'sld') return null;
      return (m[0] - b.F.origin[0]) * Math.cos(b.F.yaw) + (m[1] - b.F.origin[1]) * Math.sin(b.F.yaw);
    },
    svgString: () => svg ? svg.outerHTML : '',
  };
}

export const PART_MIME = 'application/x-sd-part';
// The part a drag from the Components panel carries: a drag's data cannot be read until the drop
export const dragging = { part: null };
export function partLabel(type) { const d = DEFS[type]; return d ? d.short || d.name : type; }
