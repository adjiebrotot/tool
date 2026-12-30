/* The drawing in the Map, Plan and Earthworks views: which layers each shows, and how each part is drawn */
import { tileLayer, contourLayer, raster, drawRaster, trace, path, STREET } from '../../../farm-kit/site-map.js';
import { esc, num, short } from '../../../farm-kit/builder-shell.js';
import { AREAS, LINES, names } from './state.js';
import { partOf, svg as partSvg } from './parts/index.js';
const FL = window.FarmLand, FH = window.FarmHeights, WF = window.WF;

export const CIRC = { light: ['#C2185B', '#1D74D4', '#A8620A', '#7B2FCB', '#2E8B1E', '#0086B3', '#D4480B'], dark: ['#E0568A', '#4C8FEA', '#C9871F', '#A478E8', '#4FA84A', '#2E9DB3', '#E2703A'] };
export const RAMP = { light: ['#C9DBF2', '#A9C6EA', '#86ADE0', '#6392D0', '#4478BC', '#2A60A4', '#164A8A'], dark: ['#24406B', '#30568F', '#3E6EB3', '#5487CF', '#74A2E2', '#9ABDEF', '#C3D9F8'] };
export const DEPTHS = [0.02, 0.1, 0.25, 0.5, 1]; // metres, where each band starts
export const CUT = { light: ['#F9DAD2', '#F0B0A3', '#E27F70', '#CB4E43', '#9E2A26'], dark: ['#5A2F2E', '#83403A', '#B0554A', '#DA7566', '#F6A496'] };
export const FILL = { light: ['#D6E6F8', '#A9C9EE', '#749FDD', '#4274C2', '#1F4C93'], dark: ['#23406A', '#2F5B96', '#4379C0', '#6A9CE0', '#A3C6F5'] };
export const DIRS = ['north', 'north north east', 'east north east', 'east', 'east south east', 'south south east', 'south', 'south south west', 'west south west', 'west', 'west north west', 'north north west'];
export const rgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));

