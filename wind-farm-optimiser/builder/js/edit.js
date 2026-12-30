/* Drawing and moving by hand: what a press on the picture does under each tool, handles, snapping and keys */
import { esc, num, short, toast } from '../../../farm-kit/builder-shell.js';
import { AREAS, LINES, add, centre, item, move, names, turbs } from './state.js';
import { partOf, svg as partSvg } from './parts/index.js';
const FL = window.FarmLand;
const D2R = Math.PI / 180, r1 = v => Math.round(v * 10) / 10, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function createEdit(app) {
  // tool: null for choosing and moving, or { part, kind, pts, stay }
  const E = { tool: null, at: null, guide: null, drag: null, measured: null };
  const M = () => app.map, d = () => app.d, px = v => v / M().V.s;

  /* ── Tools ── */
  E.start = (part, stay = true) => {
    if (part.act) { app.act(part.act); return; }
    if (!app.d.at && part.k !== 'ring' && part.tool !== 'measure') { toast('Draw the boundary first.', 'warn'); return; }
    if (part.place === 'snap' && !turbs(d()).length) { toast('Place a turbine first.', 'warn'); return; }
    E.tool = { part, kind: part.place, pts: [], stay }; E.measured = null; app.sel = null; if (app.view === 'section' || app.view === '3d') app.show('plan');
    if ((part.k === 'home' || part.k === 'ring') && app.view !== 'map') app.show('map'); app.onTool(); app.map.draw();
  };
  E.stop = () => { if (!E.tool && !E.measured) return false; E.tool = null; E.measured = null; E.guide = null; app.onTool(); app.map.draw(); return true; };
  E.back = () => { const t = E.tool; if (t && t.pts.length) { t.pts.pop(); app.onTool(); app.map.draw(); return true; } return false; };
  E.hint = () => { const t = E.tool; if (!t) return null; const n = t.pts.length, need = t.kind === 'area' ? 3 : 2; return { name: t.part.name, note: t.kind === 'area' || t.kind === 'line' ? (n ? `${n} point${n > 1 ? 's' : ''}${n > 1 ? ', ' + num(run(t.pts)) + ' m' : ''}` : '') : t.kind === 'snap' ? 'On a turbine' : '', finish: (t.kind === 'area' || t.kind === 'line') && n >= need }; };
  const run = p => FL.length(p);

  /* ── Snapping ── */
  function corners(not) { const c = []; d().rings.forEach(r => r.forEach(p => { if (p !== not) c.push(p); })); d().items.forEach(q => { if (q.p) q.p.forEach(p => { if (p !== not) c.push(p); }); else if (q !== not) c.push([q.x, q.y]); }); if (d().hub) c.push([d().hub.x, d().hub.y]); return c; }
  E.snap = (w, not, alt) => {
    E.guide = null; const s = app.view === 'map' ? (app.ui.snapMap || 'corners') : (app.ui.snap || 'auto'); if (alt || s === 'off' || !app.proj) return [r1(w[0]), r1(w[1])];
    if (+s > 0) return [Math.round(w[0] / s) * s, Math.round(w[1] / s) * s];
    let best = null, C = corners(not), t = E.tool; if (t && t.pts.length > 2 && t.kind === 'area') C = C.concat([t.pts[0]]);
    C.forEach(p => { const q = dist(p, w); if (q < px(9) && (!best || q < best.q)) best = { p, q }; }); if (best) { E.guide = { p: best.p }; return best.p.slice(); }
    const out = [Math.round(w[0]), Math.round(w[1])]; if (s === 'corners') return out;
    // In line with a neighbour, north to south or west to east
    let ax = null, ay = null; C.forEach(p => { if (dist(p, w) > px(420)) return; const x = Math.abs(p[0] - w[0]), y = Math.abs(p[1] - w[1]); if (x < px(6) && (!ax || x < ax.q)) ax = { p, q: x }; if (y < px(6) && (!ay || y < ay.q)) ay = { p, q: y }; });
    if (ax) out[0] = ax.p[0]; if (ay) out[1] = ay.p[1]; if (ax || ay) E.guide = { x: ax && ax.p, y: ay && ay.p }; return out;
  };

  /* ── What is under the pointer ── */
  const reach = e => px(e && e.pointerType === 'touch' ? 18 : 10);
  E.handles = () => {
    const s = app.sel, out = [], ring = (r, i, own) => r.forEach((p, j) => { out.push({ at: p, ring: i, j, own, on: s && s.ring === i && s.pt === j }); const q = r[(j + 1) % r.length]; if (dist(p, q) * M().V.s > 46) out.push({ at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], ring: i, j, mid: true }); });
    if (E.tool) return out;
    if (app.view === 'map' && app.ui.points) d().rings.forEach((r, i) => ring(r, i));
    if (s && s.ring != null && d().rings[s.ring] && !(app.view === 'map' && app.ui.points)) ring(d().rings[s.ring], s.ring);
    const q = s && s.id && item(d(), s.id); if (!q || q.lock) return out;
    if (q.p) q.p.forEach((p, j) => { out.push({ at: p, id: q.id, j, on: s.pt === j }); const b = q.p[j + 1] || (AREAS[q.k] ? q.p[0] : null); if (b && dist(p, b) * M().V.s > 46) out.push({ at: [(p[0] + b[0]) / 2, (p[1] + b[1]) / 2], id: q.id, j, mid: true }); });
    const b = boxOf(q); if (b && b.l * M().V.s > 24) { b.pts.forEach((p, j) => out.push({ at: p, id: q.id, box: j })); const a = b.ang * D2R, u = b.l / 2 + px(26); out.push({ at: [b.cx + Math.cos(a) * u, b.cy + Math.sin(a) * u], id: q.id, turn: true }); }
    return out;
  };
  // The box a part has on the ground: a yard's own, or a turbine's crane pad where it can be seen
  function boxOf(q) { if (q.k === 'sw' || q.k === 'bat') return { cx: q.x, cy: q.y, l: q.l, w: q.w, ang: q.a || 0, pts: app.E.corners(q) }; if (q.k === 'wt' && (app.view === 'earth' || app.sel.sub === 'pad')) { const p = app.E.padOf(q.id); if (p) return { cx: p.cx, cy: p.cy, l: p.l, w: p.w, ang: p.ang, side: p.side, pts: app.E.corners({ x: p.cx, y: p.cy, l: p.l, w: p.w, a: p.ang }) }; } return null; }
  E.boxOf = boxOf;
  E.hit = (w, e) => {
    const R = reach(e); let best = null; const take = (o, q) => { if (!best || q < best.q) best = { ...o, q }; };
    E.handles().forEach(h => { const q = dist(h.at, w); if (q < R * (h.mid ? 0.8 : 1)) take({ handle: h }, q - (h.mid ? 0 : px(2))); }); if (best) return best;
    if (d().hub && dist([d().hub.x, d().hub.y], w) < R * 1.3) take({ hub: true }, dist([d().hub.x, d().hub.y], w));
    d().items.forEach(q => { if (q.p) return; const g = dist([q.x, q.y], w); let r = R * 1.1; if (q.k === 'sw' || q.k === 'bat') { if (FL.inside([app.E.corners(q)], w[0], w[1])) r = Infinity; } if (g < r) take({ id: q.id }, Math.min(g, px(30))); }); if (best) return best;
    if (app.view !== 'map' && app.E.R) app.E.R.pads.forEach((p, i) => { if (p.l * M().V.s > 16 && FL.inside([app.E.corners({ x: p.cx, y: p.cy, l: p.l, w: p.w, a: p.ang })], w[0], w[1])) take({ id: app.E.R.ids[i], sub: 'pad' }, 0); }); if (best) return best;
    d().items.forEach(q => { if (LINES[q.k] && FL.lineDist(w[0], w[1], q.p, false) < Math.max(R * 0.8, (q.w || 5) / 2)) take({ id: q.id }, FL.lineDist(w[0], w[1], q.p, false)); }); if (best) return best;
    d().rings.forEach((r, i) => { const q = FL.lineDist(w[0], w[1], r, true); if (q < R * 0.8 && app.view === 'map') take({ ring: i }, q); });
    d().items.forEach(q => { if (AREAS[q.k] && (FL.lineDist(w[0], w[1], q.p, true) < R * 0.8 || FL.inside([q.p], w[0], w[1]))) take({ id: q.id }, 1e6 + Math.abs(FL.area(q.p)) / 1e6); }); if (best) return best;
    if (app.view === 'plan' && app.E.R) { let b = null; app.E.R.roads.forEach(r => { const q = FL.lineDist(w[0], w[1], r.path, false); if (q < R * 0.7 && (!b || q < b.q)) b = { circuit: r.circuit, q }; }); if (b && b.circuit >= 0) take(b, b.q); }
    return best;
  };
  const sameSel = (a, b) => a && b && a.id === b.id && a.ring === b.ring && !!a.hub === !!b.hub && a.circuit === b.circuit;
  E.pick = s => { app.sel = s; app.onSel(); app.map.draw(); };

  /* ── The pointer ── */
  E.down = (e, w, p) => {
    void p; E.at = w; const t = E.tool;
    if (t) { if (t.kind === 'box') { t.pts = [E.snap(w)]; t.live = true; return true; } return false; }
    if (E.measured) { E.measured = null; }
    const h = E.hit(w, e); if (!h) return false;
    if (h.handle) { grab(h.handle, w); return true; }
    const s = h.hub ? { hub: true } : h.ring != null ? { ring: h.ring } : h.circuit != null ? { circuit: h.circuit } : { id: h.id, sub: h.sub || (app.view === 'earth' && item(d(), h.id).k === 'wt' ? 'pad' : undefined) };
    // On a phone a first press only chooses, so a finger that pans never drags a part away
    const was = sameSel(app.sel, s) && (app.sel.sub || null) === (s.sub || null); if (e.pointerType === 'touch' && !was) { E.press = s; return false; }
    if (!was) E.pick(s); if (s.circuit != null || s.ring != null) return true;
    const q = s.id && item(d(), s.id); if (q && q.lock) return true;
    E.drag = { kind: 'move', s, from: w, tag: 'move' + Date.now(), start: s.hub ? [d().hub.x, d().hub.y] : q.p ? JSON.stringify(q.p) : [q.x, q.y] }; if (s.sub === 'pad') { const b = boxOf(q); if (b) { E.drag.kind = 'pad'; E.drag.start = [b.cx, b.cy]; } } return true;
  };
  function grab(h, w) {
    const tag = 'h' + Date.now(); if (h.mid) { const list = h.id ? item(d(), h.id).p : d().rings[h.ring]; list.splice(h.j + 1, 0, h.at.map(r1)); h = { ...h, j: h.j + 1, mid: false }; }
    if (h.j != null) app.sel = h.id ? { id: h.id, pt: h.j } : { ring: h.ring, pt: h.j };
    E.drag = { kind: h.turn ? 'turn' : h.box != null ? 'size' : 'point', h, from: w, tag, was: h.j != null ? (h.id ? item(d(), h.id).p : d().rings[h.ring]).map(q => q.slice()) : null }; if (h.id && (h.turn || h.box != null)) E.drag.box = boxOf(item(d(), h.id)); app.onSel();
  }
  E.move = (e, w, p, dragging) => {
    void p; E.at = w; app.onPointer(w); const t = E.tool, g = E.drag;
    if (t) { E.at = t.live || t.kind !== 'snap' ? E.snap(w, null, e.altKey) : w; if (t.live) t.pts[1] = E.at; app.map.draw(); return; }
    if (g && dragging) { g.on = true; step(g, w, e); app.map.host.classList.add('is-dragging'); app.map.draw(); app.live(g.tag); return; }
    if (!g && e.pointerType === 'mouse') { const h = E.hit(w, e); app.map.host.style.cursor = h ? (h.handle ? 'crosshair' : 'pointer') : ''; const k = h && h.id ? h.id : null; if (k !== E.over_) { E.over_ = k; app.onHover(k); } }
  };
  function step(g, w, e) {
    const s = g.s, dx = w[0] - g.from[0], dy = w[1] - g.from[1];
    if (g.kind === 'move') {
      if (s.hub) { const p = E.snap([g.start[0] + dx, g.start[1] + dy], null, e.altKey); d().hub = { x: p[0], y: p[1] }; return; }
      const q = item(d(), s.id); if (!q) return;
      if (q.p) { q.p = JSON.parse(g.start).map(p => [r1(p[0] + dx), r1(p[1] + dy)]); return; }
      const p = E.snap([g.start[0] + dx, g.start[1] + dy], q, e.altKey); move(q, p[0] - q.x, p[1] - q.y); q.x = p[0]; q.y = p[1]; delete q.auto; return;
    }
    if (g.kind === 'pad') { const q = item(d(), s.id), b = boxOf(q); if (!b) return; q.pad = { ...(q.pad || {}), ang: b.ang, side: b.side, cx: r1(g.start[0] + dx), cy: r1(g.start[1] + dy) }; delete q.auto; return; }
    if (g.kind === 'point') { const list = g.h.id ? item(d(), g.h.id).p : d().rings[g.h.ring], p = list[g.h.j]; list[g.h.j] = E.snap(w, p, e.altKey); return; }
    const q = item(d(), g.h.id), b = g.box; if (!q || !b) return; const a = Math.atan2(w[1] - b.cy, w[0] - b.cx) / D2R;
    if (g.kind === 'turn') { const v = ((Math.round(a / (e.shiftKey ? 15 : 1)) * (e.shiftKey ? 15 : 1)) % 360 + 360) % 360; setTurn(q, b, v); return; }
    const c = Math.cos(b.ang * D2R), n = Math.sin(b.ang * D2R), ux = w[0] - b.cx, uy = w[1] - b.cy, l = Math.max(5, Math.round(2 * Math.abs(ux * c + uy * n))), wd = Math.max(5, Math.round(2 * Math.abs(-ux * n + uy * c)));
    if (q.k === 'wt') { q.pad = { ...(q.pad || {}), ang: b.ang, side: b.side, l, w: wd }; delete q.auto; } else { q.l = l; q.w = wd; }
  }
  function setTurn(q, b, v) { if (q.k === 'wt') { let a = v, s = b ? b.side || 1 : 1; if (a >= 180) { a -= 180; } q.pad = { ...(q.pad || {}), ang: a, side: s }; delete q.pad.cx; delete q.pad.cy; delete q.auto; } else q.a = v; }
  E.up = (e, w, p, click, held) => {
    void p; void held; const t = E.tool, g = E.drag; E.drag = null; app.map.host.classList.remove('is-dragging');
    if (t) {
      if (t.kind === 'box') { t.live = false; const a = t.pts[0], b = E.snap(w); if (Math.abs(a[0] - b[0]) > 2 && Math.abs(a[1] - b[1]) > 2) finish([[Math.min(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.max(a[1], b[1])], [Math.min(a[0], b[0]), Math.max(a[1], b[1])]]); else { t.pts = []; app.map.draw(); } return; }
      if (click) press(w, e); return;
    }
    if (g && g.on) { if (g.kind === 'point' && (g.h.ring != null || (g.h.id && AREAS[item(d(), g.h.id).k]))) { const list = g.h.id ? item(d(), g.h.id).p : d().rings[g.h.ring]; if (FL.crosses(list)) { list.splice(0, list.length, ...g.was); toast('Those lines would cross.', 'warn'); } } E.guide = null; app.changed(g.tag); if (g.h && g.h.ring != null) app.landChanged(); return; }
    if (g && g.kind === 'point' && g.was && (g.h.id ? item(d(), g.h.id).p : d().rings[g.h.ring]).length !== g.was.length) { app.changed(g.tag); return; }
    if (!click) return;
    if (E.press) { const s = E.press; E.press = null; E.pick(s); return; }
    if (!g && !E.hit(w, e) && app.sel) E.pick(null);
  };
  E.cancel = () => { const g = E.drag; E.drag = null; E.press = null; if (E.tool && E.tool.live) { E.tool.live = false; E.tool.pts = []; } if (g && g.on) app.changed(g.tag); };
  let last = 0;
  function press(w, e) {
    const t = E.tool, part = t.part;
    
    const p = E.snap(w, null, e && e.altKey), twice = Date.now() - last < 380 && t.pts.length && dist(p, t.pts[t.pts.length - 1]) < px(8); last = Date.now();
    if (t.kind === 'snap') { const q = E.nearTurbine(w); if (!q) return; part.take(app, q, w[0], w[1]); delete q.auto; if (!t.stay) E.tool = null; app.sel = { id: q.id, sub: part.k }; app.changed(); app.onTool(); app.onSel(); return; }
    if (t.kind === 'point') { place(part, p); return; }
    if (twice) { E.finish(); return; }
    if (t.kind === 'area' && t.pts.length > 2 && dist(p, t.pts[0]) < px(10)) { E.finish(); return; }
    t.pts.push(p); if ((part.tool === 'row' || part.tool === 'section') && t.pts.length === 2) { E.finish(); return; } app.onTool(); app.map.draw();
  }
  E.nearTurbine = w => { let b = null; turbs(d()).forEach(q => { if (q.ghost) return; const g = dist([q.x, q.y], w); if (!b || g < b.g) b = { q, g }; }); return b && b.g < Math.max(px(120), 400) ? b.q : null; };
  function place(part, p) {
    if (part.k === 'hub') { d().hub = { x: p[0], y: p[1] }; if (!d().grid.mw) d().grid.mw = d().goal.mw || null; E.tool = null; app.sel = { hub: true }; app.changed(); app.onTool(); app.onSel(); app.landChanged(); return; }
    if (part.one) d().items = d().items.filter(q => q.k !== part.k);
    const q = add(d(), part.make(app, p[0], p[1])); app.sel = { id: q.id }; if (!E.tool || !E.tool.stay) E.tool = null; app.changed(); app.onTool(); app.onSel();
  }
  E.placeAt = (part, w) => { E.tool = { part, kind: part.place, pts: [], stay: false }; press(w, null); };
  E.finish = () => { const t = E.tool; if (!t) return; const p = t.pts.filter((q, i) => !i || dist(q, t.pts[i - 1]) > 0.5); if (p.length < (t.kind === 'area' ? 3 : 2)) return; finish(p); };
  function finish(p) {
    const t = E.tool, part = t.part;
    if ((t.kind === 'area' || t.kind === 'box') && FL.crosses(p)) { toast('Those lines cross. Take back the last point.', 'warn'); return; }
    if (part.tool === 'measure') { E.measured = p; E.tool = null; app.onTool(); app.map.draw(); return; }
    if (part.tool === 'section') { E.tool = null; app.onTool(); app.sectionLine(p); return; }
    if (part.tool === 'row') { E.tool = null; app.onTool(); app.rowFrom(p[0], p[1]); return; }
    if (part.k === 'ring') { p = app.anchor(p); d().rings.push(p); E.tool = null; app.sel = null; app.changed(); app.onTool(); app.onSel(); app.landChanged(true); return; }
    const q = add(d(), part.make(app, p)); t.pts = []; if (!t.stay || AREAS[q.k]) E.tool = null; app.sel = { id: q.id }; app.changed(); app.onTool(); app.onSel();
  }

  /* ── Acts on what is chosen ── */
  E.remove = () => {
    const s = app.sel; if (!s) return; if (s.ring != null) { const r = d().rings[s.ring]; if (s.pt != null && r.length > 3) { const k = r.slice(); k.splice(s.pt, 1); if (FL.crosses(k)) { toast('Those lines would cross.', 'warn'); return; } d().rings[s.ring] = k; app.sel = { ring: s.ring }; } else { d().rings.splice(s.ring, 1); app.sel = null; } app.changed(); app.onSel(); app.landChanged(); return; }
    if (s.hub) { d().hub = null; app.sel = null; app.changed(); app.onSel(); return; }
    const q = item(d(), s.id); if (!q) return; if (s.sub === 'pad') { delete q.pad; app.sel = { id: q.id }; app.changed(); app.onSel(); return; } if (s.sub === 'base') { delete q.base; app.sel = { id: q.id }; app.changed(); app.onSel(); return; }
    if (q.p && s.pt != null && q.p.length > (LINES[q.k] ? 2 : 3)) { q.p.splice(s.pt, 1); app.sel = { id: q.id }; app.changed(); app.onSel(); return; }
    d().items = d().items.filter(o => o !== q); app.sel = null; app.changed(); app.onSel();
  };
  E.copy = () => { const q = app.sel && app.sel.id && item(d(), app.sel.id); if (!q) return; const c = JSON.parse(JSON.stringify(q)); delete c.auto; delete c.lock; const s = q.k === 'wt' ? app.d.near * app.E.typeOf(q).rotor * 1.05 : Math.max(20, px(40)); move(c, s, 0); add(d(), c); if (d().items.filter(o => o.k === q.k).length > 1 && partOf(q).one) d().items = d().items.filter(o => o !== q); app.sel = { id: c.id }; app.changed(); app.onSel(); };
  E.lock = () => { const q = app.sel && app.sel.id && item(d(), app.sel.id); if (!q) return; if (q.lock) delete q.lock; else { q.lock = true; delete q.auto; } app.changed(); app.onSel(); };
  E.turn = (deg = 15) => { const s = app.sel, q = s && s.id && item(d(), s.id); if (!q || q.lock) return; if (q.p) { const c = centre(q), a = -deg * D2R, C = Math.cos(a), S = Math.sin(a); q.p = q.p.map(p => { const x = p[0] - c[0], y = p[1] - c[1]; return [r1(c[0] + x * C - y * S), r1(c[1] + x * S + y * C)]; }); } else if (q.k === 'wt') { const b = app.E.padOf(q.id); setTurn(q, b || { side: 1, ang: 0 }, (((b ? b.ang : 0) - deg) % 180 + 180) % 180); } else q.a = (((q.a || 0) - deg) % 360 + 360) % 360; app.changed('turn' + q.id); app.onSel(); };
  E.canTurn = q => !!q && (q.k === 'wt' || q.p || q.a != null || partOf(q).turns);
  E.nudge = (dx, dy) => { const s = app.sel; if (!s) return false; if (s.hub) { d().hub.x += dx; d().hub.y += dy; } else { const q = s.id && item(d(), s.id); if (!q || q.lock) return false; move(q, dx, dy); delete q.auto; } app.changed('nudge'); return true; };
  E.key = e => {
    const c = e.ctrlKey || e.metaKey, k = e.key;
    if (c && k.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) app.hist.redo(); else app.hist.undo(); return; }
    if (c && k.toLowerCase() === 'y') { e.preventDefault(); app.hist.redo(); return; } if (c && k.toLowerCase() === 'd') { e.preventDefault(); E.copy(); return; } if (c || e.altKey) return;
    if (k === 'Escape') { if (!E.stop() && app.sel) E.pick(null); return; } if (k === 'Enter' && E.tool) { E.finish(); return; }
    if ((k === 'Backspace' || k === 'Delete')) { if (E.tool) { if (E.back()) e.preventDefault(); } else if (app.sel) { e.preventDefault(); E.remove(); } return; }
    const a = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[k]; if (a) { const s = e.shiftKey ? 100 : 10; if (E.nudge(a[0] * s, a[1] * s)) e.preventDefault(); return; }
    if (k === 'v') E.stop(); else if (k === 'r' && app.sel) E.turn(e.shiftKey ? -15 : 15); else if (k === 'l' && app.sel) E.lock(); else if (k === '+' || k === '=') app.map.zoom(1.25); else if (k === '-') app.map.zoom(0.8); else if (k === '0') app.fit();
  };

  /* ── What is drawn over the picture for all that ── */
  E.over = (m, u) => {
    const out = [], P = p => m.to(p), t = E.tool, pill = u && u.pill, s = app.sel, N = names(d());
    if (E.guide && (E.drag || t)) { const g = E.guide, a = E.at && P(E.at); if (g.p) { const q = P(g.p); out.push(`<circle class="wf-snap" cx="${q[0]}" cy="${q[1]}" r="9"/>`); } else if (a) { if (g.x) { const q = P(g.x); out.push(`<path class="wf-guide" d="M${q[0]} ${q[1]}V${a[1]}"/>`); } if (g.y) { const q = P(g.y); out.push(`<path class="wf-guide" d="M${q[0]} ${q[1]}H${a[0]}"/>`); } } }
    if (E.measured && pill) { const L = E.measured, q = L.map(P); out.push(`<path class="wf-measure" d="M${q.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}"/>`); q.forEach(p => out.push(`<circle class="wf-knob" cx="${p[0]}" cy="${p[1]}" r="3.5"/>`)); for (let i = 1; i < L.length; i++) out.push(pill((q[i][0] + q[i - 1][0]) / 2, (q[i][1] + q[i - 1][1]) / 2, num(dist(L[i], L[i - 1])) + ' m')); if (L.length > 2) out.push(pill(q[q.length - 1][0], q[q.length - 1][1] - 22, num(run(L)) + ' m in all', 'is-b')); }
    if (app.row && pill) app.rowPoints().forEach(p => { const q = P(p), r = app.E.typeOf(null).rotor / 2 * m.V.s; out.push(`<circle class="wf-ghost" cx="${q[0]}" cy="${q[1]}" r="${Math.max(5, r)}"/><circle class="wf-ghost is-dot" cx="${q[0]}" cy="${q[1]}" r="4"/>`); });
    if (t) {
      const L = t.pts.map(P), c = E.at && P(E.at);
      if (t.kind === 'box' && t.pts.length === 2) { const a = L[0], b = P(t.pts[1]); out.push(`<rect class="wf-draft" x="${Math.min(a[0], b[0])}" y="${Math.min(a[1], b[1])}" width="${Math.abs(a[0] - b[0])}" height="${Math.abs(a[1] - b[1])}"/>`); if (pill) out.push(pill((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, num(Math.abs(t.pts[0][0] - t.pts[1][0])) + ' by ' + num(Math.abs(t.pts[0][1] - t.pts[1][1])) + ' m')); }
      else if (L.length) { const q = c ? L.concat([c]) : L; out.push(`<path class="wf-draft" d="M${q.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}${t.kind === 'area' && q.length > 2 ? 'Z' : ''}"/>`); L.forEach((p, i) => out.push(`<circle class="wf-knob${i === 0 && t.kind === 'area' && L.length > 2 ? ' is-on' : ''}" cx="${p[0]}" cy="${p[1]}" r="4.5"/>`)); if (c && pill) { const g = dist(t.pts[t.pts.length - 1], E.at); if (g > px(40)) out.push(pill((L[L.length - 1][0] + c[0]) / 2, (L[L.length - 1][1] + c[1]) / 2, num(g) + ' m')); } }
      if (c && (t.kind === 'point' || t.kind === 'snap') && app.pointerIn) out.push(card(m, c, t));
    }
    if (!s || !u) return out.join('');
    const q = s.id && item(d(), s.id);
    if (q && q.k === 'wt' && app.view !== 'earth') {
      const c = P([q.x, q.y]), D = app.E.typeOf(q).rotor, R = d().near * D * m.V.s, H = app.E.hubOf(q);
      if (R > 34) { out.push(`<circle class="wf-apart" cx="${c[0]}" cy="${c[1]}" r="${R}"/>`); if (R > 90) out.push(`<text class="wf-t is-acc" x="${c[0] + R * 0.72}" y="${c[1] - R * 0.72 - 6}">${short(d().near, 1)} rotor widths</text>`); }
      const k = Math.max(12, Math.min(D / 2 * m.V.s, 200)) + 4; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(a => out.push(`<rect class="wf-corner" x="${c[0] + a[0] * k - 3.5}" y="${c[1] + a[1] * k - 3.5}" width="7" height="7" rx="1.5"/>`));
      const near = turbs(d()).filter(o => o !== q).map(o => ({ o, g: dist([o.x, o.y], [q.x, q.y]) })).sort((a, b) => a.g - b.g).slice(0, 2); if (m.V.s > 0.05) near.forEach(n => { if (n.g > 12 * D) return; const a = P([n.o.x, n.o.y]); out.push(`<path class="wf-guide is-faint" d="M${c[0]} ${c[1]}L${a[0]} ${a[1]}"/>`); if (n.g * m.V.s > 130) out.push(u.pill((c[0] + a[0]) / 2, (c[1] + a[1]) / 2, `${num(n.g)} m, ${num(n.g / D, 1)} rotors`, n.g < d().near * D - 0.5 ? 'is-bad' : '')); });
      out.push(u.pill(c[0], c[1] - k - 18, `${N.get(q.id)}, hub ${short(H, 1)} m`, 'is-b'));
    } else if (q && !q.p) { const c = P([q.x, q.y]); if (!boxOf(q)) out.push(`<rect class="wf-chosen" x="${c[0] - 15}" y="${c[1] - 15}" width="30" height="30" rx="8"/>`); }
    else if (q) { const L = q.p.map(P); out.push(`<path class="wf-chosen" d="M${L.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}${AREAS[q.k] ? 'Z' : ''}"/>`); }
    if (s.circuit != null && app.E.R) app.E.R.roads.forEach(r => { if (r.circuit === s.circuit) out.push(`<path class="wf-chosen" d="M${r.path.map(p => P(p).map(v => v.toFixed(1)).join(' ')).join('L')}"/>`); });
    return out.join('');
  };
  // The card beside a part about to be set down: how far it is from the nearest turbine, and what stands in the way
  function card(m, c, t) {
    const D = app.E.typeOf(null).rotor, w = E.at, R = Math.max(6, D / 2 * m.V.s), wt = t.part.k === 'wt', N = names(d()); let line = '', say = '', bad = false;
    if (app.proj) {
      if (t.kind === 'snap') { const q = E.nearTurbine(w); line = q ? 'For ' + N.get(q.id) : 'No turbine near'; bad = !q; }
      else { let b = null; turbs(d()).forEach(q => { const g = dist([q.x, q.y], w); if (!b || g < b.g) b = { q, g }; }); if (b) line = num(b.g) + ' m to ' + N.get(b.q.id); if (wt) { const y = app.whyNot(w); say = y || (b && b.g < d().near * D ? 'Too close' : b ? 'Far enough apart' : 'Open land'); bad = !!y || (b && b.g < d().near * D); } }
    }
    const x = c[0] + 26 + (c[0] > m.V.w - 220 ? -236 : 0), y = c[1] + 16, W = 190, h = say ? 66 : line ? 48 : 32;
    return `${wt ? `<circle class="wf-ghost" cx="${c[0]}" cy="${c[1]}" r="${R}"/>` : ''}<circle class="wf-ghost is-dot" cx="${c[0]}" cy="${c[1]}" r="5"/><g class="wf-card"><rect x="${x}" y="${y}" width="${W}" height="${h}" rx="10"/><g style="color:${app.plan.colour(t.part.cat)}" transform="translate(${x + 9} ${y + 8}) scale(.95)">${partSvg(t.part)}</g><text x="${x + 40}" y="${y + 21}" class="is-b">${esc(t.part.name)}</text>${line ? `<text x="${x + 40}" y="${y + 38}" class="is-soft">${esc(line)}</text>` : ''}${say ? `<text x="${x + 40}" y="${y + 55}" class="${bad ? 'is-bad' : 'is-good'}">${esc(say)}</text>` : ''}</g>`;
  }
  return E;
}
