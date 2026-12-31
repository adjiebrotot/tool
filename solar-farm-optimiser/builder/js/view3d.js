/* Solar Farm Site Optimiser: the farm in 3D, on its own ground, in three steps: 0 raw land, 1 after cut and fill, 2 after installation.
 * three.js draws; this file only says what stands where. x is east, y is up, z is south, in metres about the window's middle,
 * with the ground's heights drawn `rise` times taller and everything standing on it at its true size.
 * m: the drawings' model, with: posts { n, gap, usual }, mount, tilt, side (1 the panels face north), lists of
 *    solids [{ x, y, turn, z, shapes: [{ box, at, c } | { post, at, c }], kit: [{ piece, at, turn } | { yard }], pad, marker }].
 * The equipment is farm-kit/plant.js, the light and the soil farm-kit/daylight.js, and a table of panels table.js. */
import { T, L2, loadThree } from '../../../substation-designer/builder/js/mesh.js';
import { terrain } from '../../../farm-kit/terrain.js';
import { paintLandscape, surroundings } from '../../../farm-kit/landscape.js';
import { daylight, platform, soil, stone, track, release as releaseSoil } from '../../../farm-kit/daylight.js';
import { connection, createPlant, enclose, fence, painted, release as releasePlant, surface, switching, yard } from '../../../farm-kit/plant.js';
import { contours, heightAt } from '../../sf-heights.js';
import { changeOn } from '../../sf-earth.js';
import { rect, box, inside } from '../../sf-land.js';
import { glassOf, table } from './table.js';

