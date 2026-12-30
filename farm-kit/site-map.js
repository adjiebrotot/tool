/* farm-kit: the map the reader draws on. One picture in map metres (UTM), seen through a window that pans and
   zooms: a canvas underneath for what is heavy (map tiles, contours, shaded ground) and an SVG over it for
   what can be picked. The Map, Plan and Earthworks views are the same picture with other layers on. */

const FH = () => window.FarmHeights;

export function createMap(host, hooks) {
  const canvas = document.createElement('canvas'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true'); host.append(canvas, svg);
  const V = { x: 0, y: 0, s: 0.05, w: 1, h: 1, dpr: 1 };
  let due = 0, moved = null;
  const M = {
    V, host, canvas, svg,
    sx: x => (x - V.x) * V.s + V.w / 2, sy: y => V.h / 2 - (y - V.y) * V.s,
    to: p => [M.sx(p[0]), M.sy(p[1])],
    from: (px, py) => [(px - V.w / 2) / V.s + V.x, (V.h / 2 - py) / V.s + V.y],
    box(m = 0) { const a = M.from(-m, V.h + m), b = M.from(V.w + m, -m); return { x0: a[0], y0: a[1], x1: b[0], y1: b[1] }; },
    draw() { if (!due) due = requestAnimationFrame(paint); },
    drawNow() { cancelAnimationFrame(due); paint(); },
    // How many metres the real screen's metre shows: CSS pixels are 1/96 inch
    get scale() { return 1 / (V.s * 0.0254 / 96); },
    zoom(f, px = V.w / 2, py = V.h / 2) { const a = M.from(px, py); V.s = Math.max(0.002, Math.min(24, V.s * f)); const b = M.from(px, py); V.x += a[0] - b[0]; V.y += a[1] - b[1]; M.draw(); hooks.moved && hooks.moved(); },
    // The box in the part of the drawing the panels leave free
    fit(b, inset = { l: 20, r: 20, t: 20, b: 20 }, most = 6) {
      if (!b || !(b.x1 >= b.x0)) return;
      const w = Math.max(60, V.w - inset.l - inset.r), h = Math.max(60, V.h - inset.t - inset.b);
      V.s = Math.max(0.002, Math.min(most, w / Math.max(1, b.x1 - b.x0), h / Math.max(1, b.y1 - b.y0)));
      V.x = (b.x0 + b.x1) / 2 - ((inset.l + w / 2) - V.w / 2) / V.s; V.y = (b.y0 + b.y1) / 2 + ((inset.t + h / 2) - V.h / 2) / V.s;
      M.draw(); hooks.moved && hooks.moved();
    },
    centre(x, y, s) { V.x = x; V.y = y; if (s) V.s = s; M.draw(); hooks.moved && hooks.moved(); },
    size() { const r = host.getBoundingClientRect(); if (!r.width) return false; const same = V.w === r.width && V.h === r.height; V.w = r.width; V.h = r.height; V.dpr = Math.min(2, devicePixelRatio || 1); canvas.width = Math.round(V.w * V.dpr); canvas.height = Math.round(V.h * V.dpr); svg.setAttribute('viewBox', `0 0 ${V.w} ${V.h}`); M.drawNow(); return !same; },
    at: e => { const r = host.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; },
  };
  function paint() {
    due = 0; if (host.hidden || !V.w) return;
    const g = canvas.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    hooks.canvas(g, M); svg.innerHTML = hooks.svg(M);
  }
  // Pointer: a tool or a part first, then the picture itself
  const down = new Map(); let pan = null, pinch = null, held = false;
  host.addEventListener('pointerdown', e => {
    if (e.target.closest('button,input,select')) return;
    host.focus({ preventScroll: true }); const p = M.at(e); down.set(e.pointerId, p); host.setPointerCapture(e.pointerId);
    if (down.size === 2) { const q = [...down.values()]; pan = null; hooks.cancel && hooks.cancel(); held = false; pinch = { d: Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]), s: V.s }; return; }
    moved = { x: p[0], y: p[1], far: false };
    if (e.button === 1 || e.button === 2) { pan = { p, x: V.x, y: V.y }; return; }
    held = hooks.down(e, M.from(...p), p) === true; if (!held) pan = { p, x: V.x, y: V.y };
  });
  host.addEventListener('pointermove', e => {
    const p = M.at(e); if (down.has(e.pointerId)) down.set(e.pointerId, p);
    if (pinch && down.size === 2) { const q = [...down.values()], d = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]); M.zoom(pinch.s * d / pinch.d / V.s, (q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2); return; }
    if (moved && !moved.far && Math.hypot(p[0] - moved.x, p[1] - moved.y) > (e.pointerType === 'mouse' ? 3 : 8)) moved.far = true;
    if (pan && moved && moved.far) { host.classList.add('is-panning'); V.x = pan.x - (p[0] - pan.p[0]) / V.s; V.y = pan.y + (p[1] - pan.p[1]) / V.s; M.draw(); hooks.moved && hooks.moved(); return; }
    hooks.move(e, M.from(...p), p, held && moved && moved.far);
  });
  function up(e) {
    if (!down.has(e.pointerId)) return; const p = M.at(e); down.delete(e.pointerId); host.classList.remove('is-panning');
    if (pinch) { if (down.size < 2) { pinch = null; moved = null; } return; }
    const far = moved && moved.far; if (e.type === 'pointercancel') { hooks.cancel && hooks.cancel(); } else if (held || !far) hooks.up(e, M.from(...p), p, !far, held);
    pan = null; held = false; moved = null;
  }
  host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
  host.addEventListener('wheel', e => { e.preventDefault(); const p = M.at(e); M.zoom(Math.exp(-(e.deltaMode ? e.deltaY * 20 : e.deltaY) * (e.ctrlKey ? 0.008 : 0.0016)), p[0], p[1]); }, { passive: false });
  host.addEventListener('contextmenu', e => e.preventDefault());
  host.addEventListener('pointerleave', () => hooks.leave && hooks.leave());
  new ResizeObserver(() => { M.size(); hooks.moved && hooks.moved(); }).observe(host);
  return M;
}

