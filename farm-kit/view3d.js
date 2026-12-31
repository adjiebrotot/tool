/* The 3D view of a farm on its real ground: land as it is, land once cut and filled, and whatever the tool
   stands on it. three.js comes from its CDN the first time a 3D view opens.

   The scene is z up and in metres about the middle of the site. Heights alone may be drawn taller than they
   are (S.up); everything set on the ground keeps its true size. The ground is the site's 30 m squares, split
   finely where something is built, so a pad's edge is as sharp as its 2 m squares.

     const S = await createScene(host)
     S.land(model, built)        the ground; model: { G, round, rings, B, roads }, built: draw it cut and filled
     S.look({ eye, at })         S.fit(kind)   S.show()   S.pause()
     S.world                     a group the tool fills with its own meshes
     S.picture(w, h)             a canvas of what the camera sees */
import { grain, grit, paintLandscape, surroundings } from './landscape.js';
import { terrain } from './terrain.js';

let T = null, Orbit = null, BGU = null, L2 = null, loading = null;
export function loadThree() {
  if (T) return Promise.resolve(T);
  if (!loading) loading = Promise.all([import('three'), import('three/addons/controls/OrbitControls.js'), import('three/addons/utils/BufferGeometryUtils.js'), import('three/addons/lines/LineSegments2.js'), import('three/addons/lines/LineSegmentsGeometry.js'), import('three/addons/lines/LineMaterial.js')])
    .then(([t, o, b, s, g, m]) => { T = t; Orbit = o.OrbitControls; BGU = b; L2 = { Seg: s.LineSegments2, Geo: g.LineSegmentsGeometry, Mat: m.LineMaterial }; return T; }).catch(e => { loading = null; throw e; });
  return loading;
}
const FH = () => window.FarmHeights, FL = () => window.FarmLand;
const hex = h => { const c = new T.Color(h); return [c.r, c.g, c.b]; }, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const LOOKS = {
  day: { sky: ['#86B4DF', '#E1ECF2'], in: '#A7A273', out: '#B0AB96', line: '#4E4A2C', cut: '#B8492B', fill: '#2A69AE', stone: '#CFC7B8', road: '#D9D1C2', hemi: 1.67, sun: 2.06, slab: '#CDBB8C' },
  night: { sky: ['#0B1526', '#26364F'], in: '#6E6C4C', out: '#605E54', line: '#1B1A10', cut: '#D2694A', fill: '#4C8FD8', stone: '#A8A296', road: '#B5AEA1', hemi: 1.15, sun: 1.2, slab: '#7D7154' },
};

/* ── Shapes ── */
// A body drawn through rings: each { c: [x, y, z], w, h, n } lies across x; n is how square it is (2 an ellipse, 6 all but a box)
export function loft(rings, segs = 16, shut = true) {
  const P = [], I = [];
  rings.forEach(r => { const a0 = (r.turn || 0) * Math.PI / 180, C = Math.cos(a0), D = Math.sin(a0); for (let i = 0; i < segs; i++) { const t = i / segs * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), e = 2 / (r.n || 2), y = Math.sign(c) * Math.pow(Math.abs(c), e) * r.w / 2 + (r.off || 0), z = Math.sign(s) * Math.pow(Math.abs(s), e) * r.h / 2; P.push(r.c[0], r.c[1] + y * C - z * D, r.c[2] + y * D + z * C); } });
  for (let k = 1; k < rings.length; k++) for (let i = 0; i < segs; i++) { const a = (k - 1) * segs + i, b = (k - 1) * segs + (i + 1) % segs, c = k * segs + i, d = k * segs + (i + 1) % segs; I.push(a, b, d, a, d, c); }
  if (shut) [0, rings.length - 1].forEach(k => { const m = P.length / 3; P.push(...rings[k].c); for (let i = 0; i < segs; i++) { const a = k * segs + i, b = k * segs + (i + 1) % segs; if (k) I.push(a, b, m); else I.push(b, a, m); } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export const box = (x, y, z, l, w, h) => { const g = new T.BoxGeometry(l, w, h); g.translate(x, y, z + h / 2); return g; };
export const rod = (a, b, r0, r1 = r0, segs = 10) => { const A = new T.Vector3(...a), V = new T.Vector3(...b).sub(A), l = V.length(), g = new T.CylinderGeometry(r1, r0, l, segs); g.translate(0, l / 2, 0); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), V.normalize())); g.translate(...a); return g; };
export const join = list => { const l = list.filter(Boolean).map(g => { const q = g.index ? g.toNonIndexed() : g; Object.keys(q.attributes).forEach(k => { if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); }); return q; }); return l.length ? BGU.mergeGeometries(l) : null; };