export function createPlan(app) {
  const tiles = tileLayer(STREET, () => app.map.draw()), lines = contourLayer(), old = contourLayer(), rim = contourLayer();
  let L = null, fresh = null;
  function look() {
    const night = !document.body.classList.contains('light'); if (L && L.night === night) return L; const s = getComputedStyle(document.body), v = n => s.getPropertyValue(n).trim();
    return (L = { night, mode: night ? 'dark' : 'light', paper: v('--panel'), ink: v('--text'), soft: v('--muted'), line: v('--border'), accent: v('--accent'), strong: v('--accent-strong'), good: v('--accent2'), gold: v('--gold'), bad: v('--negative-em'), thin: night ? '#2B3954' : '#DDE3EE', thick: night ? '#3C4C6B' : '#C3CCDC', road: night ? '#5B5544' : '#E4D9C0', land: night ? '#1C2942' : '#EEF1F4', green: night ? [143, 205, 189, 62] : [46, 150, 105, 70], hatch: night ? '#46587A' : '#B9C3D3' });
  }
  const P = { look, get tilesDead() { return tiles.dead; } };
  const circ = i => (i < 0 ? L.soft : CIRC[L.mode][i % 7]); P.circuit = i => { look(); return circ(i); };

  /* ── Pictures worked out once and laid on the map ── */
  let maskOf = null, maskPic = null;
  function openLand(g, M) { const m = app.E.mask(); if (!m || !m.nx) return; const k = m.why.length + L.mode; if (maskOf !== m || maskPic.k !== k) { maskOf = m; const c = L.green; maskPic = { k, img: raster(m.nx, m.ny, i => (m.inn[i] && m.why[i] === 0 ? c : null)) }; } drawRaster(g, M, maskPic.img, m.x0, m.y0, m.cell, true); }
  let windOf = null, windPic = null, later = 0;
  function windMap(g, M) {
    const R = app.E.R, J = app.E.J; if (!R || !J || !R.turbs.length) return; const dir = app.ui.windDir == null ? app.mainDir() : app.ui.windDir, key = [M.V.x.toFixed(1), M.V.y.toFixed(1), M.V.s.toFixed(5), M.V.w, M.V.h, dir, L.mode].join(), still = windOf === R && windPic && windPic.key === key;
    if (!still && windPic && windOf === R && M.host.classList.contains('is-panning')) { clearTimeout(later); later = setTimeout(() => M.draw(), 90); }
    else if (!still) {
      const px = 5, cell = px / M.V.s, b = M.box(), nx = Math.ceil(M.V.w / px) + 1, ny = Math.ceil(M.V.h / px) + 1, v0 = 8, F = WF.flow(R.turbs.map(t => ({ x: t.x, y: t.y, H: t.H, t: app.E.turbine(t.k), ghost: t.ghost })), { dir, v: v0, ti: J.ti, rho: WF.density(J.rho, app.E.farmHub(), J.T), win: { x0: b.x0, y0: b.y0, nx, ny, cell } }), c = rgb(L.night ? '#5487CF' : '#3A71C8');
      windOf = R; windPic = { key, x: b.x0 - cell / 2, y: b.y0 - cell / 2, cell, img: raster(nx, ny, i => { const d = 1 - F[i] / v0; return d < 0.004 ? null : [c[0], c[1], c[2], Math.min(215, d * 640)]; }) };
    }
    drawRaster(g, M, windPic.img, windPic.x, windPic.y, windPic.cell, true);
  }
  let soilOf = null, soilPics = null;
  function soil(g, M) {
    const B = app.E.earth(); if (!B) return; const key = L.mode + app.ui.earthShow;
    if (soilOf !== B || soilPics.key !== key) {
      soilOf = B; const cut = CUT[L.mode].map(rgb), fil = FILL[L.mode].map(rgb), list = [];
      B.tiles.forEach(t => { let any = false; const img = raster(B.tn, B.tn, k => { if (!t.by[k]) return null; const d = t.z[k] - t.a[k], a = Math.abs(d); if (a < DEPTHS[0]) return null; let n = 0; while (n < 4 && a >= DEPTHS[n + 1]) n++; any = true; const c = d < 0 ? cut[n] : fil[n]; return [c[0], c[1], c[2], 235]; }); if (any) list.push([t.x0, t.y0, img]); });
      soilPics = { key, list };
    }
    const b = M.box(), w = B.tn * B.cell; soilPics.list.forEach(q => { if (q[0] < b.x1 && q[1] < b.y1 && q[0] + w > b.x0 && q[1] + w > b.y0) drawRaster(g, M, q[2], q[0], q[1], B.cell, false); });
  }
  // The finished ground on a fine grid over the window, for its own contours. Only once it is close enough to read
  let newOf = null, newG = null, oldG = null;
  function finished(M) {
    const B = app.E.earth(), G = app.data.ground(); if (!B || !G || M.V.s < 0.12) return null; const b = M.box(), cell = Math.max(1, Math.min(6, 3 / M.V.s)), x0 = Math.floor(b.x0 / 40) * 40, y0 = Math.floor(b.y0 / 40) * 40, nx = Math.min(700, Math.ceil((b.x1 - x0) / cell) + 1), ny = Math.min(700, Math.ceil((b.y1 - y0) / cell) + 1), key = [x0, y0, nx, ny, cell].join();
    if (newOf !== B || newG.key !== key) { newOf = B; const z = new Float32Array(nx * ny), a = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * cell, y = y0 + j * cell, h = FH.at(G, x, y); a[j * nx + i] = h; z[j * nx + i] = B.at(x, y); } newG = { key, x0, y0, nx, ny, cell, z }; oldG = { x0, y0, nx, ny, cell, z: a }; }
    return newG;
  }
  const slopeOf = G => { if (G.mean == null) { let s = 0, n = 0; for (let j = 1; j < G.ny - 1; j += 5) for (let i = 1; i < G.nx - 1; i += 5) { const o = j * G.nx + i; s += Math.hypot(G.z[o + 1] - G.z[o - 1], G.z[o + G.nx] - G.z[o - G.nx]) / (2 * G.cell); n++; } G.mean = 100 * s / Math.max(1, n); } return G.mean; };

  // Coarse contours past the edge of the site's own heights
  function beyond(g, M, G, step) {
    const W = app.data.S.round; if (!W) return; g.save(); g.beginPath(); g.rect(0, 0, M.V.w, M.V.h);
    if (G) { const x = M.sx(G.x0), y = M.sy(G.y0 + (G.ny - 1) * G.cell); g.rect(x, y, (G.nx - 1) * G.cell * M.V.s, (G.ny - 1) * G.cell * M.V.s); }
    g.clip('evenodd'); rim.draw(g, M, W, step, { thin: L.thin, thick: L.thick, label: null, paper: L.paper }); g.restore();
  }

  /* ── What the map has: drawn from the data itself, so a Quick Start needs no tiles ── */
  let hatch = null;
  function hatched(g) { if (!hatch || hatch.mode !== L.mode) { const c = document.createElement('canvas'); c.width = c.height = 8; const q = c.getContext('2d'); q.strokeStyle = L.hatch; q.lineWidth = 1; q.beginPath(); q.moveTo(-1, 9); q.lineTo(9, -1); q.moveTo(-1, 1); q.lineTo(1, -1); q.moveTo(7, 9); q.lineTo(9, 7); q.stroke(); hatch = { mode: L.mode, p: g.createPattern(c, 'repeat') }; } return hatch.p; }
  const fpath = new Map();
  function shapes(kind) { const f = app.E.features(), k = kind; let q = fpath.get(k); if (!q || q.of !== f) { const p = new Path2D(); f.forEach(o => { if (o.kind !== kind && !(kind === 'nature' && o.area && (o.kind === 'reserve' || o.kind === 'trees'))) return; if (app.d.land.off.includes(o.id)) return; o.g.forEach(r => { r.forEach((v, i) => (i ? p.lineTo(v[0], v[1]) : p.moveTo(v[0], v[1]))); if (o.area) p.closePath(); }); }); q = { of: f, off: app.d.land.off.length, p }; fpath.set(k, q); } return q.p; }
  P.forget = () => fpath.clear();
  function onMap(g, M, f) { const s = M.V.s; g.save(); g.transform(s, 0, 0, -s, M.sx(0), M.sy(0)); f(g, 1 / s); g.restore(); }
  function features(g, M, quiet) {
    const LD = app.d.land;
    if (LD.nature || !quiet) { const p = shapes('nature'); onMap(g, M, (q, u) => { q.save(); q.clip(p, 'evenodd'); q.setTransform(M.V.dpr, 0, 0, M.V.dpr, 0, 0); q.fillStyle = hatched(q); q.fillRect(0, 0, M.V.w, M.V.h); q.restore(); q.strokeStyle = L.hatch; q.lineWidth = u; q.stroke(p); }); }
    if (quiet) return;
    onMap(g, M, (q, u) => {
      q.fillStyle = L.night ? '#1F3A5F' : '#CFE3F7'; q.fill(shapes('water'), 'evenodd'); q.lineJoin = 'round';
      q.strokeStyle = L.night ? '#4A5876' : '#C9CFDA'; q.lineWidth = 5 * u; q.stroke(shapes('road')); q.strokeStyle = L.night ? '#24314B' : '#FFFFFF'; q.lineWidth = 3 * u; q.stroke(shapes('road'));
      q.strokeStyle = L.soft; q.lineWidth = 2.4 * u; q.stroke(shapes('rail')); q.strokeStyle = L.paper; q.lineWidth = 1.2 * u; q.setLineDash([6 * u, 6 * u]); q.stroke(shapes('rail')); q.setLineDash([]);
      q.strokeStyle = L.gold; q.globalAlpha = 0.75; q.lineWidth = 1.2 * u; q.setLineDash([9 * u, 3 * u, 2 * u, 3 * u]); q.stroke(shapes('line')); q.setLineDash([]); q.globalAlpha = 1;
    });
  }
  P.homes = () => { const h = []; if (app.d.land.homes) app.E.features().forEach(f => { if (f.kind === 'home' && !app.d.land.off.includes(f.id)) h.push({ x: f.g[0][0][0], y: f.g[0][0][1], id: f.id, osm: true }); }); app.d.items.forEach(q => { if (q.k === 'home') h.push({ x: q.x, y: q.y, id: q.id }); }); return h; };
  P.homeGap = () => { const l = app.d.land; return l.home > 0 ? l.home * (l.by === 'tip' ? app.E.farmHub() + app.E.typeOf(null).rotor / 2 : 1) : 0; };

  const dashEdge = [14, 4, 2.5, 4, 2.5, 4];
  function rings(g, M, plan) { app.d.rings.forEach(r => { trace(g, M, r, true); g.lineJoin = 'round'; if (plan) { g.setLineDash(dashEdge); g.strokeStyle = L.ink; g.lineWidth = 2; } else { g.strokeStyle = L.strong; g.lineWidth = 2.6; } g.stroke(); g.setLineDash([]); }); }
  const onView = (M, x, y, m = 30) => { const a = M.sx(x), b = M.sy(y); return a > -m && b > -m && a < M.V.w + m && b < M.V.h + m; };

  /* ── Parts drawn by hand, the same in every view ── */
  function items(g, M, quiet) {
    const R = app.E.R;
    app.d.items.forEach(q => {
      const p = partOf(q); if (!p) return; const c = colour(p.cat);
      if (AREAS[q.k]) {
        trace(g, M, q.p, true); g.setLineDash(q.k === 'fence' ? [] : [7, 4]); g.strokeStyle = c; g.lineWidth = 1.6;
        if (q.k === 'keep') { g.fillStyle = hatched(g); g.fill(); g.strokeStyle = L.soft; } else if (q.k === 'free') { g.fillStyle = L.good + '1F'; g.fill(); } else if (q.k === 'lock') { g.fillStyle = L.soft + '26'; g.fill(); g.strokeStyle = L.soft; } else if (q.k === 'basin') { g.fillStyle = L.accent + '1F'; g.fill(); }
        g.stroke(); g.setLineDash([]);
        if (q.k === 'fence') { g.strokeStyle = c; const s = M.V.s * 25; if (s > 6) { g.beginPath(); q.p.forEach((a, i) => { const b = q.p[(i + 1) % q.p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(l / 25); for (let k = 1; k <= n; k++) { const x = M.sx(a[0] + (b[0] - a[0]) * k * 25 / l), y = M.sy(a[1] + (b[1] - a[1]) * k * 25 / l); g.moveTo(x - 3, y - 3); g.lineTo(x + 3, y + 3); g.moveTo(x + 3, y - 3); g.lineTo(x - 3, y + 3); } }); g.stroke(); } }
      } else if (LINES[q.k]) {
        if (q.k === 'mv') { trace(g, M, q.p); g.strokeStyle = L.soft; g.lineWidth = 2; g.setLineDash([9, 4]); g.stroke(); g.setLineDash([]); return; }
        const h = q.k === 'road' ? app.handOf(q) : null, w = (q.w || (q.k === 'drain' ? 2 : app.d.road.w)) * M.V.s; trace(g, M, h ? h.path : q.p); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = q.k === 'drain' ? L.accent : L.road; g.lineWidth = Math.max(q.k === 'drain' ? 2 : 4.5, w); g.stroke(); g.strokeStyle = q.k === 'drain' ? L.paper : L.gold; g.lineWidth = 1; g.setLineDash([8, 5]); g.stroke(); g.setLineDash([]); g.lineCap = 'butt';
      } else if (q.k === 'sw' || q.k === 'bat') { trace(g, M, app.E.corners(q), true); g.fillStyle = c + '30'; g.fill(); g.strokeStyle = c; g.lineWidth = 1.6; g.stroke(); }
    });
    void R; void quiet;
  }
  const colour = P.colour = cat => ({ turb: L.accent, grid: L.gold, batt: L.good, earth: L.night ? '#E59A7E' : '#A5533F', site: L.soft }[cat] || L.soft);

  /* ── The farm: roads under their cable, rotors and hubs ── */
  function farm(g, M, o = {}) {
    const R = app.E.R; if (R) {
      g.lineJoin = g.lineCap = 'round'; const w = Math.max(o.thin ? 2 : 5, app.d.road.w * M.V.s);
      R.roads.forEach(r => { trace(g, M, r.path); g.strokeStyle = L.road; g.lineWidth = w; if (r.cut) g.setLineDash([6, 6]); g.stroke(); g.setLineDash([]); });
      if (!o.bare) R.roads.forEach(r => { trace(g, M, r.path); g.strokeStyle = circ(r.circuit); g.lineWidth = o.thin ? 1.2 : 2.2; g.stroke(); });
      g.lineCap = 'butt';
    }
  }
  function pads(g, M, strong) { const R = app.E.R; if (!R || M.V.s * app.d.pad.l < 7) return; R.pads.forEach((p, i) => { const c = Math.cos(p.ang * Math.PI / 180), s = Math.sin(p.ang * Math.PI / 180), k = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(q => [p.cx + q[0] * p.l / 2 * c - q[1] * p.w / 2 * s, p.cy + q[0] * p.l / 2 * s + q[1] * p.w / 2 * c]); if (!onView(M, p.cx, p.cy, 80)) return; trace(g, M, k, true); if (!strong) { g.fillStyle = L.road + 'CC'; g.fill(); } g.strokeStyle = strong ? L.ink : L.soft; g.lineWidth = strong ? 1.6 : 1; g.stroke(); const t = R.turbs[i], b = app.item(t.id), bw = (b && b.base && b.base.w || app.d.base.w) * M.V.s / 2; if (bw > 4) { g.beginPath(); g.arc(M.sx(t.x), M.sy(t.y), bw, 0, 7); g.setLineDash([4, 3]); g.strokeStyle = L.soft; g.stroke(); g.setLineDash([]); } }); }
  // What each hub's colour says
  P.scale = () => { const R = app.E.R, c = app.ui.colour; if (!R || !R.each.length || (c !== 'wake' && c !== 'energy')) return null; const v = R.each.map(q => (c === 'wake' ? q.wake : q.e)); return { lo: Math.min(...v), hi: Math.max(...v), of: v, kind: c }; };
  P.hubColour = id => { look(); const R = app.E.R, i = R && R.index.get(id); if (i == null) return L.paper; const s = P.scale(); if (s) { const t = s.hi > s.lo ? (s.of[i] - s.lo) / (s.hi - s.lo) : 0; return RAMP[L.mode][Math.min(6, Math.floor(t * 7))]; } if (app.ui.colour === 'circuit') return circ(R.circuitOf[i]); return L.paper; };

  P.canvas = (g, M) => {
    look(); const v = app.view, d = app.d; g.fillStyle = v === 'map' ? L.land : L.paper; g.fillRect(0, 0, M.V.w, M.V.h); if (!app.proj) return;
    const G = app.data.ground(), quick = app.data.S.quick;
    if (v === 'map') {
      if (!tiles.dead) { g.save(); g.globalAlpha = L.night ? 0.5 : 0.72; if (L.night) g.filter = 'invert(1) hue-rotate(180deg) brightness(.85)'; tiles.draw(g, M, app.proj); g.restore(); }
      if (quick || tiles.dead || !d.rings.length) features(g, M); else features(g, M, true);
      openLand(g, M);
      const H = P.homes(), gap = P.homeGap(); if (gap && H.length) { g.beginPath(); H.forEach(h => { if (!onView(M, h.x, h.y, gap * M.V.s + 10)) return; const x = M.sx(h.x), y = M.sy(h.y), r = gap * M.V.s; g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); }); g.fillStyle = L.bad + '14'; g.fill('nonzero'); if (H.length <= 60) { g.setLineDash([6, 5]); g.strokeStyle = L.bad; g.lineWidth = 1.2; g.stroke(); g.setLineDash([]); } }
      items(g, M); farm(g, M, { thin: true }); rings(g, M);
      return;
    }
    if (v === 'earth') {
      const F = finished(M), step = +app.ui.contour || lines.step(M, G ? slopeOf(G) : 2);
      beyond(g, M, G, app.ui.contour ? Math.max(step, lines.step(M, G ? slopeOf(G) : 2)) : step);
      if (app.ui.earthShow === 'depth') soil(g, M);
      if (F) { old.draw(g, M, oldG, step, { thin: L.soft + '90', thick: L.soft + 'B0', w: 0.9, w2: 1.1, dash: [5, 4] }); lines.draw(g, M, F, step, { thin: L.ink + 'C0', thick: L.ink, w: 0.9, w2: 1.4, label: L.ink, paper: L.paper }); } else if (G) lines.draw(g, M, G, app.ui.contour ? Math.max(+app.ui.contour, lines.step(M, slopeOf(G))) : step, { thin: L.thin, thick: L.thick, label: L.soft, paper: L.paper });
      if (app.ui.roads) { const R = app.E.R; if (R) R.roads.concat(R.hand).forEach(r => { trace(g, M, r.path); g.strokeStyle = L.gold; g.lineWidth = 1.3; g.setLineDash([10, 4, 2, 4]); g.stroke(); g.setLineDash([]); if (M.V.s > 0.4) [1, -1].forEach(k => { const w = (r.w || d.road.w) / 2 * k, p = r.path.map((q, i) => { const a = r.path[Math.max(0, i - 1)], b = r.path[Math.min(r.path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] - (b[1] - a[1]) / l * w, q[1] + (b[0] - a[0]) / l * w]; }); trace(g, M, p); g.strokeStyle = L.ink; g.lineWidth = 1; g.stroke(); }); }); }
      items(g, M); pads(g, M, true); rings(g, M, true); return;
    }
    if (app.ui.colour === 'wind') windMap(g, M);
    beyond(g, M, G, lines.step(M, G ? slopeOf(G) : 2));
    if (G) lines.draw(g, M, G, lines.step(M, slopeOf(G)), { thin: L.thin, thick: L.thick, label: M.V.s > 0.12 ? L.soft : null, paper: L.paper });
    features(g, M, true); items(g, M); farm(g, M); pads(g, M); rings(g, M, true);
  };

  /* ── Over it: names, what is chosen, handles ── */
  const T = (x, y, s, o = {}) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${o.a || 'start'}" class="wf-t${o.c ? ' ' + o.c : ''}">${esc(s)}</text>`;
  function flag(x, y, s, o = {}) { const w = 13 + 6.9 * s.length, h = 24, dx = o.dx == null ? (x - w - 18 < (innerWidth < 768 ? 0 : app.inset().l - 20) ? 14 : -w - 12) : o.dx, dy = o.dy == null ? -30 : o.dy; return `<g class="wf-flag${o.c ? ' ' + o.c : ''}"><path d="M${x.toFixed(1)} ${y.toFixed(1)}L${(x + dx + (dx < 0 ? w : 0)).toFixed(1)} ${(y + dy + h / 2).toFixed(1)}"/><rect x="${(x + dx).toFixed(1)}" y="${(y + dy).toFixed(1)}" width="${w.toFixed(1)}" height="${h}" rx="6"/><text x="${(x + dx + w / 2).toFixed(1)}" y="${(y + dy + 16).toFixed(1)}" text-anchor="middle">${esc(s)}</text></g>`; }
  const pill = P.pill = (x, y, s, c) => { const w = 16 + 6.7 * s.length; return `<g class="wf-pill${c ? ' ' + c : ''}"><rect x="${(x - w / 2).toFixed(1)}" y="${(y - 12).toFixed(1)}" width="${w.toFixed(1)}" height="24" rx="12"/><text x="${x.toFixed(1)}" y="${(y + 4.4).toFixed(1)}" text-anchor="middle">${esc(s)}</text></g>`; };
  const knob = (x, y, c) => `<circle class="wf-knob${c ? ' ' + c : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5"/>`;
  P.svg = M => {
    if (!app.proj) return app.edit.over(M); look();
    const d = app.d, v = app.view, out = [], R = app.E.R, sel = app.sel, N = names(d), wide = M.V.s;
    // Which side a turbine's name goes: away from its roads
    const roadsAt = new Map(); if (R) R.roads.forEach(r => { const a = r.path[0], b = r.path[r.path.length - 1]; [[r.a, a, r.path[1]], [r.b, b, r.path[r.path.length - 2]]].forEach(q => { if (q[0] < 0) return; const id = R.ids[q[0]]; if (!roadsAt.has(id)) roadsAt.set(id, []); roadsAt.get(id).push(Math.atan2(q[2][1] - q[1][1], q[2][0] - q[1][0])); }); });
    const near = (id, a) => (roadsAt.get(id) || []).some(t => Math.abs(Math.atan2(Math.sin(t - a), Math.cos(t - a))) < 0.75);
    d.items.forEach(q => {
      if (AREAS[q.k] || LINES[q.k]) return; const x = M.sx(q.x), y = M.sy(q.y); if (x < -60 || y < -60 || x > M.V.w + 60 || y > M.V.h + 60) return;
      if (q.k === 'wt') {
        const r = app.E.typeOf(q).rotor / 2 * wide, small = v === 'map', c = q.ghost ? L.soft : v === 'earth' ? L.paper : P.hubColour(q.id);
        if (r > 8 && v !== 'earth') out.push(`<circle class="wf-rotor" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/>`);
        out.push(`<circle class="wf-hub${q.ghost ? ' is-ghost' : ''}${q.H ? ' is-own' : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${small ? 4 : 5.5}" style="fill:${c}"/>`);
        if (q.lock) out.push(`<path class="wf-lock" d="M${(x + 6).toFixed(1)} ${(y - 13).toFixed(1)}h8v6h-8zm1.6 0v-1.8a2.4 2.4 0 0 1 4.8 0v1.8"/>`);
        if (app.ui.labels !== false && (small ? wide > 0.03 : wide > 0.024)) { const left = near(q.id, 0) && !near(q.id, Math.PI), up = near(q.id, 0) && near(q.id, Math.PI), g = Math.max(9, Math.min(r > 60 ? 9 : r + 4, 30)); out.push(up ? T(x, y - g - 3, N.get(q.id), { a: 'middle', c: 'is-b' }) : T(x + (left ? -g : g), y + 4, N.get(q.id), { a: left ? 'end' : 'start', c: 'is-b' })); }
        return;
      }
      if (q.k === 'home') return;
      const p = partOf(q); if (!p) return; out.push(`<g class="wf-spot" style="color:${colour(p.cat)}" transform="translate(${(x - 11).toFixed(1)} ${(y - 11).toFixed(1)})"><rect width="22" height="22" rx="6"/><g transform="translate(2 2) scale(.75)">${partSvg(p, 24)}</g></g>`);
    });
    if (v === 'map') {
      const H = P.homes(); if (H.length <= 400) H.forEach((h, i) => { const x = M.sx(h.x), y = M.sy(h.y); if (x < -60 || y < -60 || x > M.V.w + 60 || y > M.V.h + 60) return; out.push(`<g class="wf-home" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${H.length > 60 ? '<rect x="-3" y="-3" width="6" height="6" rx="1.5"/>' : '<rect x="-9" y="-9" width="18" height="18" rx="4.5"/><path d="M-5 -.2L0 -4.8L5 -.2M-3.6 -1V4.4H3.6V-1"/>'}</g>`); if (app.ui.labels !== false && H.length <= 24 && !H.some((q, k) => k !== i && Math.abs(M.sx(q.x) - x) < 60 && Math.abs(M.sy(q.y) - y) < 24)) out.push(T(x + 14, y + 4, 'Home', { c: 'is-soft' })); });
      const m = app.E.mask(); if (m && app.ui.labels !== false && d.rings.length) { const c = FL.centre(d.rings[0]); out.push(pill(M.sx(c[0]), M.sy(c[1]), `${num(m.km2.open, 1)} km² open to turbines, of ${num(d.rings.reduce((s, r) => s + Math.abs(FL.area(r)), 0) / 1e6, 1)} drawn`)); }
    }
    if (d.hub) { const x = M.sx(d.hub.x), y = M.sy(d.hub.y), on = sel && sel.hub; out.push(`<g class="wf-grid${on ? ' is-on' : ''}" transform="translate(${(x - 11).toFixed(1)} ${(y - 11).toFixed(1)})"><rect width="22" height="22" rx="4"/><g transform="translate(2 2) scale(.75)">${partSvg(partOf({ k: 'hub' }), 24)}</g></g>`); if (app.ui.labels !== false && v !== 'earth') out.push(flag(x, y, 'Grid connection' + (d.grid.mw ? ', ' + short(d.grid.mw, 1) + ' MW' : ''))); }
    if (R && v === 'plan' && app.ui.labels !== false && wide > 0.03) R.circuits.forEach((c, i) => { const e = R.roads.filter(r => r.circuit === i).sort((a, b) => b.share - a.share || b.len - a.len)[0]; if (!e) return; const m = e.path[Math.floor(e.path.length / 2)], q = e.path.length === 2 ? [(e.path[0][0] + e.path[1][0]) / 2, (e.path[0][1] + e.path[1][1]) / 2] : m; if (wide > 0.042) out.push(`<g class="wf-circ" style="--c:${circ(i)}">${pill(M.sx(q[0]), M.sy(q[1]), 'C' + (i + 1))}</g>`); });
    // The boundary's own points
    const pts = app.edit.handles(); pts.forEach(h => { const x = M.sx(h.at[0]), y = M.sy(h.at[1]); if (x < -20 || y < -20 || x > M.V.w + 20 || y > M.V.h + 20) return; out.push(h.mid ? `<circle class="wf-mid" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4"/>` : knob(x, y, (h.turn ? 'is-turn' : '') + (h.on ? ' is-on' : ''))); });
    out.push(app.edit.over(M, { T, pill, flag }));
    return out.join('');
  };
  P.forPart = fresh; P.lineStep = M => lines.step(M, app.data.ground() ? slopeOf(app.data.ground()) : 2);
  P.reset = () => { L = null; };
  P.path = path;
  return P;
}
