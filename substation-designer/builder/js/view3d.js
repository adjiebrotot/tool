/* The 3D model: the same primitives the drawings project, meshed with three.js and lit. three.js
   comes from its CDN the first time the 3D view (or a GLB file) is asked for; if it cannot load,
   the view says so and every drawing still works.

   The scene is z up, as the model is. Geometry is merged by material so a large yard stays quick
   to orbit; each merged mesh keeps which triangles belong to which owner, so a click still picks
   the breaker or the bay it lands on. The GLB file instead keeps one node per piece of
   equipment, named by its designation, and turns the model to the y-up glTF expects. */

let T = null, Orbit = null, BGU = null, loading = null;

export function loadThree() {
  if (T) return Promise.resolve(T);
  if (!loading) loading = (async () => {
    const [three, orbit, bgu] = await Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js'),
      import('three/addons/utils/BufferGeometryUtils.js'),
    ]);
    T = three; Orbit = orbit.OrbitControls; BGU = bgu;
    return T;
  })().catch(e => { loading = null; throw e; });
  return loading;
}

/* ---- Materials ---- */
const MAT = {
  conc: { c: 0xb9b5ab, r: 0.95 }, steel: { c: 0xa3aab2, r: 0.5, m: 0.55 }, alu: { c: 0xcdd1d6, r: 0.35, m: 0.7 },
  cab: { c: 0xc4c9c6, r: 0.6, m: 0.2 }, tank: { c: 0x8c949b, r: 0.55, m: 0.3 }, rad: { c: 0x848c93, r: 0.6, m: 0.3 },
  coil: { c: 0x6a6f74, r: 0.6, m: 0.2 }, porc: { c: 0x7b3a22, r: 0.25 }, poly: { c: 0x8e9196, r: 0.7 },
  glass: { c: 0x6e9e92, r: 0.15, o: 0.85 }, cond: { c: 0xa6adb4, r: 0.4, m: 0.6 }, cable: { c: 0x26282b, r: 0.8 },
  cu: { c: 0xb87333, r: 0.4, m: 0.7 }, steelw: { c: 0x5c6167, r: 0.6, m: 0.4 }, fence: { c: 0x7d8590, r: 0.6, o: 0.35 },
  gate: { c: 0x6d757d, r: 0.5, m: 0.4 }, road: { c: 0x4c4f54, r: 0.95 }, trench: { c: 0xa3a19a, r: 0.95 },
  bld: { c: 0xd8d1c2, r: 0.9 }, roof: { c: 0x67707b, r: 0.7 }, door: { c: 0x56606b, r: 0.6 }, wall: { c: 0xb0aca2, r: 0.95 },
  stone: { c: 0x9a958a, r: 1 }, batt: { c: 0x3d4650, r: 0.7, m: 0.1 },
  asph: { c: 0x505357, r: 0.95 }, base: { c: 0x8f8a80, r: 1 }, kerb: { c: 0xc8c4ba, r: 0.9 }, tcov: { c: 0xbdb9af, r: 0.9 }, duct: { c: 0xd0782a, r: 0.6 },
  // Finishes for the parts to choose from: hot-dip galvanised steel, grey glazed porcelain,
  // equipment painted RAL 7035 (light grey) and RAL 7033 (cement grey, transformers), black
  // rubber and cable, a yellow warning plate, crushed rock, brass, a white label plate.
  galv: { c: 0xb3b9be, r: 0.42, m: 0.62 }, porcg: { c: 0xc4c7c3, r: 0.18 }, paint: { c: 0xc8cbc7, r: 0.55, m: 0.12 },
  paintd: { c: 0x7c8479, r: 0.55, m: 0.15 }, rubber: { c: 0x1e2023, r: 0.85 }, warn: { c: 0xe2b417, r: 0.5 },
  gravel: { c: 0x8f8b84, r: 1 }, brass: { c: 0xb59a45, r: 0.35, m: 0.75 }, sign: { c: 0xf1f1ee, r: 0.6 },
};