/* ── The street map under it: web map tiles, each laid on the map metres by its corners ── */
export const STREET = { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', max: 19, credit: '© OpenStreetMap contributors' };
export function tileLayer(src, onLoad) {
  const got = new Map(), D = Math.PI / 180;
  let live = 0, failed = 0;
  function get(z, x, y) {
    const k = z + '/' + x + '/' + y; let t = got.get(k);
    if (!t) { if (live > 12 || failed > 24) return null; t = { img: new Image(), ok: false }; got.set(k, t); live++; t.img.onload = () => { live--; t.ok = true; onLoad(); }; t.img.onerror = () => { live--; failed++; if (failed === 25) onLoad(); setTimeout(() => got.delete(k), 20000); }; t.img.src = src.url.replace('{z}', z).replace('{x}', x).replace('{y}', y); if (got.size > 500) got.delete(got.keys().next().value); }
    return t.ok ? t.img : null;
  }
  return {
    get dead() { return failed > 24; },
    draw(g, M, proj) {
      if (!proj) return; const b = M.box(), P = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].map(p => proj.inv(p[0], p[1]));
      let la0 = Math.min(...P.map(p => p[0])), la1 = Math.max(...P.map(p => p[0])); const lo0 = Math.min(...P.map(p => p[1])), lo1 = Math.max(...P.map(p => p[1])); la0 = Math.max(-84, la0); la1 = Math.min(84, la1);
      const mpp = 1 / M.V.s, z = Math.max(1, Math.min(src.max, Math.round(Math.log2(156543.03 * Math.cos((la0 + la1) / 2 * D) / mpp)))), n = 2 ** z;
      const tx = lo => (lo + 180) / 360 * n, ty = la => { const s = Math.sin(la * D); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n; }, lat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) / D, lon = x => x / n * 360 - 180;
      const X0 = Math.floor(tx(lo0)), X1 = Math.floor(tx(lo1)), Y0 = Math.max(0, Math.floor(ty(la1))), Y1 = Math.min(n - 1, Math.floor(ty(la0))); if ((X1 - X0 + 1) * (Y1 - Y0 + 1) > 400) return;
      const corner = (x, y) => M.to(proj.fwd(lat(y), lon(x)));
      const put = (img, a, e, s, sx, sy, sw) => { g.save(); const k = 1.004 / sw; g.transform((e[0] - a[0]) * k, (e[1] - a[1]) * k, (s[0] - a[0]) * k, (s[1] - a[1]) * k, a[0], a[1]); g.drawImage(img, sx, sy, sw, sw, 0, 0, sw, sw); g.restore(); };
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const wx = ((x % n) + n) % n, img = get(z, wx, y), a = corner(x, y), e = corner(x + 1, y), s = corner(x, y + 1);
        if (img) { put(img, a, e, s, 0, 0, 256); continue; }
        // Until it arrives, the part of a coarser one that is there
        for (let up = 1; up <= 4 && z - up > 0; up++) { const t = got.get((z - up) + '/' + (wx >> up) + '/' + (y >> up)); if (t && t.ok) { const w = 256 >> up; put(t.img, a, e, s, (wx & ((1 << up) - 1)) * w, (y & ((1 << up) - 1)) * w, w); break; } }
      }
    },
  };
}