export async function createScene(host, opt = {}) {
  await loadThree();
  const R = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }); R.outputColorSpace = T.SRGBColorSpace; R.toneMapping = T.NoToneMapping; R.shadowMap.enabled = true; R.shadowMap.autoUpdate = false; R.shadowMap.type = T.PCFSoftShadowMap;
  host.textContent = ''; host.appendChild(R.domElement); const over = document.createElement('canvas'); over.className = 'fk-three-over'; host.appendChild(over);
  R.domElement.tabIndex = 0; R.domElement.setAttribute('aria-label', opt.label || '3D view');
  const S = { up: 2, T, scene: new T.Scene(), world: new T.Group(), R, el: R.domElement, live: false, spin: null, after: null, names: null, slab: false, big: 1 };
  const cam = S.cam = new T.PerspectiveCamera(38, 1, 1, 60000); cam.up.set(0, 0, 1); const ctl = S.ctl = new Orbit(cam, R.domElement);
  Object.assign(ctl, { enableDamping: false, minDistance: 25, maxDistance: 45000, maxPolarAngle: Math.PI * 0.495, zoomSpeed: 1.1, screenSpacePanning: false });
  const hemi = new T.HemisphereLight(0xffffff, 0xb5b09c, 1), sun = new T.DirectionalLight(0xfff8ec, 2), DIR = new T.Vector3(-0.3, -0.78, 0.66).normalize(); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
  S.scene.add(hemi, sun, sun.target, S.world); const ground = new T.Group(), lines = new T.Group(); S.scene.add(ground, lines);
  let L = LOOKS.day, M = null, o0 = [0, 0, 0], dirty = true, raf = 0, W = 0, H = 0, lineFor = '';
  const X = x => x - o0[0], Y = y => y - o0[1], Z = S.Z = z => (z - o0[2]) * S.up; S.at = (x, y, z) => new T.Vector3(X(x), Y(y), Z(z == null ? S.level(x, y) : z)); S.from = v => [v.x + o0[0], v.y + o0[1]];
  S.level = (x, y) => (M ? (M.built && M.B ? M.B.at(x, y) : inG(x, y) ? FH().at(M.G, x, y) : M.round ? FH().at(M.round, x, y) : FH().at(M.G, x, y)) : 0);
  const inG = (x, y) => { const G = M.G; return x >= G.x0 && y >= G.y0 && x <= G.x0 + (G.nx - 1) * G.cell && y <= G.y0 + (G.ny - 1) * G.cell; };
  function empty(group) {
    for (const child of group.children.slice()) {
      group.remove(child);
      child.traverse(q => {
        if (q.geometry && !q.userData.shared) q.geometry.dispose();
        if (q.isInstancedMesh) q.dispose();
        if (q.material && !q.material.userData.shared) {
          if (q.material.map) q.material.map.dispose();
          if (q.material.aoMap) q.material.aoMap.dispose();
          q.material.dispose();
        }
      });
    }
  }
  const lam = (c, o) => new T.MeshLambertMaterial({ color: c, ...o }), MAT = {};
  S.mat = (k, make) => {
    if (!MAT[k]) { MAT[k] = make(); MAT[k].userData.shared = true; }
    return MAT[k];
  };

  /* ── The ground ── */
  S.land = (m, built) => {
    M = { ...m, built }; const G = m.G; lineFor = ''; empty(ground); empty(lines); if (!G) return;
    const b = m.rings && m.rings.length ? FL().box(m.rings) : { x0: G.x0, y0: G.y0, x1: G.x0 + G.nx * G.cell, y1: G.y0 + G.ny * G.cell }, r = FH().range(G, b); o0 = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, r[0]]; M.b = b; M.r = r;
    // The picture on a slab shows the site and a strip round it; the view itself goes on to the horizon
    const s = G.cell, pad = 450, i0 = S.slab ? Math.max(0, Math.floor((b.x0 - pad - G.x0) / s)) : 0, i1 = S.slab ? Math.min(G.nx - 1, Math.ceil((b.x1 + pad - G.x0) / s)) : G.nx - 1, j0 = S.slab ? Math.max(0, Math.floor((b.y0 - pad - G.y0) / s)) : 0, j1 = S.slab ? Math.min(G.ny - 1, Math.ceil((b.y1 + pad - G.y0) / s)) : G.ny - 1;
    M.win = { x0: G.x0 + i0 * s, x1: G.x0 + i1 * s, y0: G.y0 + j0 * s, y1: G.y0 + j1 * s };
    const nx = i1 - i0 + 1, ny = j1 - j0 + 1, patches = new Map();
    const B = built ? m.B : null, fine = new Uint8Array(nx * ny);
    if (B) B.tiles.forEach(t => {
      for (let k = 0; k < t.by.length; k++) {
        const n = t.by[k];
        if (!n || t.a[k] === t.z[k]) continue;
        const x = t.x0 + (k % B.tn + 0.5) * B.cell, y = t.y0 + ((k / B.tn | 0) + 0.5) * B.cell;
        const i = Math.floor((x - G.x0) / s) - i0, j = Math.floor((y - G.y0) / s) - j0;
        if (i < 0 || j < 0 || i >= nx - 1 || j >= ny - 1) continue;
        const w = m.works[n - 1], o = j * nx + i;
        fine[o] = Math.max(fine[o], w && w.t === 'road' ? 1 : 2);
      }
    });
    // Store the survey first, followed by the extra samples on roads and pads.
    const steps = [0, Math.max(1, Math.round(s / 5)), Math.max(1, Math.round(s / 2))];
    let count = nx * ny;
    for (const f of fine) if (f) count += (steps[f] + 1) ** 2 + 4;
    const P = new Float32Array(count * 3), UV = new Float32Array(count * 2);
    const C = S.shade ? new Float32Array(count * 3) : null;
    const cin = hex(L.in), cout = hex(L.out), ccut = hex(L.cut), cfill = hex(L.fill);
    const win = [M.win.x0, M.win.y0, M.win.x1, M.win.y1];
    const base = (x, y) => m.rings && FL().inside(m.rings, x, y) ? cin : cout;
    let cursor = 0;
    function put(x, y, z, c) {
      const index = cursor++;
      P[index * 3] = X(x); P[index * 3 + 1] = Y(y); P[index * 3 + 2] = Z(z);
      UV[index * 2] = (x - win[0]) / (win[2] - win[0]);
      UV[index * 2 + 1] = (y - win[1]) / (win[3] - win[1]);
      if (C) C.set(c, index * 3);
    }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = G.x0 + i * s, y = G.y0 + j * s;
      put(x, y, G.z[j * G.nx + i], C && base(x, y));
    }
    const roadAt = B && stripIndex(m.roads || []), at = (x, y) => FH().at(G, x, y);
    for (let o = 0; o < fine.length; o++) {
      const f = fine[o];
      if (!f) continue;
      const x0 = win[0] + (o % nx) * s, y0 = win[1] + Math.floor(o / nx) * s;
      const n = steps[f], q = s / n, c = C && base(x0, y0), patch = [], start = cursor;
      for (let v = 0; v <= n; v++) for (let u = 0; u <= n; u++) {
        const x = x0 + u * q, y = y0 + v * q, z = mid(B, x, y);
        const d = C ? z - at(x, y) : 0, near = f === 1 ? roadAt(x, y) : null;
        put(x, y, near == null ? z : Math.min(z, near - 0.12),
          Math.abs(d) > 0.02 ? mix(c, d < 0 ? ccut : cfill, 0.08 + 0.87 * Math.min(1, Math.abs(d) / 0.5)) : c);
        if (u < n && v < n) {
          const a = start + v * (n + 1) + u;
          patch.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1);
        }
      }
      // Keep the backing underneath the fine squares at a change of grade.
      const w = cursor;
      for (const x of [x0, x0 + s]) for (const y of [y0, y0 + s]) put(x, y, at(x, y) - 2.5, c);
      patch.push(w, w + 2, w + 3, w, w + 3, w + 1);
      patches.set(o, patch);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(P, 3));
    g.setAttribute('uv', new T.BufferAttribute(UV, 2));
    const material = lam(0xffffff, { polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4 });
    if (C) {
      g.setAttribute('color', new T.BufferAttribute(C, 3));
      material.vertexColors = true;
    } else {
      const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
      const px = Math.min(2048, R.capabilities.maxTextureSize) / Math.max(nx - 1, ny - 1);
      canvas.width = Math.max(1, Math.round((nx - 1) * px));
      canvas.height = Math.max(1, Math.round((ny - 1) * px));
      ctx.fillStyle = L.out;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = L.in;
      for (const r of m.rings || []) {
        ctx.beginPath();
        r.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo']((x - win[0]) * px / s, (win[3] - y) * px / s));
        ctx.fill();
      }
      paintLandscape(ctx, m.features || [], win);
      grain(ctx);
      material.map = new T.CanvasTexture(canvas);
      material.map.colorSpace = T.SRGBColorSpace;
      material.aoMap = grit(T, win[2] - win[0], win[3] - win[1]);
    }
    // Keep tiles about a kilometre wide even with a coarse height source.
    const cells = Math.max(9, Math.min(48, 3 * Math.round(320 / s)));
    M.select = terrain(T, g, nx, ny, patches, cells);
    g.computeVertexNormals();
    // The overview uses survey vertices even under patches, where no fine
    // triangle touches them. Derive their normals directly from the survey.
    const normal = g.attributes.normal, slope = new T.Vector3();
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const o = j * nx + i;
      if (normal.getZ(o)) continue;
      const dx = P[(i ? o - 1 : o) * 3 + 2] - P[(i < nx - 1 ? o + 1 : o) * 3 + 2];
      const dy = P[(j ? o - nx : o) * 3 + 2] - P[(j < ny - 1 ? o + nx : o) * 3 + 2];
      slope.set(dx, dy, 2 * s).normalize();
      normal.setXYZ(o, slope.x, slope.y, slope.z);
    }
    const mesh = new T.Mesh(g, material);
    mesh.receiveShadow = true;
    ground.add(mesh);
    if (!S.slab && !S.shade && m.features) {
      M.context = surroundings(T, m.features, win, (x, y) => S.at(x, y).toArray());
      ground.add(M.context);
    }
    if (S.slab) ground.add(sides(G, i0, i1, j0, j1)); else if (m.round) ground.add(beyond(m.round, G));
    if (built) road(m.roads || [], ground); if (m.rings) m.rings.forEach(r => fat(drape(r, true), S.slab ? 2.2 : 2, '#1B2132', ground, 0.8));
    // fit/look chooses the contour interval once the camera is in position.
    R.shadowMap.needsUpdate = true;
    dirty = true;
  };
  // The built level at a corner of the 2 m squares: the mean of the four that meet there
  const mid = (B, x, y) => { const h = B.cell / 2; return (B.at(x - h, y - h) + B.at(x + h, y - h) + B.at(x - h, y + h) + B.at(x + h, y + h)) / 4; };
  // The level of the nearest road within its own half width and one square more, or null
  function stripIndex(list) {
    const c = 20, m = new Map(); list.forEach(r => { for (let i = 1; i < r.st.length; i++) { const a = r.st[i - 1], b = r.st[i], k = r.w / 2 + 4; for (let y = Math.floor((Math.min(a.y, b.y) - k) / c); y <= Math.floor((Math.max(a.y, b.y) + k) / c); y++) for (let x = Math.floor((Math.min(a.x, b.x) - k) / c); x <= Math.floor((Math.max(a.x, b.x) + k) / c); x++) { const q = x + ',' + y, l = m.get(q); if (l) l.push([a, b, k]); else m.set(q, [[a, b, k]]); } } });
    return (x, y) => { const l = m.get(Math.floor(x / c) + ',' + Math.floor(y / c)); if (!l) return null; let d0 = Infinity, g = null; l.forEach(([a, b, k]) => { const dx = b.x - a.x, dy = b.y - a.y, q = dx * dx + dy * dy, t = q ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / q)) : 0, d = Math.hypot(a.x + t * dx - x, a.y + t * dy - y); if (d <= k && d < d0) { d0 = d; g = a.g + (b.g - a.g) * t; } }); return g; };
  }
  function sides(G, i0, i1, j0, j1) {
    const P = [], low = Z(M.r[0]) - 0.018 * Math.max(i1 - i0, j1 - j0) * G.cell, edge = []; for (let i = i0; i <= i1; i++) edge.push([i, j0]); for (let j = j0 + 1; j <= j1; j++) edge.push([i1, j]); for (let i = i1 - 1; i >= i0; i--) edge.push([i, j1]); for (let j = j1 - 1; j >= j0; j--) edge.push([i0, j]);
    const V = q => [X(G.x0 + q[0] * G.cell), Y(G.y0 + q[1] * G.cell), Z(G.z[q[1] * G.nx + q[0]])]; for (let k = 1; k < edge.length; k++) { const a = V(edge[k - 1]), b = V(edge[k]); P.push(...a, a[0], a[1], low, ...b, b[0], b[1], low, ...b, a[0], a[1], low); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return new T.Mesh(g, lam(L.slab, { side: T.DoubleSide }));
  }
  function beyond(F, G) {
    const P = [], uv = [], I = [], x1 = G.x0 + (G.nx - 1) * G.cell, y1 = G.y0 + (G.ny - 1) * G.cell, in_ = (x, y) => x > G.x0 + 1 && x < x1 - 1 && y > G.y0 + 1 && y < y1 - 1;
    const spanX = (F.nx - 1) * F.cell, spanY = (F.ny - 1) * F.cell;
    for (let j = 0; j < F.ny; j++) for (let i = 0; i < F.nx; i++) {
      const x = F.x0 + i * F.cell, y = F.y0 + j * F.cell;
      P.push(X(x), Y(y), Z(F.z[j * F.nx + i] - (in_(x, y) ? 6 : 0.4)));
      uv.push(i / (F.nx - 1), j / (F.ny - 1));
    }
    // Coarser horizon, with the edge tucked under the surveyed grid.
    const stride = 3;
    for (let j = 0; j < F.ny - 1; j += stride) for (let i = 0; i < F.nx - 1; i += stride) {
      const right = Math.min(F.nx - 1, i + stride), top = Math.min(F.ny - 1, j + stride);
      if (in_(F.x0 + i * F.cell, F.y0 + j * F.cell) && in_(F.x0 + right * F.cell, F.y0 + top * F.cell)) continue;
      const a = j * F.nx + i, b = j * F.nx + right, d = top * F.nx + i, e = top * F.nx + right;
      I.push(a, b, e, a, e, d);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    canvas.width = canvas.height = 1024;
    ctx.fillStyle = L.out;
    ctx.fillRect(0, 0, 1024, 1024);
    if (!S.shade) {
      paintLandscape(ctx, M.features || [], [F.x0, F.y0, F.x0 + spanX, F.y0 + spanY]);
      grain(ctx);
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return new T.Mesh(g, lam(0xffffff, { map, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 12 }));
  }
  // A strip along a road's finished levels, and a line over it that still shows from far away
  function road(list, to) {
    const P = [], I = [], uv = [];
    for (const r of list) {
      const s = r.st, w = r.w / 2, n0 = P.length / 3;
      let length = 0;
      for (let i = 0; i < s.length; i++) {
        const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)];
        const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / l * w, ny = (b.x - a.x) / l * w;
        P.push(X(s[i].x + nx), Y(s[i].y + ny), Z(s[i].g) + 0.08, X(s[i].x - nx), Y(s[i].y - ny), Z(s[i].g) + 0.08);
        if (i) {
          const q = n0 + 2 * i;
          I.push(q - 2, q - 1, q + 1, q - 2, q + 1, q);
          length += Math.hypot(s[i].x - a.x, s[i].y - a.y);
        }
        uv.push(0, length / 8, 1, length / 8);
      }
    }
    if (!P.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    const map = grit(T, 8, 8, 8), ctx = map.image.getContext('2d');
    for (const [x, width] of [[0, 18], [53, 32], [171, 32], [238, 18]]) {
      ctx.fillStyle = 'rgba(100,88,62,.2)';
      ctx.fillRect(x, 0, width, 256);
    }
    const m = new T.Mesh(g, lam(L.road, { map, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, side: T.DoubleSide }));
    m.receiveShadow = true;
    to.add(m);
    const far = fat(list.flatMap(r => pairs(r.st.map(q => [X(q.x), Y(q.y), Z(q.g) + 1]))), S.slab ? 2.4 : 1.8, S.slab ? '#FFFFFF' : L.road, to, 1); if (far) far.userData.far = S.slab ? 0 : 1800;
  }
  const pairs = p => { const o = []; for (let i = 1; i < p.length; i++) o.push(...p[i - 1], ...p[i]); return o; };
  const drape = (r, shut) => { const l = shut ? r.concat([r[0]]) : r, o = []; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 25)); for (let k = i === 1 ? 0 : 1; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n; o.push([X(x), Y(y), Z(S.level(x, y)) + 1.2]); } } return pairs(o); };
  function fat(pos, w, c, to, op) { if (!pos.length) return null; const g = new L2.Geo(); g.setPositions(pos); const m = new L2.Mat({ color: c, linewidth: w, transparent: op < 1, opacity: op }); m.resolution.set(W || 1, H || 1); m.userData = { w }; const q = new L2.Seg(g, m); to.add(q); return q; }
  S.line = (path, w, c, to, lift = 1.4) => fat(pairs(path.map(p => { const v = S.at(p[0], p[1]); return [v.x, v.y, v.z + lift]; })), w, c, to || S.world, 1);

  /* ── Contours: every metre near what is looked at, wider apart from far off ── */
  S.contours = force => {
    if (!M || !M.G) return; const d = cam.position.distanceTo(ctl.target), near = !S.slab && d < 3200, step = S.slab ? S.slabStep || 5 : near ? (d < 1800 ? 1 : 2) : S.farStep || 5, c = S.from(ctl.target), rad = near ? 1500 : 0, key = S.lines === false ? 'off' : near ? [step, Math.round(c[0] / 500), Math.round(c[1] / 500)].join() : String(step); if (!force && key === lineFor) return; lineFor = key; empty(lines); S.step = step; if (S.lines === false) return;
    const win = near ? { x0: c[0] - rad, x1: c[0] + rad, y0: c[1] - rad, y1: c[1] + rad } : M.win, r = FH().range(M.G, win), P = [], B = M.built ? M.B : null; if (r[1] - r[0] > 400 * step) return;
    FH().contours(M.G, FH().levels(r[0], r[1], step), win).forEach(q => { const z = Z(q.v) + 0.12; for (let i = 1; i < q.line.length; i++) { const a = q.line[i - 1], b = q.line[i]; if (B && Math.abs(B.depth((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) > 0.01) continue; if (near && Math.hypot(a[0] - c[0], a[1] - c[1]) > rad) continue; P.push(X(a[0]), Y(a[1]), z, X(b[0]), Y(b[1]), z); } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); lines.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: L.line, transparent: true, opacity: S.shade ? 0.42 : 0.25 })));
  };

  /* ── The camera ── */
  S.look = (eye, at) => { cam.position.copy(eye); ctl.target.copy(at); ctl.update(); S.contours(); if (S.onStep) S.onStep(); wake(); };
  const FROM = { iso: [0.62, -0.62, 0.5], top: [0, -0.001, 1], s: [0, -1, 0.36], e: [1, 0, 0.36], n: [0, 1, 0.36], w: [-1, 0, 0.36] };
  S.fit = (kind, fill = 1) => {
    if (!M || !M.b) return; const b = M.b, dir = new T.Vector3(...(FROM[kind] || FROM.iso)).normalize(), right = new T.Vector3(0, 0, 1).cross(dir).normalize(), up = dir.clone().cross(right).normalize(), mid = new T.Vector3(0, 0, Z((M.r[0] + M.r[1]) / 2)), f = Math.tan(cam.fov * Math.PI / 360);
    // As close as it can stand with every corner in the part of the picture the panels leave free
    const e = S.free ? S.free() : { l: 0, r: 0, t: 0, b: 0 }, fw = Math.max(120, W - e.l - e.r) * fill, fh = Math.max(120, H - e.t - e.b) * fill, w = M.win, pts = (S.slab ? [[w.x0, w.y0], [w.x1, w.y0], [w.x1, w.y1], [w.x0, w.y1]] : M.rings && M.rings.length ? M.rings.flat() : [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]]).map(q => S.at(q[0], q[1])), c = mid.clone(); let d = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 1.6 / f / 2.4;
    for (let k = 0; k < 14; k++) {
      cam.position.copy(c).addScaledVector(dir, d); cam.near = d / 100; cam.far = d * 10; cam.updateProjectionMatrix(); cam.lookAt(c); cam.updateMatrixWorld(); const x = [Infinity, -Infinity], y = [Infinity, -Infinity]; pts.forEach(p => { const q = p.clone().project(cam), u = (q.x + 1) / 2 * W, v = (1 - q.y) / 2 * H; x[0] = Math.min(x[0], u); x[1] = Math.max(x[1], u); y[0] = Math.min(y[0], v); y[1] = Math.max(y[1], v); });
      const px = 2 * f * d / H; c.addScaledVector(right, ((x[0] + x[1]) / 2 - (e.l + (W - e.l - e.r) / 2)) * px).addScaledVector(up, -((y[0] + y[1]) / 2 - (e.t + (H - e.t - e.b) / 2)) * px); d *= Math.max(0.6, Math.min(1.8, Math.max((x[1] - x[0]) / fw, (y[1] - y[0]) / fh)));
    }
    S.look(c.clone().addScaledVector(dir, d), c);
  };
  let moving = false;
  function settled() {
    clearTimeout(S.due);
    S.due = setTimeout(() => {
      if (!S.live) return;
      if (moving) { moving = false; S.size(); if (S.spin) R.shadowMap.needsUpdate = true; }
      S.contours();
      if (S.onStep) S.onStep();
      wake();
    }, 120);
  }
  S.zoom = f => {
    const v = cam.position.clone().sub(ctl.target).multiplyScalar(1 / f);
    const l = Math.max(ctl.minDistance, Math.min(ctl.maxDistance, v.length()));
    cam.position.copy(ctl.target).add(v.setLength(l));
    ctl.update();
    settled();
    wake();
  };
  ctl.addEventListener('start', () => {
    clearTimeout(S.due);
    if (!moving) { moving = true; S.size(); }
  });
  ctl.addEventListener('change', () => wake());
  ctl.addEventListener('end', settled);

  /* ── Drawing ── */
  // The sky is a dome round the camera: pale at the horizon, where the far ground fades into it
  let dome = null;
  function skin() {
    if (!dome) { const g = new T.SphereGeometry(1, 24, 40); g.rotateX(Math.PI / 2); dome = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, depthWrite: false, depthTest: false, fog: false })); dome.renderOrder = -10; dome.frustumCulled = false; S.scene.add(dome); }
    const p = dome.geometry.attributes.position, c = [], lo = hex(L.sky[1]), hi = hex(L.sky[0]); for (let i = 0; i < p.count; i++) { const t = Math.max(0, Math.min(1, (p.getZ(i) - 0.03) / 0.6)); c.push(...mix(lo, hi, Math.pow(t, 0.7))); } dome.geometry.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    dome.visible = !S.slab; S.scene.background = new T.Color(S.slab || L.sky[1]); S.scene.fog = S.slab ? null : new T.Fog(L.sky[1], 5000, 26000); hemi.intensity = L.hemi; sun.intensity = L.sun;
  }
  S.theme = k => { L = S.L = LOOKS[k] || LOOKS.day; skin(); };
  S.size = (w = host.clientWidth, h = host.clientHeight, dpr = Math.min(2, devicePixelRatio || 1, Math.sqrt((moving ? 900000 : 2400000) / (w * h)))) => {
    if (!w || !h || (w === W && h === H && S.dpr === dpr)) return;
    W = w; H = h; R.setDrawingBufferSize(w, h, dpr); cam.aspect = w / h; cam.updateProjectionMatrix(); over.width = w * dpr; over.height = h * dpr; over.style.width = w + 'px'; over.style.height = h + 'px'; S.dpr = dpr; [ground, S.world].forEach(g => g.traverse(q => { if (q.material && q.material.isLineMaterial) q.material.resolution.set(w, h); })); wake(); };
  let shadowAt = 0;
  function draw(ctx, dpr, changed = true) {
    const d = cam.position.distanceTo(ctl.target); cam.near = Math.max(0.5, Math.min(60, d / 400)); cam.far = Math.max(40000, d * 4); cam.updateProjectionMatrix(); if (S.scene.fog) { S.scene.fog.near = 1500 + d; S.scene.fog.far = 11000 + d; }
    // Never under the ground
    if (M && M.G) { const p = S.from(cam.position), z = Z(S.level(p[0], p[1])) + 1.6; if (cam.position.z < z) { cam.position.z = z; cam.lookAt(ctl.target); } }
    const size = Math.max(180, Math.min(1600, d * 0.9)), q = sun.shadow.camera;
    const shadows = d < 5000 && S.world.children.length > 0;
    if (shadows && (!sun.castShadow || Math.abs(q.right - size) > size * 0.15 ||
      sun.target.position.distanceTo(ctl.target) > size * 0.2 || R.shadowMap.needsUpdate)) {
      sun.target.position.copy(ctl.target);
      sun.position.copy(ctl.target).addScaledVector(DIR, 4000);
      q.left = q.bottom = -size; q.right = q.top = size;
      q.near = 100; q.far = 9000;
      q.updateProjectionMatrix();
      R.shadowMap.needsUpdate = true;
    } else if (!shadows) {
      sun.target.position.set(0, 0, 0);
      sun.position.copy(DIR).multiplyScalar(4000);
    }
    sun.castShadow = shadows;
    if (changed) {
      if (M && M.select) M.select(cam, S.shade || S.slab ? Infinity : 1150);
      if (M && M.context) M.context.visible = d < 9000;
      ground.children.forEach(c => { if (c.userData.far != null) c.visible = d > c.userData.far; });
      if (dome) { dome.position.copy(cam.position); dome.scale.setScalar(cam.far * 0.5); }
      if (S.before) S.before(d);
    }
    // Reuse the shadow map while orbiting. A moving blade only needs a
    // refresh when its shadow is large enough to see.
    if (shadows && animating() && !moving && performance.now() - shadowAt > 65) {
      R.shadowMap.needsUpdate = true;
      shadowAt = performance.now();
    }
    R.render(S.scene, cam);
    if (!changed) return; // blade motion never moves a label
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); if (S.after) S.after(ctx, S.toScreen, d);
  }
  S.toScreen = v => { const q = v.clone().project(cam); return q.z > 1 || q.z < -1 ? null : [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H, v.distanceTo(cam.position)]; };
  const octx = over.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  let last = 0, angle = 0.35, slow = 0;
  const animating = () => S.spin && S.visibleRotor && !calm.matches && slow < 8;
  function tick(t) {
    raf = 0;
    if (!S.live || document.hidden) return;
    const changed = dirty;
    dirty = false;
    const elapsed = t - last;
    if (changed || (animating() && elapsed >= 32)) {
      if (animating()) {
        slow = !changed && elapsed > 95 ? slow + 1 : 0;
        if (last) angle += Math.min(100, elapsed) / 1000;
        S.spin(angle);
      }
      last = t;
      draw(octx, S.dpr, changed);
    }
    if (animating() && !raf) raf = requestAnimationFrame(tick);
  }
  const wake = S.wake = () => {
    dirty = true;
    slow = 0;
    if (S.live && !document.hidden && !raf) raf = requestAnimationFrame(tick);
  };
  document.addEventListener('visibilitychange', wake);
  calm.addEventListener('change', wake);
  S.show = () => { S.live = true; S.size(); wake(); };
  S.pause = () => {
    S.live = false;
    moving = false;
    clearTimeout(S.due);
    if (raf) cancelAnimationFrame(raf);
    raf = last = 0;
  };
  S.picture = (w, h, look) => { const was = { W, H, dpr: S.dpr, e: cam.position.clone(), t: ctl.target.clone() }, on = S.live; S.live = false; S.size(w, h, 1); if (look) look(); const c = document.createElement('canvas'); c.width = w; c.height = h; draw(octx, 1); const x = c.getContext('2d'); x.drawImage(R.domElement, 0, 0, w, h); x.drawImage(over, 0, 0, w, h); cam.position.copy(was.e); ctl.target.copy(was.t); S.size(was.W || host.clientWidth, was.H || host.clientHeight, was.dpr); ctl.update(); S.live = on; wake(); return c; };
  // Which of these places was pressed: the nearest on the picture within so many pixels
  S.press = (fn) => { let a = null; R.domElement.addEventListener('pointerdown', e => { a = [e.clientX, e.clientY]; }); R.domElement.addEventListener('pointerup', e => { if (!a || Math.hypot(e.clientX - a[0], e.clientY - a[1]) > 5) return; const r = R.domElement.getBoundingClientRect(); fn(e.clientX - r.left, e.clientY - r.top); }); };
  S.empty = empty; new ResizeObserver(() => { if (S.live) S.size(); }).observe(host); S.theme('day'); S.size(); return S;
}