/* ---- Primitives to geometry ---- */
const UP = () => new T.Vector3(0, 1, 0);
function orient(g, p, a, len) {
  const q = new T.Quaternion().setFromUnitVectors(UP(), new T.Vector3(a[0], a[1], a[2]).normalize());
  g.applyQuaternion(q);
  g.translate(p[0] + a[0] * len / 2, p[1] + a[1] * len / 2, p[2] + a[2] * len / 2);
  return g;
}
function seg(r) { return r > 0.4 ? 20 : r > 0.12 ? 14 : r > 0.05 ? 10 : 6; }
function beam(a, b, r, sides = 4) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]);
  if (L < 1e-4) return null;
  const g = new T.CylinderGeometry(r, r, L, sides, 1, false);
  return orient(g, a, d.map(v => v / L), L);
}
function insulator(q) {
  const n = Math.min(60, Math.max(3, q.n || 6)), L = q.len, pts = [new T.Vector2(q.rc * 0.95, 0)];
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5) * L / n, t = Math.min(0.03, L / n * 0.3), big = i % 2 === 0 || n < 8 ? q.r : q.r * 0.82;
    pts.push(new T.Vector2(q.rc, z - t * 1.6), new T.Vector2(big, z - t * 0.3), new T.Vector2(big * 0.97, z + t * 0.3), new T.Vector2(q.rc, z + t * 0.8));
  }
  pts.push(new T.Vector2(q.rc * 0.95, L));
  const g = new T.LatheGeometry(pts, 12);
  return orient(g, q.p, q.a, 0);   // the lathe runs 0..len along +y, so its base lands on p
}
/* The members of a lattice primitive in 3D, for the drawings and the 3D view alike:
   { chords: [[a, b] x4], faces: [{ n (outward normal), br: [[a, b]...] bracing and horizontals }],
     ends: [corners at p, corners at q], taper: bool, u (unit axis), L }.
   The faces are numbered so that opposite faces carry the same pattern, so a face seen square
   on hides the one behind it in a drawing, as a draughtsman draws a tower face. */