/* ── Contours, made once for a step and kept as one path in metres ── */
export function contourLayer() {
  let of = null, made = {};
  const STEPS = [0.5, 1, 2, 5, 10, 20, 50, 100, 200];
  function thin(G, k) { if (k <= 1) return G; const nx = Math.floor((G.nx - 1) / k) + 1, ny = Math.floor((G.ny - 1) / k) + 1, z = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) z[j * nx + i] = G.z[j * k * G.nx + i * k]; return { x0: G.x0, y0: G.y0, nx, ny, cell: G.cell * k, z }; }
  return {
    // The step that keeps the lines readable at this zoom on ground of this slope (%)
    step(M, slope) { const gap = 9 / M.V.s * Math.max(1, slope) / 100; return STEPS.find(s => s >= gap) || 200; },
    draw(g, M, G, step, look) {
      if (!G) return; if (of !== G) { of = G; made = {}; }
      const k = M.V.s < 0.03 ? 4 : M.V.s < 0.09 ? 2 : 1, key = step + '/' + k;
      if (!made[key]) {
        const F = thin(G, k), r = FH().range(F), P = { thin: new Path2D(), thick: new Path2D(), names: [] }, each = Math.max(8, Math.round(600 / F.cell));
        FH().contours(F, FH().levels(r[0], r[1], step)).forEach(c => { if (c.line.length < 4) return; const p = Math.abs(c.v / (step * 5) - Math.round(c.v / (step * 5))) < 1e-6 ? P.thick : P.thin; c.line.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); for (let i = each >> 1; i < c.line.length - 2; i += each) { const a = c.line[i - 1], b = c.line[i + 1]; P.names.push([c.line[i][0], c.line[i][1], Math.atan2(b[1] - a[1], b[0] - a[0]), c.v, p === P.thick]); } });
        made[key] = P;
      }
      const s = M.V.s; g.save(); g.transform(s, 0, 0, -s, M.sx(0), M.sy(0));
      if (look.dash) g.setLineDash(look.dash.map(v => v / s));
      g.strokeStyle = look.thin; g.lineWidth = (look.w || 0.8) / s; g.stroke(made[key].thin); g.strokeStyle = look.thick; g.lineWidth = (look.w2 || 1.3) / s; g.stroke(made[key].thick); g.restore();
      if (!look.label) return;
      // A level written here and there, never two close together
      const B = M.box(), used = {}, D = 190; g.save(); g.font = look.font || '500 10px "DM Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = look.paper; g.fillStyle = look.label;
      made[key].names.forEach(n => { if (n[0] < B.x0 || n[0] > B.x1 || n[1] < B.y0 || n[1] > B.y1) return; const x = M.sx(n[0]), y = M.sy(n[1]), i = Math.floor(x / D), j = Math.floor(y / D); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const u = used[(i + a) + ',' + (j + b)]; if (u && Math.hypot(u[0] - x, u[1] - y) < D) return; } used[i + ',' + j] = [x, y]; let r = -n[2]; while (r > Math.PI / 2) r -= Math.PI; while (r < -Math.PI / 2) r += Math.PI; g.save(); g.translate(x, y); g.rotate(r); const t = String(+n[3].toFixed(2)); g.strokeText(t, 0, 0); g.fillText(t, 0, 0); g.restore(); });
      g.restore();
    },
  };
}

/* ── A picture made of squares (open land, wakes, depth of cut), laid on the map ── */
export function raster(nx, ny, colour) { const c = document.createElement('canvas'); c.width = nx; c.height = ny; const g = c.getContext('2d'), im = g.createImageData(nx, ny), d = im.data; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = colour(j * nx + i), o = ((ny - 1 - j) * nx + i) * 4; if (q) { d[o] = q[0]; d[o + 1] = q[1]; d[o + 2] = q[2]; d[o + 3] = q[3]; } } g.putImageData(im, 0, 0); return c; }
export function drawRaster(g, M, img, x0, y0, cell, smooth) { g.imageSmoothingEnabled = !!smooth; const w = img.width * cell, h = img.height * cell, a = M.to([x0, y0 + h]); g.drawImage(img, a[0], a[1], w * M.V.s, h * M.V.s); g.imageSmoothingEnabled = true; }

/* ── Lines and areas on the canvas ── */
export function trace(g, M, line, closed) { g.beginPath(); line.forEach((p, i) => { const q = M.to(p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); if (closed) g.closePath(); }
export const path = (M, line, closed) => line.map((p, i) => (i ? 'L' : 'M') + M.sx(p[0]).toFixed(1) + ' ' + M.sy(p[1]).toFixed(1)).join('') + (closed ? 'Z' : '');
