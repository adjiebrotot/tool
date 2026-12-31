/* Solar Farm Site Optimiser: the farm in 3D, on its own ground, in three steps: 0 raw land, 1 after cut and fill, 2 after installation.
 * three.js draws; this file only says what stands where. x is east, y is up, z is south, in metres about the window's middle,
 * with the ground's heights drawn `rise` times taller and everything standing on it at its true size.
 * m: the drawings' model, with: posts { n, gap, usual }, mount, tilt, side (1 the panels face north), lists of
 *    solids [{ x, y, turn, z, shapes: [{ box, at, c } | { post, at, c }], marker }]. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { terrain } from '../../../farm-kit/terrain.js';
import { grain, grit, paintLandscape, surroundings } from '../../../farm-kit/landscape.js';
import { contours, heightAt } from '../../sf-heights.js';
import { changeOn } from '../../sf-earth.js';
import { rect, box, inside } from '../../sf-land.js';

const LAND = '#b0a76c', OUT = '#b3ae9c', SOIL = '#bda184', CUT = [194, 74, 40], FILL = [38, 106, 176], CABLE = 0xe8611c;
export class FarmView {
  /* o: { win [x0, y0, x1, y1], rise, every (contour step), cells (mesh points along the long side), pixels (of the ground's picture), bold (parts drawn larger, for a picture of the whole farm) } */
  constructor(canvas, m, o = {}) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }); r.setClearColor(0, 0); r.outputColorSpace = THREE.SRGBColorSpace;
    this.cam = new THREE.PerspectiveCamera(34, 1, 2, 60000); this.scene = new THREE.Scene(); this.sky = new THREE.HemisphereLight(0xffffff, 0xb9b39a, 2.1); this.sun = new THREE.DirectionalLight(0xfff4e0, 1.9);
    this.sunDir = new THREE.Vector3();
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.autoUpdate = false;
    this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.normalBias = 0.1;
    this.sun.shadow.bias = -0.00015;
    Object.assign(this.sun.shadow.camera, { left: -100, right: 100, bottom: -100, top: 100, near: 1, far: 600 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.kit = [];
    this.rebuild(m, o);
  }
  // Edits and height changes keep the canvas, WebGL context and controls.
  rebuild(m, o) {
    this.release();
    this.m = m;
    this.o = { rise: 3, cells: 420, pixels: 4096, bold: 1, ...o };
    this.sunDir.set(0.6, 1.1, m.side > 0 ? -0.7 : 0.7).normalize();
    this.sun.target.position.set(0, 0, 0);
    this.sun.position.copy(this.sunDir);
    this.sun.castShadow = false;
    this.scene.add(this.sky, this.sun, this.sun.target);
    this.step = 2;
    this.supports = [];
    this.build();
  }
  keep(t) { this.kit.push(t); return t; }
  build() {
    const { m, o } = this, b = o.win || box(m.rings), span = Math.max(b[2] - b[0], b[3] - b[1]), pad = o.win ? 0 : Math.max(60, span * 0.05); let w = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad]; const h = m.h; if (h) w = [Math.max(w[0], h.x0), Math.max(w[1], h.y0), Math.min(w[2], h.x0 + (h.nx - 1) * h.cell), Math.min(w[3], h.y0 + (h.ny - 1) * h.cell)];
    const cell = Math.max(o.win ? 1 : 2, Math.max(w[2] - w[0], w[3] - w[1]) / o.cells), W = Math.floor((w[2] - w[0]) / cell) + 1, H = Math.floor((w[3] - w[1]) / cell) + 1, z = [new Float32Array(W * H), new Float32Array(W * H)], s = m.fig && m.fig.soil; let lo = Infinity, hi = -Infinity;
    for (let j = 0, i = 0; j < H; j++) for (let q = 0; q < W; q++, i++) { const x = w[0] + q * cell, y = w[1] + j * cell, a = h ? heightAt(h, x, y) : 0; z[0][i] = a; z[1][i] = a + (s && s.D ? changeOn(s, x, y) : 0); if (a < lo) lo = a; if (a > hi) hi = a; }
    this.w = [w[0], w[1], w[0] + (W - 1) * cell, w[1] + (H - 1) * cell]; this.cx = (this.w[0] + this.w[2]) / 2; this.cy = (this.w[1] + this.w[3]) / 2; this.lo = lo; this.hi = hi; this.grids = z.map(v => ({ x0: w[0], y0: w[1], cell, nx: W, ny: H, z: v })); this.span = Math.max(this.w[2] - this.w[0], this.w[3] - this.w[1]);
    const R = o.rise, every = o.every || [0.5, 1, 2, 5, 10, 20].find(e => (hi - lo) / e < 45) || 50; this.every = every; this.base = -(o.win ? 6 : Math.max(12, this.span * 0.022)) / 1; this.ground = [0, 1, 2].map(k => { const g = new THREE.Group(); g.visible = false; this.scene.add(g); return g; }); this.made = [false, false, false]; this.parts = new THREE.Group(); this.scene.add(this.parts); this.R = R;
    this.shapes = [];
    this.makeShape = g => {
      const p = new Float32Array(W * H * 3), uv = new Float32Array(W * H * 2);
      for (let j = 0, i = 0; j < H; j++) for (let q = 0; q < W; q++, i++) {
        p[3 * i] = w[0] + q * cell - this.cx;
        p[3 * i + 1] = (g.z[i] - lo) * R;
        p[3 * i + 2] = this.cy - w[1] - j * cell;
        uv[2 * i] = q / (W - 1);
        uv[2 * i + 1] = j / (H - 1);
      }
      const detail = this.keep(new THREE.BufferGeometry());
      detail.setAttribute('position', new THREE.BufferAttribute(p, 3));
      detail.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      const select = terrain(THREE, detail, W, H);
      detail.computeVertexNormals();
      return { detail, select };
    };
    this.grit = this.keep(grit(THREE, this.w[2] - this.w[0], this.w[3] - this.w[1]));
    this.walls();
    this.install();
    this.context = surroundings(THREE, m.features || [], this.w, (x, y) =>
      [x - this.cx, y - this.cy, (this.level(x, y, 0) - lo) * R]);
    this.context.rotation.x = -Math.PI / 2;
    this.context.traverse(q => {
      if (q.geometry) this.keep(q.geometry);
      if (q.material) this.keep(q.material);
      if (q.isInstancedMesh) this.keep(q);
    });
    this.scene.add(this.context);
  }
  /* The finished ground's level at a place, and that level on the picture. */
  level(x, y, k = 1) { return heightAt(this.grids[k], x, y); } at(x, y, z) { return new THREE.Vector3(x - this.cx, (z - this.lo) * this.R, this.cy - y); }
  /* The ground of one step, painted when it is first asked for. */
  paint(k) {
    if (this.made[k]) return; this.made[k] = true; const { m } = this, g = this.grids[k ? 1 : 0], w = this.w, wide = w[2] - w[0], tall = w[3] - w[1], most = Math.min(this.o.pixels, this.r.capabilities.maxTextureSize), f = most / Math.max(wide, tall), c = Object.assign(document.createElement('canvas'), { width: Math.round(wide * f), height: Math.round(tall * f) }), x = c.getContext('2d'), X = a => (a - w[0]) * f, Y = a => (w[3] - a) * f, path = r => { x.beginPath(); r.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); x.closePath(); };
    x.fillStyle = OUT; x.fillRect(0, 0, c.width, c.height); x.fillStyle = LAND; for (const r of m.rings) { path(r); x.fill(); }
    paintLandscape(x, m.features || [], w);
    grain(x);
    const s = m.fig && m.fig.soil; if (k && s && s.D) { const grow = this.o.bold > 1 ? 5 : 0; for (let j = 0; j < s.H; j++) { const y = s.y0 + j * s.cell; if (y < w[1] - 9 || y > w[3] + 9) continue; for (let i = 0; i < s.W; i++) { const v = s.D[j * s.W + i], a = Math.abs(v); if (a < 0.02) continue; const e = i, b = Math.min(5, Math.ceil(a / 0.06)), sg = v < 0; while (i + 1 < s.W) { const u = s.D[j * s.W + i + 1]; if (Math.abs(u) < 0.02 || (u < 0) !== sg || Math.min(5, Math.ceil(Math.abs(u) / 0.06)) !== b) break; i++; } if (k === 1) x.fillStyle = `rgba(${(sg ? CUT : FILL).join()},${0.3 + 0.13 * b})`; else x.fillStyle = `rgba(196,164,134,${0.16 + 0.08 * b})`; const x0 = X(s.x0 + e * s.cell - grow), y0 = Y(y + s.cell + grow); x.fillRect(x0, y0, X(s.x0 + (i + 1) * s.cell + grow) - x0, Y(y - grow) - y0); } } }
    if (k === 2 && m.fig) { const T = m.fig.T; for (const t of m.solids || []) if (t.pad) { path(rect(t.x, t.y, t.pad[0], t.pad[1], t.turn || 0)); x.fillStyle = SOIL; x.fill(); } x.fillStyle = 'rgba(52,44,28,.23)'; x.beginPath(); const sy = m.side > 0 ? -1.1 : 1.1; for (let j = 0; j < T.n; j++) { const a = T.x[j], b = T.y[j]; if (a < w[0] - 45 || a > w[2] + 45 || b < w[1] - 45 || b > w[3] + 45) continue; const r = rect(a - 1.5, b + sy, ...m.size(j), T.turn[j]); r.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); x.closePath(); } x.fill(); }
    const t = this.keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(4, this.r.capabilities.getMaxAnisotropy()); const mat = this.keep(new THREE.MeshLambertMaterial({ map: t, aoMap: k === 1 ? null : this.grit, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 })); const index = k ? 1 : 0;
    if (!this.shapes[index]) this.shapes[index] = this.makeShape(g);
    const surface = new THREE.Mesh(this.shapes[index].detail, mat);
    surface.receiveShadow = k === 2;
    this.ground[k].add(surface);
    // Contours, at their own level
    if (m.h) { const p = []; for (const l of contours(g, this.every)) for (const r of l.lines) for (let i = 1; i < r.length; i++) for (const e of [r[i - 1], r[i]]) p.push(e[0] - this.cx, (l.level - this.lo) * this.R + 0.05, this.cy - e[1]); const G = this.keep(new THREE.BufferGeometry()); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.ground[k].add(new THREE.LineSegments(G, this.keep(new THREE.LineBasicMaterial({ color: 0x3c3826, transparent: true, opacity: k === 2 ? 0.3 : 0.45 })))); }
    for (const r of m.rings) this.ribbon([...r, r[0]], this.o.edge || 2.2, 0x16150f, this.ground[k], k ? 1 : 0, Math.max(0.5, this.span / 2500), true);
  }
  /* A flat strip laid along the ground. */
  ribbon(line, width, colour, into, k, up = 0.4, thin, batch) {
    const p = [], ix = [], step = Math.max(6, this.grids[0].cell * 1.5), w = this.w, pts = []; for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / step)); for (let j = i > 1 ? 1 : 0; j <= n; j++) pts.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); }
    let run = 0; pts.forEach((c, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let ux = b[0] - a[0], uy = b[1] - a[1]; const L = Math.hypot(ux, uy) || 1; ux /= L; uy /= L; const ok = c[0] >= w[0] && c[0] <= w[2] && c[1] >= w[1] && c[1] <= w[3]; for (const s of [-1, 1]) { const x = c[0] - uy * s * width / 2, y = c[1] + ux * s * width / 2, z = heightAt(this.grids[k], Math.max(w[0], Math.min(w[2], x)), Math.max(w[1], Math.min(w[3], y))); p.push(x - this.cx, (z - this.lo) * this.R + up, this.cy - y); } if (ok && run) { const n = 2 * i; ix.push(n - 2, n, n - 1, n - 1, n, n + 1); } run = ok ? 1 : 0; });
    if (!ix.length) return;
    const data = batch || { p: [], ix: [], lines: [] }, offset = data.p.length / 3;
    for (const v of p) data.p.push(v);
    for (const index of ix) data.ix.push(offset + index);
    // A thin centreline stays legible where the ribbon is narrower than a pixel.
    if (thin) for (let i = 0; i < ix.length; i += 6) for (const index of [ix[i], ix[i + 1]]) {
      const a = index * 3;
      data.lines.push((p[a] + p[a + 3]) / 2, (p[a + 1] + p[a + 4]) / 2 + 0.05, (p[a + 2] + p[a + 5]) / 2);
    }
    if (!batch) this.addRibbon(data, colour, into);
  }
  addRibbon({ p, ix, lines }, colour, into) {
    if (!ix.length) return;
    const g = this.keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    into.add(new THREE.Mesh(g, this.keep(new THREE.MeshBasicMaterial({ color: colour, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }))));
    if (lines.length) {
      const l = this.keep(new THREE.BufferGeometry());
      l.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
      into.add(new THREE.LineSegments(l, this.keep(new THREE.LineBasicMaterial({ color: colour }))));
    }
  }
  /* The cut faces of the block of ground. */
  walls() {
    for (const k of [0, 1]) { const g = this.grids[k], { nx: W, ny: H, cell, x0, y0, z } = g, p = [], c = [], A = new THREE.Color('#dfca98'), B = new THREE.Color('#8b7d5f'), side = (pts, col) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], q = (e, top) => [e[0] - this.cx, top ? (e[2] - this.lo) * this.R : this.base, this.cy - e[1]]; for (const v of [q(a, 1), q(a, 0), q(b, 1), q(b, 1), q(a, 0), q(b, 0)]) { p.push(...v); c.push(col.r, col.g, col.b); } } }, edge = (n, f) => Array.from({ length: n }, (_, i) => f(i)); side(edge(W, i => [x0 + i * cell, y0, z[i]]), A); side(edge(W, i => [x0 + i * cell, y0 + (H - 1) * cell, z[(H - 1) * W + i]]), A); side(edge(H, i => [x0, y0 + i * cell, z[i * W]]), B); side(edge(H, i => [x0 + (W - 1) * cell, y0 + i * cell, z[i * W + W - 1]]), B); const G = this.keep(new THREE.BufferGeometry()); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const M = new THREE.Mesh(G, this.keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))); (this.wall = this.wall || [])[k] = M; this.scene.add(M); }
  }
  /* Everything that stands: tables as instances, the rest as one mesh. */
  install() {
    const { m, w } = this; if (!m.fig) return; const T = m.fig.T, by = new Map(), has = j => T.x[j] > w[0] && T.x[j] < w[2] && T.y[j] > w[1] && T.y[j] < w[3]; for (let j = 0; j < T.n; j++) { if (!has(j)) continue; const k = m.kindOf(j), n = k.key; if (!by.has(n)) by.set(n, { k, l: [] }); by.get(n).l.push(j); }
    const skin = this.keep(new THREE.CanvasTexture(panels()));
    skin.colorSpace = THREE.SRGBColorSpace;
    skin.wrapS = skin.wrapT = THREE.RepeatWrapping;
    skin.anisotropy = Math.min(4, this.r.capabilities.getMaxAnisotropy());
    const glass = this.keep(new THREE.MeshPhongMaterial({ map: skin, specular: 0x526984, shininess: 36, side: THREE.DoubleSide }));
    const steel = this.keep(new THREE.MeshLambertMaterial({ color: 0xb6bfc6 }));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), E = new THREE.Euler();
    const one = new THREE.Vector3(1, 1, 1), usual = m.posts.usual;
    for (const { k, l } of by.values()) {
      const [top, frame] = table(k, m.posts, this.o.bold <= 1.01);
      const faces = this.keep(new THREE.InstancedMesh(this.keep(top), glass, l.length));
      faces.castShadow = true;
      const cells = new Map();
      l.forEach((j, i) => {
        const x = T.x[j], y = T.y[j], np = T.np;
        const mid = m.h ? (T.g1[j * np + (np >> 1)] || this.level(x, y)) : 0;
        const z = m.h && T.c[j] ? T.c[j] : mid + usual;
        P.set(x - this.cx, (this.level(x, y) - this.lo) * this.R + z - mid, this.cy - y);
        const slope = Math.atan((T.a[j] || 0) * this.R), turn = -(T.turn[j] || 0) * Math.PI / 180;
        if (k.mount === 'fixed') E.set(0, turn, slope, 'YXZ');
        else E.set(slope, turn, 0, 'YXZ');
        M.compose(P, Q.setFromEuler(E), one);
        faces.setMatrixAt(i, M);
        if (frame) {
          const key = Math.floor(P.x / 96) + ',' + Math.floor(P.z / 96);
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(i);
        }
      });
      this.parts.add(faces);
      // Keep a single two-triangle face per leaf at any range. Bin only the
      // hardware, which is too small to resolve from across the site.
      if (frame) {
        this.keep(frame);
        for (const ids of cells.values()) {
          const batch = this.keep(new THREE.InstancedMesh(frame, steel, ids.length));
          ids.forEach((id, i) => { faces.getMatrixAt(id, M); batch.setMatrixAt(i, M); });
          batch.castShadow = true;
          batch.computeBoundingSphere();
          this.supports.push(batch);
          this.parts.add(batch);
        }
      }
    }
    const pos = [], nor = [], col = [], idx = [], C = new THREE.Color(), add = (geo, x, y, z, turn, c, sc) => { const g = geo, n0 = pos.length / 3, p = g.attributes.position, q = g.attributes.normal, a = -turn * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), bx = x - this.cx, bz = this.cy - y; C.set(c); for (let i = 0; i < p.count; i++) { const u = p.getX(i) * sc, v = p.getZ(i) * sc; pos.push(bx + u * cs + v * sn, z + p.getY(i) * sc, bz - u * sn + v * cs); const nx = q.getX(i), nz = q.getZ(i); nor.push(nx * cs + nz * sn, q.getY(i), -nx * sn + nz * cs); col.push(C.r, C.g, C.b); } for (let i = 0; i < g.index.count; i++) idx.push(n0 + g.index.getX(i)); g.dispose(); };
    for (const s of m.solids || []) { if (s.x < w[0] || s.x > w[2] || s.y < w[1] || s.y > w[3]) continue; const sc = this.o.bold > 1 ? s.marker ? 2.6 : 3 : 1, z = ((s.z != null && isFinite(s.z) ? s.z : this.level(s.x, s.y)) - this.lo) * this.R; for (const q of s.shapes) { if (this.o.bold > 1 && !s.marker && q.box && q.box[2] < 0.3) continue; let g; if (q.box) { g = new THREE.BoxGeometry(q.box[0], q.box[2], q.box[1]); g.translate(q.at[0], q.at[2] + q.box[2] / 2, -q.at[1]); } else { g = new THREE.CylinderGeometry(q.post[0], q.post[0], q.post[1], 7); g.translate(q.at[0], q.at[2] + q.post[1] / 2, -q.at[1]); } add(g, s.x, s.y, z, s.turn || 0, this.o.bold > 1 && s.marker ? '#d8431c' : q.c, sc); } }
    if (pos.length) { const G = this.keep(new THREE.BufferGeometry()); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); G.setIndex(idx); const solids = new THREE.Mesh(G, this.keep(new THREE.MeshLambertMaterial({ vertexColors: true })));
      solids.castShadow = solids.receiveShadow = true;
      this.parts.add(solids); }
    const t = this.o.wire || 1.6 * this.o.bold;
    const cable = { p: [], ix: [], lines: [] };
    for (const c of m.fig.circuits) for (const s of c.segs) {
      if (s.pts && s.pts.length > 1) this.ribbon(s.pts, t, CABLE, this.parts, 1, 0.7, true, cable);
    }
    this.addRibbon(cable, CABLE, this.parts);
    (m.extras || []).forEach(e => { if (e.line) this.ribbon(e.line, e.width || 1.2, e.c || '#8a6d3b', this.parts, 1, 0.45); });
  }
  show(k) { this.step = k; this.paint(k); this.ground.forEach((g, i) => { g.visible = i === k; }); this.wall.forEach((x, i) => { x.visible = i === (k ? 1 : 0); }); this.parts.visible = k === 2; this.context.visible = k !== 1; }
  size(w, h, dpr = 1) { if (!w || !h || (this.pw === w && this.ph === h && this.r.getPixelRatio() === dpr)) return; this.r.setDrawingBufferSize(w, h, dpr); this.pw = w; this.ph = h; this.lens(); }
  /* The free part of the window: the farm is set in its middle, whatever panels stand over the rest. */
  pads(t, r, b, l) { this.pad = [t, r, b, l]; this.lens(); }
  lens() { if (!this.pw) return; const [t, r, b, l] = this.pad || [0, 0, 0, 0]; this.cam.aspect = this.pw / this.ph; if (t || r || b || l) this.cam.setViewOffset(this.pw, this.ph, (r - l) / 2, (b - t) / 2, this.pw, this.ph); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); }
  /* Stand off along a direction until the whole block, or what is asked for, is in the free part. */
  frame(dir, target, what) {
    const [t, r, b, l] = this.pad || [0, 0, 0, 0], w = this.w, z1 = (this.hi - this.lo) * this.R, pts = what || [[w[0], w[1]], [w[2], w[1]], [w[2], w[3]], [w[0], w[3]]].flatMap(p => [this.base, z1].map(z => new THREE.Vector3(p[0] - this.cx, z, this.cy - p[1]))), c = target || new THREE.Vector3(0, z1 * 0.4, 0), d = new THREE.Vector3(...dir).normalize(), tan = Math.tan(this.cam.fov * Math.PI / 360), fy = tan * Math.max(0.2, (this.ph - t - b) / this.ph), fx = tan * this.pw / this.ph * Math.max(0.2, (this.pw - l - r) / this.pw), up = Math.abs(d.y) > 0.99 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0), right = new THREE.Vector3().crossVectors(up, d).normalize(), top = new THREE.Vector3().crossVectors(d, right).normalize(); let D = 10; for (let n = 0; n < 6; n++) { D = 10; for (const p of pts) { const v = p.clone().sub(c), z = v.dot(d); D = Math.max(D, z + Math.abs(v.dot(right)) / fx, z + Math.abs(v.dot(top)) / fy); } if (target) break; let a = [9, -9, 9, -9]; for (const p of pts) { const v = p.clone().sub(c), z = D - v.dot(d), X = v.dot(right) / z, Y = v.dot(top) / z; a = [Math.min(a[0], X), Math.max(a[1], X), Math.min(a[2], Y), Math.max(a[3], Y)]; } c.addScaledVector(right, (a[0] + a[1]) / 2 * D).addScaledVector(top, (a[2] + a[3]) / 2 * D); } this.cam.up.copy(up); this.cam.position.copy(c).addScaledVector(d, D * 1.02); this.cam.lookAt(c); this.cam.near = Math.max(0.5, D / 400); this.cam.far = D * 6 + this.span * 3; this.cam.updateProjectionMatrix(); return c;
  }
  draw() {
    const shape = this.shapes[this.step ? 1 : 0];
    shape.select(this.cam, this.step === 1 || this.o.win ? Infinity : this.grids[0].cell * 65);
    if (this.parts.visible && this.supports) {
      const distance = Math.min(320, Math.max(145, this.r.domElement.height * 0.19));
      for (const mesh of this.supports) mesh.visible = mesh.boundingSphere.distanceToPoint(this.cam.position) < distance;
    }
    // A small shadow map follows the visible rows, staying fixed through
    // short camera movements. The overview uses the painted table shadows.
    const eye = this.cam.position, x = eye.x + this.cx, y = this.cy - eye.z;
    const ground = this.at(x, y, this.level(x, y));
    const shadows = this.parts.visible && eye.distanceTo(ground) < 110 && this.o.bold <= 1;
    if (shadows && (!this.sun.castShadow || this.sun.target.position.distanceTo(ground) > 30)) {
      this.sun.target.position.copy(ground);
      this.sun.position.copy(ground).addScaledVector(this.sunDir, 300);
      this.r.shadowMap.needsUpdate = true;
    }
    this.sun.castShadow = shadows;
    this.r.render(this.scene, this.cam);
  }
  /* Where a place on the ground is on the screen, in CSS pixels. */
  spot(x, y, up = 0) { const v = this.at(x, y, this.level(x, y)); v.y += up; v.project(this.cam); return [(v.x + 1) / 2 * this.pw, (1 - v.y) / 2 * this.ph, v.z < 1]; }
  release() {
    for (const resource of this.kit) resource.dispose();
    this.kit.length = 0;
    this.scene.clear();
  }
  dispose() {
    this.release();
    this.sun.shadow.dispose();
    this.r.dispose();
    this.r.forceContextLoss();
  }
  within(x, y) { return this.m.rings.some(r => inside(r, x, y)); }
}
/* Build in the leaf's own axes, then rotate the rim and braces with the glass.
   Table pitch, slope and the individual post spacing come from the design. */