export function latMembers(q) {
  const p = q.p, d = [q.q[0] - p[0], q.q[1] - p[1], q.q[2] - p[2]], L = Math.hypot(d[0], d[1], d[2]);
  if (L < 0.05) return null;
  const u = d.map(x => x / L);
  let v;
  if (Math.abs(u[2]) > 0.95) v = [Math.cos(q.yaw || 0), Math.sin(q.yaw || 0), 0];
  else { v = [-u[1], u[0], 0]; const n = Math.hypot(v[0], v[1]); v = v.map(x => x / n); }
  const w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const w0 = q.w, w1 = q.w2 == null ? q.w : q.w2, h0 = q.h == null ? q.w : q.h;
  const h1 = q.h2 == null ? h0 * (w0 > 0 ? w1 / w0 : 1) : q.h2;
  const A = k => (w0 + (w1 - w0) * k / L) / 2, B = k => (h0 + (h1 - h0) * k / L) / 2;
  const C = (s, t, k) => { const a = A(k) * s, b = B(k) * t; return [p[0] + u[0] * k + v[0] * a + w[0] * b, p[1] + u[1] * k + v[1] * a + w[1] * b, p[2] + u[2] * k + v[2] * a + w[2] * b]; };
  const br = q.br || 'z';
  // Panel points: about one local width apart (cross bracing a little longer), so a tapered
  // member's panels shorten towards its narrow end
  const f = br === 'x' ? 1.25 : 1;
  const c0 = Math.max(0.3, Math.max(w0, h0) * f), c1 = Math.max(0.3, Math.max(w1, h1) * f);
  const ks = [0];
  if (q.pan > 0 || Math.abs(c1 - c0) < 1e-3) {
    const n = Math.max(1, Math.round(L / (q.pan > 0 ? q.pan : c0)));
    for (let i = 1; i <= n; i++) ks.push(L * i / n);
  } else {
    const n = Math.max(1, Math.round(L * Math.log(c1 / c0) / (c1 - c0)));
    for (let i = 1; i <= n; i++) ks.push(L * (c0 * Math.pow(c1 / c0, i / n) - c0) / (c1 - c0));
  }
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const chords = cs.map(([s, t]) => [C(s, t, 0), C(s, t, L)]);
  // Faces: t fixed (normal -w, +w) and s fixed (normal -v, +v), each running from -1 to +1
  const faces = [[0, -1, w, -1], [1, 1, v, 1], [0, 1, w, 1], [1, -1, v, -1]].map(([sFixed, val, nv, sg]) => {
    const P = (x, k) => sFixed ? C(val, x, k) : C(x, val, k);
    const segs = [], hzAll = q.hz || br === 'k' || br === 'n';
    for (let i = 0; i < ks.length - 1; i++) {
      const k0 = ks[i], k1 = ks[i + 1];
      if (br === 'x') { segs.push([P(-1, k0), P(1, k1)], [P(1, k0), P(-1, k1)]); }
      else if (br === 'k') { const a = P(-1, k1), b = P(1, k1), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; segs.push([P(-1, k0), m], [P(1, k0), m]); }
      else if (br === 'n') segs.push([P(-1, k0), P(1, k1)]);
      else segs.push(i % 2 ? [P(1, k0), P(-1, k1)] : [P(-1, k0), P(1, k1)]);
      if (hzAll && i > 0) segs.push([P(-1, k0), P(1, k0)]);
    }
    segs.push([P(-1, 0), P(1, 0)], [P(-1, L), P(1, L)]);
    return { n: nv.map(x => x * sg), br: segs };
  });
  const ends = [0, L].map(k => cs.map(([s, t]) => C(s, t, k)));
  return { chords, faces, ends, taper: Math.abs(w1 - w0) > 0.01 || Math.abs(h1 - h0) > 0.01, u, L, ks };
}

// A lattice member: four angle chords and the bracing of every face (geo.js latMembers), as thin
// square bars. Each bar is a few triangles; the yard merges them by material.
function lattice(q, out) {
  const M = latMembers(q);
  if (!M) return;
  const big = Math.max(q.w, q.w2 || 0, q.h || 0, q.h2 || 0);
  const cr = Math.min(0.07, Math.max(0.022, 0.012 + 0.03 * big)), br = Math.max(0.011, cr * 0.5);
  for (const [a, b] of M.chords) out.push(beam(a, b, cr));
  const seen = new Set();
  for (const F of M.faces) for (const [a, b] of F.br) {
    // A horizontal at a corner is shared by two faces: one bar
    const key = [a, b].map(v => v.map(x => Math.round(x * 200)).join(',')).sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(beam(a, b, br));
  }
}
function primGeoms(q, out) {
  if (q.planOnly || q.only2d) return;   // a plan symbol only (a door swing, a road centre line)
  if (q.k === 'box') {
    const g = new T.BoxGeometry(Math.max(q.s[0], 0.005), Math.max(q.s[1], 0.005), Math.max(q.s[2], 0.005));
    if (q.yaw) g.rotateZ(q.yaw);
    g.translate(q.c[0], q.c[1], q.c[2]);
    out.push(g);
  } else if (q.k === 'cyl') {
    const r2 = q.r2 == null ? q.r : q.r2;
    out.push(orient(new T.CylinderGeometry(r2, q.r, q.len, seg(Math.max(q.r, r2)), 1, false), q.p, q.a, q.len));
  } else if (q.k === 'ins') {
    out.push(insulator(q));
  } else if (q.k === 'ring') {
    const g = new T.TorusGeometry(q.R, Math.max(q.r, 0.01), 8, 28);
    g.translate(q.c[0], q.c[1], q.c[2]);
    out.push(g);
  } else if (q.k === 'sph') {
    const g = new T.SphereGeometry(q.r, 14, 10);
    g.translate(q.c[0], q.c[1], q.c[2]);
    out.push(g);
  } else if (q.k === 'lat') lattice(q, out);
  else if (q.k === 'tube') {
    const r = q.m === 'cond' ? Math.max(q.r, 0.03) : q.r, sides = q.r > 0.04 ? 10 : 6;
    if (q.pts.length > 2) out.push(sweep(q.pts, r, sides + 2));
    else out.push(beam(q.pts[0], q.pts[1], r, sides));
  }
}
/* One tube swept along a route, so a sagging conductor bends smoothly: a ring of vertices at
   each point, turned with the route (parallel transport) and widened at a bend so the tube
   keeps its bore through it. */