await loadThree();
const LAND = '#b0a76c', OUT = '#b3ae9c', SOIL = '#bda184', CUT = [194, 74, 40], FILL = [38, 106, 176], CABLE = 0xe8611c, GRAVEL = 0xa79c88;
// The ground's picture is painted in the legend's colours, and lit to come out as them
const LIT = new T.Color(0.66, 0.66, 0.66);
const D2R = Math.PI / 180;
export class FarmView {
  /* o: { win [x0, y0, x1, y1], rise, every (contour step), cells (mesh points along the long side), pixels (of the ground's picture), bold (parts drawn larger, for a picture of the whole farm), wake (called when a finer mesh is ready to be drawn) } */
  constructor(canvas, m, o = {}) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }); r.setClearColor(0, 0);
    this.cam = new T.PerspectiveCamera(34, 1, 2, 60000); this.scene = new T.Scene(); this.sunDir = new T.Vector3(); this.facing(m);
    this.light = daylight(r, this.scene, { up: 'y', dir: this.sunDir });
    this.kit = [];
    this.rebuild(m, o);
  }
  // The sun stands on the side the fixed panels face
  facing(m) { return this.sunDir.set(0.6, 1.1, m.side > 0 ? -0.7 : 0.7).normalize(); }
  // Edits and height changes keep the canvas, WebGL context and controls.
  rebuild(m, o) {
    this.release();
    this.m = m;
    this.o = { rise: 3, cells: 420, pixels: 4096, bold: 1, ...o };
    if (this.facing(m).distanceTo(this.light.dir) > 0.01) this.light.aim(this.sunDir);
    this.scene.add(this.light.sun, this.light.hemi, this.light.sun.target);
    this.step = 2;
    this.supports = []; this.tables = []; this.lines = [];
    this.build();
  }
  keep(t) { this.kit.push(t); return t; }
  build() {
    const { m, o } = this, b = o.win || box(m.rings), span = Math.max(b[2] - b[0], b[3] - b[1]), pad = o.win ? 0 : Math.max(60, span * 0.05); let w = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad]; const h = m.h; if (h) w = [Math.max(w[0], h.x0), Math.max(w[1], h.y0), Math.min(w[2], h.x0 + (h.nx - 1) * h.cell), Math.min(w[3], h.y0 + (h.ny - 1) * h.cell)];
    const cell = Math.max(o.win ? 1 : 2, Math.max(w[2] - w[0], w[3] - w[1]) / o.cells), W = Math.floor((w[2] - w[0]) / cell) + 1, H = Math.floor((w[3] - w[1]) / cell) + 1, z = [new Float32Array(W * H), new Float32Array(W * H)], s = m.fig && m.fig.soil; let lo = Infinity, hi = -Infinity;
    for (let j = 0, i = 0; j < H; j++) for (let q = 0; q < W; q++, i++) { const x = w[0] + q * cell, y = w[1] + j * cell, a = h ? heightAt(h, x, y) : 0; z[0][i] = a; z[1][i] = a + (s && s.D ? changeOn(s, x, y) : 0); if (a < lo) lo = a; if (a > hi) hi = a; }
    this.w = [w[0], w[1], w[0] + (W - 1) * cell, w[1] + (H - 1) * cell]; this.cx = (this.w[0] + this.w[2]) / 2; this.cy = (this.w[1] + this.w[3]) / 2; this.lo = lo; this.hi = hi; this.grids = z.map(v => ({ x0: w[0], y0: w[1], cell, nx: W, ny: H, z: v })); this.span = Math.max(this.w[2] - this.w[0], this.w[3] - this.w[1]);
    if (s) this.flatten();
    const R = o.rise, every = o.every || [0.5, 1, 2, 5, 10, 20].find(e => (hi - lo) / e < 45) || 50; this.every = every; this.base = -(o.win ? 6 : Math.max(12, this.span * 0.022)) / 1; this.ground = [0, 1, 2].map(k => { const g = new T.Group(); g.visible = false; this.scene.add(g); return g; }); this.made = [false, false, false]; this.parts = new T.Group(); this.scene.add(this.parts); this.R = R;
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
      const detail = this.keep(new T.BufferGeometry());
      detail.setAttribute('position', new T.BufferAttribute(p, 3));
      detail.setAttribute('uv', new T.BufferAttribute(uv, 2));
      const select = terrain(T, detail, W, H);
      detail.computeVertexNormals();
      return { detail, select };
    };
    this.walls();
    // What stands on the ground, z up as plant.js has it, laid into this y up scene
    this.stand = new T.Group(); this.stand.rotation.x = -Math.PI / 2; this.plant = createPlant({ wake: o.wake }); this.stand.add(this.plant.group);
    this.install();
    this.parts.add(this.stand);
    this.context = surroundings(m.features || [], this.w, (x, y) =>
      [x - this.cx, y - this.cy, (this.level(x, y, 0) - lo) * R], { wake: o.wake, up: 'y' });
    this.context.rotation.x = -Math.PI / 2;
    this.context.traverse(q => { if (q.userData.shared) return; if (q.geometry) this.keep(q.geometry); if (q.material) this.keep(q.material); });
    this.scene.add(this.context);
    this.light.follow(new T.Vector3(1e7, 0, 0), 1, 0, true); // (the next frame draws the shadows anew)
  }
  /* A pad is smaller than a cell of the drawn ground, so the cells about it are brought down to its level: none of the
     soil that was dug away stands through its stone. */
  flatten() {
    const { x0, y0, cell, nx, ny, z } = this.grids[1];
    for (const s of this.m.solids || []) {
      if (!s.pad || s.z == null || !isFinite(s.z)) continue;
      const c = Math.cos((s.turn || 0) * D2R), n = Math.sin((s.turn || 0) * D2R), a = s.pad[0] / 2 + cell, b = s.pad[1] / 2 + cell, r = Math.hypot(a, b), from = (v, o) => Math.max(0, Math.ceil((v - r - o) / cell)), to = (v, o, m) => Math.min(m - 1, Math.floor((v + r - o) / cell));
      for (let j = from(s.y, y0); j <= to(s.y, y0, ny); j++) for (let i = from(s.x, x0); i <= to(s.x, x0, nx); i++) { const u = x0 + i * cell - s.x, v = y0 + j * cell - s.y; if (Math.abs(u * c - v * n) < a && Math.abs(u * n + v * c) < b) z[j * nx + i] = Math.min(z[j * nx + i], s.z - 0.02); }
    }
  }
  /* The finished ground's level at a place, and that level on the picture. */
  level(x, y, k = 1) { return heightAt(this.grids[k], x, y); } at(x, y, z) { return new T.Vector3(x - this.cx, (z - this.lo) * this.R, this.cy - y); }
  /* The ground of one step, painted when it is first asked for. */
  paint(k) {
    if (this.made[k]) return; this.made[k] = true; const { m } = this, g = this.grids[k ? 1 : 0], w = this.w, wide = w[2] - w[0], tall = w[3] - w[1], most = Math.min(this.o.pixels, this.r.capabilities.maxTextureSize), f = most / Math.max(wide, tall), c = Object.assign(document.createElement('canvas'), { width: Math.round(wide * f), height: Math.round(tall * f) }), x = c.getContext('2d'), X = a => (a - w[0]) * f, Y = a => (w[3] - a) * f, path = r => { x.beginPath(); r.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); x.closePath(); };
    x.fillStyle = OUT; x.fillRect(0, 0, c.width, c.height); x.fillStyle = LAND; for (const r of m.rings) { path(r); x.fill(); }
    paintLandscape(x, m.features || [], w);
    const s = m.fig && m.fig.soil; if (k && s && s.D) { const grow = this.o.bold > 1 ? 5 : 0; for (let j = 0; j < s.H; j++) { const y = s.y0 + j * s.cell; if (y < w[1] - 9 || y > w[3] + 9) continue; for (let i = 0; i < s.W; i++) { const v = s.D[j * s.W + i], a = Math.abs(v); if (a < 0.02) continue; const e = i, b = Math.min(5, Math.ceil(a / 0.06)), sg = v < 0; while (i + 1 < s.W) { const u = s.D[j * s.W + i + 1]; if (Math.abs(u) < 0.02 || (u < 0) !== sg || Math.min(5, Math.ceil(Math.abs(u) / 0.06)) !== b) break; i++; } if (k === 1) x.fillStyle = `rgba(${(sg ? CUT : FILL).join()},${0.3 + 0.13 * b})`; else x.fillStyle = `rgba(196,164,134,${0.16 + 0.08 * b})`; const x0 = X(s.x0 + e * s.cell - grow), y0 = Y(y + s.cell + grow); x.fillRect(x0, y0, X(s.x0 + (i + 1) * s.cell + grow) - x0, Y(y - grow) - y0); } } }
    if (k === 2 && m.fig && this.o.bold > 1) for (const t of m.solids || []) if (t.pad) { path(rect(t.x, t.y, t.pad[0], t.pad[1], t.turn || 0)); x.fillStyle = SOIL; x.fill(); }
    const t = this.keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(8, this.r.capabilities.getMaxAnisotropy()); const mat = this.keep(soil({ map: t, tint: LIT, up: 'y', grain: this.o.bold > 1 ? 0 : k === 1 ? 0.4 : 0.8, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 })); const index = k ? 1 : 0;
    if (!this.shapes[index]) this.shapes[index] = this.makeShape(g);
    const land = new T.Mesh(this.shapes[index].detail, mat);
    land.receiveShadow = true;
    this.ground[k].add(land);
    // Contours, at their own level
    if (m.h) { const p = []; for (const l of contours(g, this.every)) for (const r of l.lines) for (let i = 1; i < r.length; i++) for (const e of [r[i - 1], r[i]]) p.push(e[0] - this.cx, (l.level - this.lo) * this.R + 0.05, this.cy - e[1]); const G = this.keep(new T.BufferGeometry()); G.setAttribute('position', new T.Float32BufferAttribute(p, 3)); this.ground[k].add(new T.LineSegments(G, this.keep(new T.LineBasicMaterial({ color: 0x3c3826, transparent: true, opacity: k === 2 ? 0.3 : 0.45 })))); }
    for (const r of m.rings) this.line([this.drape([...r, r[0]], k ? 1 : 0, 0.5)], 0x16150f, this.o.edge || 2.2, this.ground[k]);
  }
  // A line's places along the ground, cut into runs where it leaves the block, each [x, y, z] in the scene
  drape(line, k, up) {
    const w = this.w, step = Math.max(3, this.grids[0].cell), runs = [[]];
    for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let j = i > 1 ? 1 : 0; j <= n; j++) { const x = a[0] + (b[0] - a[0]) * j / n, y = a[1] + (b[1] - a[1]) * j / n; if (x >= w[0] && x <= w[2] && y >= w[1] && y <= w[3]) runs[runs.length - 1].push([x - this.cx, (this.level(x, y, k) - this.lo) * this.R + up, this.cy - y]); else if (runs[runs.length - 1].length) runs.push([]); } }
    return runs.filter(r => r.length > 1);
  }
  // Lines as wide on the screen near and far, in pixels of the page
  line(draped, colour, width, into) {
    const p = []; for (const runs of draped) for (const r of runs) for (let i = 1; i < r.length; i++) p.push(...r[i - 1], ...r[i]);
    if (!p.length) return;
    const g = this.keep(new L2.Geo()); g.setPositions(p);
    const m = this.keep(new L2.Mat({ color: colour, linewidth: width, toneMapped: false })); m.resolution.set(this.pw || 1, this.ph || 1); this.lines.push(m);
    into.add(new L2.Seg(g, m));
  }
  /* The cut faces of the block of ground. */
  walls() {
    for (const k of [0, 1]) { const g = this.grids[k], { nx: W, ny: H, cell, x0, y0, z } = g, p = [], c = [], A = new T.Color('#dfca98'), B = new T.Color('#8b7d5f'), side = (pts, col) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], q = (e, top) => [e[0] - this.cx, top ? (e[2] - this.lo) * this.R : this.base, this.cy - e[1]]; for (const v of [q(a, 1), q(a, 0), q(b, 1), q(b, 1), q(a, 0), q(b, 0)]) { p.push(...v); c.push(col.r, col.g, col.b); } } }, edge = (n, f) => Array.from({ length: n }, (_, i) => f(i)); side(edge(W, i => [x0 + i * cell, y0, z[i]]), A); side(edge(W, i => [x0 + i * cell, y0 + (H - 1) * cell, z[(H - 1) * W + i]]), A); side(edge(H, i => [x0, y0 + i * cell, z[i * W]]), B); side(edge(H, i => [x0 + (W - 1) * cell, y0 + i * cell, z[i * W + W - 1]]), B); const G = this.keep(new T.BufferGeometry()); G.setAttribute('position', new T.Float32BufferAttribute(p, 3)); G.setAttribute('color', new T.Float32BufferAttribute(c, 3)); const M = new T.Mesh(G, this.keep(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false }))); (this.wall = this.wall || [])[k] = M; this.scene.add(M); }
  }
  /* Everything that stands: the glass of every table as one draw a kind, their steel dealt out by distance as the eye
     moves, and the stations, batteries and fences as the plant they are. */
  install() {
    const { m, w } = this; if (!m.fig) return;
    const F = m.fig.T, by = new Map(), M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), E = new T.Euler(), one = new T.Vector3(1, 1, 1), usual = m.posts.usual;
    for (let j = 0; j < F.n; j++) { if (F.x[j] <= w[0] || F.x[j] >= w[2] || F.y[j] <= w[1] || F.y[j] >= w[3]) continue; const k = m.kindOf(j); if (!by.has(k.key)) by.set(k.key, { k, l: [] }); by.get(k.key).l.push(j); }
    const glass = by.size && this.keep(glassOf(this.r.capabilities.getMaxAnisotropy())); if (glass) this.keep(glass.map);
    for (const { k, l } of by.values()) {
      const made = table(k, m.posts), faces = this.keep(new T.InstancedMesh(this.keep(made.glass), glass, l.length)); this.keep(made.near); this.keep(made.far);
      l.forEach((j, i) => {
        const x = F.x[j], y = F.y[j], np = F.np;
        const mid = m.h ? (F.g1[j * np + (np >> 1)] || this.level(x, y)) : 0;
        const z = m.h && F.c[j] ? F.c[j] : mid + usual;
        P.set(x - this.cx, (this.level(x, y) - this.lo) * this.R + z - mid, this.cy - y);
        const slope = Math.atan((F.a[j] || 0) * this.R), turn = -(F.turn[j] || 0) * D2R;
        if (k.mount === 'fixed') E.set(0, turn, slope, 'YXZ');
        else E.set(slope, turn, 0, 'YXZ');
        faces.setMatrixAt(i, M.compose(P, Q.setFromEuler(E), one));
      });
      faces.castShadow = faces.receiveShadow = true;
      this.parts.add(faces);
      if (this.o.bold > 1) continue;
      const steel = [made.near, made.far].map(g => { const s = this.keep(new T.InstancedMesh(g, surface('plain'), l.length)); s.userData.shared = true; s.castShadow = s.receiveShadow = true; s.frustumCulled = false; s.visible = false; s.count = 0; s.instanceMatrix.setUsage(T.DynamicDrawUsage); this.supports.push(s); this.parts.add(s); return s; });
      this.tables.push({ at: faces.instanceMatrix.array, n: l.length, steel, half: k.L / 2 });
    }
    if (this.o.bold > 1) this.blocks(); else this.plants();
    // Cables are buried in practice; here a line over the ground shows where
    this.line(m.fig.circuits.flatMap(c => c.segs.filter(s => s.pts && s.pts.length > 1).map(s => this.drape(s.pts, 1, 0.6))), CABLE, this.o.wire || 2.4, this.parts);
    for (const e of m.extras || []) if (e.line && !e.fence && !e.road) this.line([this.drape(e.line, 1, 0.45)], new T.Color(e.c || '#8a6d3b'), 2, this.parts);
  }
  // The stations and all else with a pad, each piece of plant where the part's own file puts it
  plants() {
    const { m, w, plant: P } = this, beds = [], within = (x, y) => x > w[0] && x < w[2] && y > w[1] && y < w[3], up = (x, y) => (this.level(x, y) - this.lo) * this.R, at = (x, y) => [x - this.cx, y - this.cy, up(x, y)];
    for (const s of m.solids || []) {
      if (!within(s.x, s.y) || !s.kit) continue;
      const [x, y, here] = at(s.x, s.y), turn = -(s.turn || 0), c = Math.cos(turn * D2R), n = Math.sin(turn * D2R), [l, b] = s.pad || [0, 0], ground = (u, v) => up(Math.max(w[0], Math.min(w[2], s.x + u * c - v * n)), Math.max(w[1], Math.min(w[3], s.y + u * n + v * c)));
      // Without a level of its own a pad is built up to the highest ground under it
      const z = s.z != null && isFinite(s.z) ? (s.z - this.lo) * this.R + 0.15 : s.pad ? 0.15 + Math.max(...[-0.5, 0, 0.5].flatMap(i => [-0.5, 0, 0.5].map(j => ground(i * l, j * b)))) : here;
      if (s.pad) beds.push({ x, y, z, l, w: b, a: turn * D2R, ground });
      const put = yard(P, [x, y, z], turn);
      for (const q of s.kit) {
        if (q.yard === 'connection') connection(P, put, ...s.pad, m.kv); else if (q.yard === 'switching') switching(P, put, ...s.pad); else if (q.yard === 'fenced') enclose(P, put, ...s.pad); else put(q.piece, q.at[0], q.at[1], q.turn || 0);
      }
    }
    for (const s of (m.fig.strings && m.fig.strings.list) || []) if (within(s.x, s.y)) P.add('strings', ...at(s.x, s.y), s.turn ? -s.turn : 0);
    if (beds.length) { const g = this.keep(platform(beds)), q = new T.Mesh(g, this.keep(stone(GRAVEL, { up: 'y', edge: false, depthWrite: true, polygonOffset: false }))); q.castShadow = q.receiveShadow = true; this.stand.add(q); }
    const flat = p => [p[0], -p[2], p[1]], roads = [];
    for (const e of m.extras || []) {
      if (!e.line) continue;
      if (e.road) for (const r of this.drape(e.line, 1, 0.05)) roads.push({ w: e.road, st: r.map(flat) });
      // A bay every 3 m, each standing on its own bit of ground
      if (e.fence) { const l = [...e.line, e.line[0]], pts = []; for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3)); for (let j = i > 1 ? 1 : 0; j <= n && pts.length < 4000; j++) { const x = a[0] + (b[0] - a[0]) * j / n, y = a[1] + (b[1] - a[1]) * j / n; if (within(x, y)) pts.push(at(x, y)); } } if (pts.length > 1) fence(P, pts, { kind: 'fence-plain', shut: false }); this.line([this.drape(l, 1, 1)], 0x5d646a, 1, this.parts); }
    }
    const g = roads.length && track(roads);
    if (g) { const q = new T.Mesh(this.keep(g), this.keep(stone(0xac9f87, { up: 'y' }))); q.receiveShadow = true; this.stand.add(q); }
  }
  // For a picture of the whole farm each station is a plain block, drawn larger than it is
  blocks() {
    const { m, w } = this, parts = [], C = new T.Color();
    for (const s of m.solids || []) {
      if (s.x < w[0] || s.x > w[2] || s.y < w[1] || s.y > w[3]) continue;
      const k = s.marker ? 2.6 : 3, z = ((s.z != null && isFinite(s.z) ? s.z : this.level(s.x, s.y)) - this.lo) * this.R;
      for (const q of s.shapes) {
        if (!s.marker && q.box && q.box[2] < 0.3) continue;
        const g = q.box ? new T.BoxGeometry(q.box[0], q.box[2], q.box[1]).translate(0, q.box[2] / 2, 0) : new T.CylinderGeometry(q.post[0], q.post[0], q.post[1], 7).translate(0, q.post[1] / 2, 0);
        C.set(s.marker ? '#d8431c' : q.c); parts.push([g.translate(q.at[0], q.at[2], -q.at[1]).scale(k, k, k).rotateY(-(s.turn || 0) * D2R).translate(s.x - this.cx, z, this.cy - s.y), [C.r, C.g, C.b]]);
      }
    }
    if (!parts.length) return;
    const q = new T.Mesh(this.keep(painted(parts, 0.7).geometry), surface('plain')); q.castShadow = q.receiveShadow = true; this.parts.add(q);
  }
  show(k) { this.step = k; this.paint(k); this.ground.forEach((g, i) => { g.visible = i === k; }); this.wall.forEach((x, i) => { x.visible = i === (k ? 1 : 0); }); this.parts.visible = k === 2; this.context.visible = k !== 1; }
  size(w, h, dpr = 1) { if (!w || !h || (this.pw === w && this.ph === h && this.r.getPixelRatio() === dpr)) return; this.r.setDrawingBufferSize(w, h, dpr); this.pw = w; this.ph = h; for (const l of this.lines) l.resolution.set(w, h); this.lens(); }
  /* The free part of the window: the farm is set in its middle, whatever panels stand over the rest. */
  pads(t, r, b, l) { this.pad = [t, r, b, l]; this.lens(); }
  lens() { if (!this.pw) return; const [t, r, b, l] = this.pad || [0, 0, 0, 0]; this.cam.aspect = this.pw / this.ph; if (t || r || b || l) this.cam.setViewOffset(this.pw, this.ph, (r - l) / 2, (b - t) / 2, this.pw, this.ph); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); }
  /* Stand off along a direction until the whole block, or what is asked for, is in the free part. */
  frame(dir, target, what) {
    const [t, r, b, l] = this.pad || [0, 0, 0, 0], w = this.w, z1 = (this.hi - this.lo) * this.R, pts = what || [[w[0], w[1]], [w[2], w[1]], [w[2], w[3]], [w[0], w[3]]].flatMap(p => [this.base, z1].map(z => new T.Vector3(p[0] - this.cx, z, this.cy - p[1]))), c = target || new T.Vector3(0, z1 * 0.4, 0), d = new T.Vector3(...dir).normalize(), tan = Math.tan(this.cam.fov * Math.PI / 360), fy = tan * Math.max(0.2, (this.ph - t - b) / this.ph), fx = tan * this.pw / this.ph * Math.max(0.2, (this.pw - l - r) / this.pw), up = Math.abs(d.y) > 0.99 ? new T.Vector3(0, 0, -1) : new T.Vector3(0, 1, 0), right = new T.Vector3().crossVectors(up, d).normalize(), top = new T.Vector3().crossVectors(d, right).normalize(); let D = 10; for (let n = 0; n < 6; n++) { D = 10; for (const p of pts) { const v = p.clone().sub(c), z = v.dot(d); D = Math.max(D, z + Math.abs(v.dot(right)) / fx, z + Math.abs(v.dot(top)) / fy); } if (target) break; let a = [9, -9, 9, -9]; for (const p of pts) { const v = p.clone().sub(c), z = D - v.dot(d), X = v.dot(right) / z, Y = v.dot(top) / z; a = [Math.min(a[0], X), Math.max(a[1], X), Math.min(a[2], Y), Math.max(a[3], Y)]; } c.addScaledVector(right, (a[0] + a[1]) / 2 * D).addScaledVector(top, (a[2] + a[3]) / 2 * D); } this.cam.up.copy(up); this.cam.position.copy(c).addScaledVector(d, D * 1.02); this.cam.lookAt(c); this.cam.near = Math.max(0.5, D / 400); this.cam.far = D * 6 + this.span * 3; this.cam.updateProjectionMatrix(); return c;
  }
  /* now: for a picture, which waits for every mesh it needs */
  draw(now = false) {
    const cam = this.cam, eye = cam.position, tall = this.r.domElement.height; cam.updateMatrixWorld();
    this.shapes[this.step ? 1 : 0].select(cam, this.step === 1 || this.o.win ? Infinity : this.grids[0].cell * 65);
    const local = this.local || (this.local = new T.Vector3()); local.set(eye.x, -eye.z, eye.y);
    if (this.parts.visible) { this.deal(tall); this.plant.update(local, tall, now); }
    if (this.context.visible) this.context.userData.look(local, tall, now);
    // The shadows cover what the eye is on: round the place looked at, or just ahead where it looks along the ground
    const ahead = cam.getWorldDirection(this.ahead || (this.ahead = new T.Vector3())), x = Math.max(this.w[0], Math.min(this.w[2], eye.x + this.cx)), y = Math.max(this.w[1], Math.min(this.w[3], this.cy - eye.z)), over = Math.max(2, eye.y - (this.level(x, y) - this.lo) * this.R), far = Math.min(this.span * 2, ahead.y < -0.01 ? over / -ahead.y : Infinity, over * 5 + 40);
    cam.near = Math.max(0.12, Math.min(60, far / 100, over * 0.25)); cam.updateProjectionMatrix();
    const at = (this.spotted || (this.spotted = new T.Vector3())).copy(eye).addScaledVector(ahead, far);
    if (this.o.win || far > this.span) at.set(0, 0, 0);
    this.light.follow(at, this.o.win ? this.span * 0.75 : Math.max(50, Math.min(this.span * 0.75, far * 0.95)), 40, now || this.stale === 2);
    if (now || this.stale === 2) this.stale = 0;
    this.r.render(this.scene, cam);
  }
  /* Which tables show their steel: every bolt of it near the eye, its posts and beams for some rows further, and none
     where it is thinner than a pixel. Those behind the eye are left out. */
  deal(tall) {
    const e = this.cam.position, d = this.cam.getWorldDirection(new T.Vector3()), zoom = Math.max(1, Math.min(2, tall / 1000)), near = 38 * zoom, far = 260 * zoom;
    for (const { at, n, steel, half } of this.tables) {
      const c = [0, 0], out = steel.map(s => s.instanceMatrix.array);
      for (let i = 0; i < n; i++) {
        const o = 16 * i, x = at[o + 12] - e.x, y = at[o + 13] - e.y, z = at[o + 14] - e.z, q = Math.sqrt(x * x + y * y + z * z) - half; if (q > far || (q > 30 && x * d.x + y * d.y + z * d.z < -half)) continue;
        const l = q < near ? 0 : 1, t = 16 * c[l]++; for (let j = 0; j < 16; j++) out[l][t + j] = at[o + j];
      }
      steel.forEach((s, l) => { if (s.count !== c[l]) this.stale = this.stale || 1; s.count = c[l]; s.visible = c[l] > 0; if (c[l]) { s.instanceMatrix.clearUpdateRanges(); s.instanceMatrix.addUpdateRange(0, 16 * c[l]); s.instanceMatrix.needsUpdate = true; } });
    }
  }
  // Once the eye rests, the posts that came near throw their shadows too; true where that needs a frame
  settle() { if (this.stale !== 1) return false; this.stale = 2; return true; }
  /* Where a place on the ground is on the screen, in CSS pixels. */
  spot(x, y, up = 0) { const v = this.at(x, y, this.level(x, y)); v.y += up; v.project(this.cam); return [(v.x + 1) / 2 * this.pw, (1 - v.y) / 2 * this.ph, v.z < 1]; }
  release() {
    if (this.plant) this.plant.dispose();
    if (this.context) this.context.userData.plant.dispose();
    for (const resource of this.kit) resource.dispose();
    this.kit.length = 0;
    this.scene.clear();
  }
  dispose() {
    this.release();
    this.light.dispose();
    releasePlant(); releaseSoil();
    this.r.dispose();
    this.r.forceContextLoss();
  }
  within(x, y) { return this.m.rings.some(r => inside(r, x, y)); }
}