function table(k, posts, detailed) {
  const top = [], steel = [], D = Math.PI / 180;
  const fixed = k.mount === 'fixed', width = k.W * k.rows;
  function leaf(tilt, offset = 0, drop = 0) {
    function place(g) {
      g.rotateZ(tilt).translate(offset, drop, 0);
      if (fixed) g.rotateY(Math.PI / 2);
      return g;
    }
    const glass = new THREE.PlaneGeometry(width, k.L).rotateX(-Math.PI / 2);
    const uv = glass.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k.rows, uv.getY(i) * Math.max(1, Math.round(k.L / 1.14)));
    top.push(place(glass));
    if (!detailed) return;
    for (const side of [-1, 1]) {
      steel.push(place(new THREE.BoxGeometry(0.035, 0.055, k.L).translate(side * (width - 0.035) / 2, -0.026, 0)));
      steel.push(place(new THREE.BoxGeometry(width, 0.055, 0.035).translate(0, -0.026, side * (k.L - 0.035) / 2)));
    }
    for (let i = 0; i < posts.n; i++) {
      const s = (i - (posts.n - 1) / 2) * posts.gap;
      steel.push(place(new THREE.BoxGeometry(width * 0.91, 0.075, 0.065).translate(0, -0.063, s)));
    }
  }
  if (k.mount === 'ew') {
    const tilt = k.tilt * D;
    for (const sign of [-1, 1]) leaf(-sign * tilt, sign * (width * Math.cos(tilt) / 2 + 0.05), -width * Math.sin(tilt) / 2);
  } else leaf(fixed ? -k.side * k.tilt * D : 32 * D);
  if (detailed) {
    const beam = new THREE.BoxGeometry(0.16, 0.15, k.L).translate(0, -0.17, 0);
    steel.push(fixed ? beam.rotateY(Math.PI / 2) : beam);
    for (let i = 0; i < posts.n; i++) {
      const s = (i - (posts.n - 1) / 2) * posts.gap, h = posts.usual + 1.4;
      steel.push(new THREE.BoxGeometry(0.14, h, 0.14).translate(fixed ? s : 0, -0.18 - h / 2, fixed ? 0 : s));
    }
  }
  return [mergeGeometries(top), detailed ? mergeGeometries(steel) : null];
}

// One half-cut module with an aluminium rim, split strings, cells and busbars.
// Mipmaps average the fine lines at distance without adding a mesh per module.
function panels() {
  const c = Object.assign(document.createElement('canvas'), { width: 512, height: 256 }), x = c.getContext('2d');
  x.fillStyle = '#a8b6bf';
  x.fillRect(0, 0, 512, 256);
  x.fillStyle = '#233957';
  x.fillRect(3, 3, 506, 250);
  for (let j = 0; j < 6; j++) for (let i = 0; i < 12; i++) {
    const a = 5 + i * 41.5 + (i >= 6 ? 4 : 0), b = 5 + j * 41;
    const blue = x.createLinearGradient(a, b, a + 18, b + 40);
    blue.addColorStop(0, '#305687');
    blue.addColorStop(1, '#143664');
    x.fillStyle = blue;
    x.beginPath();
    x.roundRect(a, b, 40.5, 40, 3);
    x.fill();
    x.fillStyle = 'rgba(169,201,236,0.55)';
    for (let k = 0; k < 5; k++) x.fillRect(a + 4 + 8 * k, b, 0.7, 40);
    x.fillStyle = '#7191b4';
    x.fillRect(a, b + 19.5, 40.5, 0.8);
  }
  return c;
}