function sweep(pts, r, sides) {
  const P = [pts[0]];
  for (const p of pts) { const l = P[P.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 1e-4) P.push(p); }
  if (P.length < 2) return null;
  const V = (a, b) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const unit = v => { const L = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / L, v[1] / L, v[2] / L]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const n = P.length, dir = [];
  for (let i = 0; i < n - 1; i++) dir.push(unit(V(P[i], P[i + 1])));
  let u = unit(cross(dir[0], Math.abs(dir[0][2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  const pos = new Float32Array(n * sides * 3), nor = new Float32Array(n * sides * 3), idx = [];
  for (let i = 0; i < n; i++) {
    const a = dir[Math.max(0, i - 1)], b = dir[Math.min(n - 2, i)];
    let t = unit([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
    if (Math.hypot(a[0] + b[0], a[1] + b[1], a[2] + b[2]) < 1e-6) t = b;
    const pu = dot(u, t);
    u = unit([u[0] - t[0] * pu, u[1] - t[1] * pu, u[2] - t[2] * pu]);
    const v = cross(t, u), cosH = Math.max(0.4, dot(t, b));
    // At a bend, stretch the ring along the bend so it meets both legs
    const bend = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), sharp = 1 / cosH - 1;
    for (let j = 0; j < sides; j++) {
      const ang = 2 * Math.PI * j / sides, c = Math.cos(ang), s = Math.sin(ang);
      const e = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
      const k = 1 + sharp * dot(e, bend) * dot(e, bend), o = (i * sides + j) * 3;
      for (let m = 0; m < 3; m++) { pos[o + m] = P[i][m] + e[m] * r * k; nor[o + m] = e[m]; }
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) {
    const a = i * sides + j, b = i * sides + (j + 1) % sides, c = a + sides, d = b + sides;
    idx.push(a, b, c, b, d, c);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
// Merge, dropping uv (not every geometry has the same attributes once transformed) and keeping indexes
function mergeAll(list) {
  const gs = list.filter(Boolean);
  if (!gs.length) return null;
  for (const g of gs) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const use = gs.every(g => g.index) ? gs : gs.map(g => (g.index ? g.toNonIndexed() : g));
  const m = BGU.mergeGeometries(use, false);
  for (const g of gs) g.dispose();
  return m;
}

/* ---- The view ---- */
export function createView3d(app, host, msg) {
  let renderer = null, scene = null, camera = null, controls = null, model = null, hi = null, ground = null;
  let picks = [], built = '', ro = null, raf = 0, shown = false, sun = null, matCache = {};

  function cssColor(name, fallback) {
    const v = getComputedStyle(document.body).getPropertyValue(name).trim();
    try { return new T.Color(v || fallback); } catch (_) { return new T.Color(fallback); }
  }
  function mat(m) {
    if (matCache[m]) return matCache[m];
    const s = MAT[m] || MAT.alu;
    const M = new T.MeshStandardMaterial({ color: s.c, roughness: s.r != null ? s.r : 0.6, metalness: s.m || 0, transparent: s.o != null, opacity: s.o != null ? s.o : 1, side: s.o != null ? T.DoubleSide : T.FrontSide, depthWrite: s.o == null });
    return (matCache[m] = M);
  }

  async function show() {
    shown = true;
    host.hidden = false;
    msg.hidden = false;
    msg.innerHTML = '<div>Loading the 3D view…</div>';
    try { await loadThree(); }
    catch (e) {
      msg.innerHTML = '<div>The 3D view needs three.js from the jsDelivr CDN, and it did not load (offline, or blocked). The plan, the sections and every file except the 3D model still work.</div>';
      return false;
    }
    if (!shown) return false;
    msg.hidden = true;
    if (!renderer) init();
    resize();
    rebuild();
    return true;
  }
  function hide() { shown = false; host.hidden = true; msg.hidden = true; }

  function init() {
    renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.outputColorSpace = T.SRGBColorSpace;
    host.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-label', 'The 3D model. Drag to orbit, right-drag to pan, scroll to zoom, click to select.');
    renderer.domElement.tabIndex = 0;
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(38, 1, 0.3, 6000);
    camera.up.set(0, 0, 1);
    controls = new Orbit(camera, renderer.domElement);
    controls.enableDamping = false;
    controls.screenSpacePanning = false;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.addEventListener('change', requestRender);
    scene.add(new T.HemisphereLight(0xe8f0ff, 0x5a5a48, 1.05));
    sun = new T.DirectionalLight(0xffffff, 1.9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    scene.add(sun); scene.add(sun.target);
    ro = new ResizeObserver(resize); ro.observe(host);
    // A click (no drag) picks
    let down = null;
    renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    renderer.domElement.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4 || e.button !== 0) return;
      app.select(pick(e.clientX, e.clientY));
    });
    new MutationObserver(() => { if (shown) { theme(); requestRender(); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  function theme() {
    scene.background = cssColor('--bg', '#f0f4ff');
    if (ground) {
      const dark = !document.body.classList.contains('light');
      ground.grass.material.color.set(dark ? 0x3d4a36 : 0x8aa070);
      ground.yard.material.color.set(dark ? 0x5d5a53 : 0xaaa497);
    }
  }
  function resize() {
    if (!renderer || !shown) return;
    const w = host.clientWidth || 1, hh = host.clientHeight || 1;
    renderer.setSize(w, hh, false);
    camera.aspect = w / hh; camera.updateProjectionMatrix();
    requestRender();
  }
  function requestRender() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; if (renderer && shown) renderer.render(scene, camera); }); }

  /* Build the model from the scene the drawings use */
  function rebuild(force) {
    if (!renderer) return;
    const key = app.rev;
    if (!force && key === built) { highlight(); return; }
    const first = !built;
    built = key;
    if (model) { scene.remove(model); model.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    if (ground) { scene.remove(ground.g); ground.grass.geometry.dispose(); ground.yard.geometry.dispose(); }
    model = new T.Group();
    picks = [];
    const byMat = {};
    for (const q of app.S.prims) (byMat[q.m] = byMat[q.m] || []).push(q);
    for (const m of Object.keys(byMat)) {
      const geoms = [], owners = [];
      for (const q of byMat[m]) {
        const list = [];
        primGeoms(q, list);
        for (const g of list) if (g) { geoms.push(g); owners.push([q.o, g.index ? g.index.count / 3 : g.attributes.position.count / 3]); }
      }
      const g = mergeAll(geoms);
      if (!g) continue;
      const mesh = new T.Mesh(g, mat(m));
      mesh.castShadow = m !== 'road' && m !== 'stone' && m !== 'trench' && m !== 'fence';
      mesh.receiveShadow = true;
      model.add(mesh);
      // Cumulative triangle counts to owners, for picking
      const cum = []; let n = 0;
      for (const [o, t] of owners) { n += t; cum.push([n, o]); }
      picks.push({ mesh, cum });
    }
    scene.add(model);
    // Ground: grass to the boundary, crushed rock inside the fence
    const st = app.S.site;
    const gg = new T.Group();
    const grass = new T.Mesh(new T.PlaneGeometry(st.W + 80, st.D + 80), new T.MeshStandardMaterial({ roughness: 1 }));
    grass.position.set(st.W / 2, st.D / 2, -0.03); grass.receiveShadow = true;
    const fw = st.W - 2 * st.f, fd = st.D - 2 * st.f;
    const yard = new T.Mesh(new T.PlaneGeometry(Math.max(1, fw), Math.max(1, fd)), new T.MeshStandardMaterial({ roughness: 1 }));
    yard.position.set(st.W / 2, st.D / 2, -0.01); yard.receiveShadow = true;
    gg.add(grass); gg.add(yard);
    scene.add(gg);
    ground = { g: gg, grass, yard };
    theme();
    // The sun over the site, shadows covering it
    const R = Math.max(st.W, st.D) * 0.75 + 20;
    sun.position.set(st.W / 2 - R * 0.6, st.D / 2 - R * 0.9, R * 1.2);
    sun.target.position.set(st.W / 2, st.D / 2, 0);
    const sc = sun.shadow.camera; sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 1; sc.far = R * 4; sc.updateProjectionMatrix();
    if (first) fit();
    highlight();
    requestRender();
  }
  function fit() {
    if (!camera) return;
    const st = app.S.site, f = Math.max(0, +app.d.site.fence || 0);
    const x0 = f, y0 = f, x1 = Math.max(f + 1, st.W - f), y1 = Math.max(f + 1, st.D - f);
    // The free part of the canvas, between the panels, in screen units (-1 to 1)
    const w = host.clientWidth || 1, hh = host.clientHeight || 1;
    const ins = app.insets ? app.insets(host) : { l: 0, r: 0, t: 0, b: 0 };
    let fl = -1 + 2 * ins.l / w, fr = 1 - 2 * ins.r / w, fb = -1 + 2 * ins.b / hh, ft = 1 - 2 * ins.t / hh;
    if (fr - fl < 0.5) { fl = -1; fr = 1; }
    if (ft - fb < 0.5) { fb = -1; ft = 1; }
    const fcx = (fl + fr) / 2, fcy = (fb + ft) / 2;
    // Look from the south-west at the fenced yard (and the tops of gantries and masts), then
    // move in and across until it fills most of the free area: each pass scales the distance by
    // the room left and slides the view so the yard sits in the middle of that area.
    const r = Math.hypot(st.W, st.D) / 2;
    const dir = new T.Vector3(-0.55, -0.95, 0.62).normalize();
    const pts = [];
    for (const z of [0, 12]) for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) pts.push(new T.Vector3(x, y, z));
    const tgt = new T.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 2);
    camera.near = Math.max(0.2, r / 1000); camera.far = r * 40;
    let dist = r * 2.5;
    const ray = new T.Raycaster(), plane = new T.Plane(new T.Vector3(0, 0, 1), -2), hit = new T.Vector3();
    for (let i = 0; i < 6; i++) {
      camera.position.copy(tgt).addScaledVector(dir, dist);
      camera.lookAt(tgt);
      camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
      let ax = Infinity, bx = -Infinity, ay = Infinity, by = -Infinity;
      for (const p of pts) { const v = p.clone().project(camera); ax = Math.min(ax, v.x); bx = Math.max(bx, v.x); ay = Math.min(ay, v.y); by = Math.max(by, v.y); }
      const m = Math.max((bx - ax) / (fr - fl), (by - ay) / (ft - fb));
      if (!(m > 0)) break;
      ray.setFromCamera(new T.Vector2((ax + bx) / 2 - fcx, (ay + by) / 2 - fcy), camera);
      if (ray.ray.intersectPlane(plane, hit)) tgt.copy(hit);
      dist *= m / 0.94;
    }
    controls.target.copy(tgt);
    controls.update();
    requestRender();
  }
  function pick(x, y) {
    const r = renderer.domElement.getBoundingClientRect();
    const v = new T.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    const rc = new T.Raycaster();
    rc.setFromCamera(v, camera);
    const hits = rc.intersectObjects(picks.map(p => p.mesh), false);
    for (const hit of hits) {
      const p = picks.find(q => q.mesh === hit.object);
      if (!p || hit.faceIndex == null) continue;
      let lo = 0, hi2 = p.cum.length - 1;
      while (lo < hi2) { const mid = (lo + hi2) >> 1; if (p.cum[mid][0] > hit.faceIndex) hi2 = mid; else lo = mid + 1; }
      const o = p.cum[lo][1];
      if (o && o !== 'site') return o;
    }
    return null;
  }
  // The selection, drawn over the model in the selection colour
  function highlight() {
    if (!scene) return;
    if (hi) { scene.remove(hi); hi.geometry.dispose(); hi.material.dispose(); hi = null; }
    const ids = app.selOwners();
    if (!ids.length) { requestRender(); return; }
    const set = new Set(ids), list = [];
    for (const q of app.S.prims) if (set.has(q.o)) primGeoms(q, list);
    const g = mergeAll(list);
    if (!g) { requestRender(); return; }
    hi = new T.Mesh(g, new T.MeshBasicMaterial({ color: cssColor('--accent2', '#1F7F63'), transparent: true, opacity: 0.55, depthTest: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    hi.renderOrder = 2;
    scene.add(hi);
    requestRender();
  }

  /* A GLB of the model: one node per piece of equipment or plant, named, in glTF's y up */
  async function exportGLB() {
    await loadThree();
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    const root = new T.Group();
    root.name = app.d.meta.title || 'Substation';
    root.rotation.x = -Math.PI / 2;
    const byOwner = new Map();
    for (const q of app.S.prims) {
      const o = q.o || 'site';
      if (!byOwner.has(o)) byOwner.set(o, {});
      const g = byOwner.get(o);
      (g[q.m] = g[q.m] || []).push(q);
    }
    const mats = {};
    const matFor = m => mats[m] || (mats[m] = (() => { const s = MAT[m] || MAT.alu; const M = new T.MeshStandardMaterial({ color: s.c, roughness: s.r != null ? s.r : 0.6, metalness: s.m || 0, transparent: s.o != null, opacity: s.o != null ? s.o : 1 }); M.name = m; return M; })());
    for (const [o, ms] of byOwner) {
      const node = new T.Group();
      node.name = app.nameOf(o);
      for (const m of Object.keys(ms)) {
        const list = [];
        for (const q of ms[m]) primGeoms(q, list);
        const g = mergeAll(list);
        if (!g) continue;
        const mesh = new T.Mesh(g, matFor(m));
        mesh.name = node.name + ' ' + m;
        node.add(mesh);
      }
      root.add(node);
    }
    const sceneX = new T.Scene();
    sceneX.add(root);
    const buf = await new GLTFExporter().parseAsync(sceneX, { binary: true });
    root.traverse(n => { if (n.geometry) n.geometry.dispose(); });
    return new Blob([buf], { type: 'model/gltf-binary' });
  }

  // A PNG of what the 3D view shows
  function snapshot() { if (!renderer) return null; renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); }

  // look(target, from): put the camera at from looking at target (site metres), for the render audit
  function look(tgt, from) { if (!camera) return; camera.position.set(from[0], from[1], from[2]); controls.target.set(tgt[0], tgt[1], tgt[2]); controls.update(); requestRender(); }

  return { show, hide, rebuild, highlight, fit, exportGLB, snapshot, look, get shown() { return shown; } };
}
