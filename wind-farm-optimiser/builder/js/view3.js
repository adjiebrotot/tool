/* The 3D view: the farm on its ground in three steps, and the picture sheet of all three.
   The ground, contours and camera are farm-kit/view3d.js; here are the turbines, yards and houses that stand on it. */
import { grit } from '../../../farm-kit/landscape.js';
import { docNo } from './sheets.js';
import { createScene, loft, box, rod, join } from '../../../farm-kit/view3d.js';
import { num, short } from '../../../farm-kit/builder-shell.js';
import { own, names, item } from './state.js';
import { CIRC } from './plan.js';
const FL = window.FarmLand, FH = window.FarmHeights, D2R = Math.PI / 180;

export async function createThree(app, host) {
  const S = await createScene(host, { label: 'The farm in 3D' }), T = S.T, V = { S }, u = app.ui; let key = '', farm = null, seen = null;
  S.free = () => (V.shot ? { l: 0, r: 0, t: 0, b: 0 } : app.inset()); S.theme(document.body.classList.contains('light') ? 'day' : 'night');
  const M = (k, c, o) => S.mat(k, () => new T.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0, ...o })), white = () => { const m = M('white', 0xf3f4f5, { roughness: 0.42, emissive: 0xffffff }); m.emissiveIntensity = S.slab ? 0.5 : 0.14; return m; }, grey = () => M('grey', 0xc3c8cd), dark = () => M('dark', 0x5b636c, { metalness: 0.3 }), conc = () => M('conc', 0xb9b6ae, { roughness: 0.9 }), rust = () => M('rust', 0x8d5a45, { roughness: 0.8 }), green = () => M('green', 0xdfe5e2);
  const cast = m => { m.castShadow = true; m.receiveShadow = true; return m; }, put = (g, m) => { if (g) S.world.add(cast(new T.Mesh(g, m))); };

  /* ── One turbine, made for a rotor of 175 m and scaled ── */
  let KIT = null;
  function kit() {
    if (KIT) return KIT; const turn = (g, a) => { g.rotateX(a); return g; };
    // Along x first, then stood up: chord, thickness and twist at shares of the length
    const blade = loft([[0.018, 3.2, 3.2, 14], [0.05, 3.2, 3.1, 14], [0.12, 4.3, 2.3, 13], [0.21, 5, 1.5, 10], [0.4, 3.9, 0.85, 6], [0.62, 2.8, 0.52, 3], [0.82, 1.9, 0.32, 1], [0.95, 1.1, 0.18, 0], [1, 0.25, 0.05, 0]].map(q => ({ c: [q[0] * 87.5, 0, 0], w: q[1], h: q[2], turn: q[3], off: q[0] > 0.08 ? -q[1] * 0.16 : 0, n: 2 })), 12); blade.rotateY(-Math.PI / 2);
    const spinner = loft([[-1.9, 3.7], [0, 4], [1.4, 3.4], [2.5, 2], [3, 0.3]].map(q => ({ c: [q[0], 0, 0], w: q[1], h: q[1] })), 18);
    const access = [box(2.62, 0, 0.96, 0.3, 1.15, 2.4), box(3.32, 0, 0.87, 1.25, 1.4, 0.1)];
    const rails = [box(2.83, -0.36, 1.95, 0.09, 0.07, 0.31)], vents = [], bolts = [];
    for (let j = 0; j < 5; j++) access.push(box(4.1 + j * 0.3, 0, 0.77 - j * 0.17, 0.32, 1.24, 0.12));
    for (const y of [-0.65, 0.65]) {
      for (const [x, z] of [[2.9, 0.96], [3.94, 0.96], [5.4, 0.08]]) rails.push(rod([x, y, z], [x, y, z + 1], 0.04));
      for (const h of [0.5, 1]) {
        rails.push(rod([2.9, y, h + 0.96], [3.94, y, h + 0.96], 0.04));
        rails.push(rod([3.94, y, h + 0.96], [5.4, y, h + 0.08], 0.04));
      }
    }
    for (let j = 0; j < 24; j++) {
      const x = 2.96 * Math.cos(j * Math.PI / 12), y = 2.96 * Math.sin(j * Math.PI / 12);
      bolts.push(rod([x, y, 0.44], [x, y, 0.62], 0.074, 0.074, 6));
    }
    for (const side of [-1, 1]) {
      vents.push(box(-7.8, 1.45 * side, 3.51, 2.1, 0.06, 0.08));
      for (let j = 0; j < 6; j++) vents.push(box(-6, 2.16 * side, 0.08 + j * 0.19, 3.8, 0.06, 0.1));
      vents.push(rod([-5, side, 2.6], [-5, side, 4.2], 0.055), rod([-5.6, side, 4.2], [-4.4, side, 4.2], 0.055));
    }
    // The projected chord and taper still read at a distance with four
    // sections per blade, even when the hub is only a pixel across.
    const farBlade = loft([[0, 3.2, 3.2], [18, 5, 1.6], [64, 2.5, 0.48], [87.5, 0.3, 0.1]]
      .map(([x, w, h]) => ({ c: [x, 0, 0], w, h })), 4).rotateY(-Math.PI / 2);
    KIT = {
      farTower: rod([0, 0, 0], [0, 0, 1], 2.7, 1.8, 7),
      farNacelle: box(-2.2, 0, -1.8, 14, 4.4, 4.4),
      farRotor: join([farBlade, turn(farBlade.clone(), 120 * D2R), turn(farBlade.clone(), 240 * D2R)]),
      tower: rod([0, 0, 0], [0, 0, 1], 2.7, 1.8, 32),
      seams: join([0.24, 0.49, 0.74].map(z => rod([0, 0, z], [0, 0, z + 0.0015], 2.73 - 0.9 * z, 2.73 - 0.9 * z, 32))),
      base: join([rod([0, 0, -1.2], [0, 0, 0.3], 5.2, 5, 32), rod([0, 0, 0.3], [0, 0, 0.45], 3.3, 3.2, 32)]),
      access: join([...access, ...bolts]), rails: join(rails), vents: join(vents),
      beacon: rod([-8.7, 0.9, 4.8], [-8.7, 0.9, 5.15], 0.2),
      nacelle: join([loft([[-9.5, 3.4, 3.2, 5], [-9, 4.3, 4.2, 5], [2.6, 4.5, 4.4, 5], [3.6, 3.4, 3.4, 3]].map(q => ({ c: [q[0], 0, 0.5], w: q[1], h: q[2], n: q[3] })), 28), box(-7.6, 0, 2.6, 2.4, 3.2, 0.9), rod([-8.7, 0.9, 2.6], [-8.7, 0.9, 4.8], 0.06), rod([0, 0, -2.6], [0, 0, -1.4], 1.9, 1.9, 24)]),
      rotor: join([spinner, blade, turn(blade.clone(), 120 * D2R), turn(blade.clone(), 240 * D2R)]),
    };
    return KIT;
  }

  const HUB = 5.4, TILT = -5 * D2R;
  function turbines() {
    const list = own(app.d);
    if (!list.length) return;
    const K = kit(), m = new T.Matrix4(), p = new T.Vector3(), scale = new T.Vector3();
    const wd = (app.mainDir() || 0) * D2R, yaw = Math.atan2(Math.cos(wd), Math.sin(wd));
    const heading = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), yaw);
    const tilted = new T.Quaternion().setFromEuler(new T.Euler(0, TILT, yaw, 'ZYX'));
    const rotation = new T.Quaternion(), axis = new T.Vector3(1, 0, 0);
    function batch(g, material, shadow = true) {
      const mesh = new T.InstancedMesh(g, material, list.length);
      mesh.userData.shared = true; // kit geometry lives across edits and picture steps
      mesh.castShadow = shadow;
      mesh.count = 0;
      S.world.add(mesh);
      return mesh;
    }
    const near = {
      tower: batch(K.tower, white()), seams: batch(K.seams, grey(), false),
      base: batch(K.base, conc()), access: batch(K.access, dark(), false),
      rails: batch(K.rails, M('handrail', 0xe4aa39), false),
      nacelle: batch(K.nacelle, white()), vents: batch(K.vents, dark(), false),
      beacon: batch(K.beacon, M('beacon', 0xcb4227, { emissive: 0x832111 }), false),
      rotor: batch(K.rotor, white()),
    };
    const far = { tower: batch(K.farTower, white()), nacelle: batch(K.farNacelle, white()), rotor: batch(K.farRotor, white()) };
    const batches = [...Object.values(near), ...Object.values(far)];
    for (const b of [near, far]) {
      b.rotor.instanceMatrix.setUsage(T.DynamicDrawUsage);
      // A stationary bounding sphere around each hub contains every blade angle.
      b.rotor.boundingSphere = new T.Sphere();
    }
    farm = list.map((q, i) => ({
      q, phase: i * 1.7, D: app.E.typeOf(q).rotor, H: app.E.hubOf(q), g: S.at(q.x, q.y), head: new T.Vector3(),
    }));
    V.turn = angle => {
      V.last = angle;
      if (!farm[0].batch) return;
      for (const t of farm) {
        rotation.setFromAxisAngle(axis, angle * 160 / t.D + t.phase).premultiply(tilted);
        m.compose(t.head, rotation, scale.setScalar(t.k));
        t.batch.rotor.setMatrixAt(t.index, m);
      }
      for (const b of [near, far]) if (b.rotor.count) b.rotor.instanceMatrix.needsUpdate = true;
    };
    const sphere = new T.Sphere(), frustum = new T.Frustum();
    let previous = 0;
    S.before = () => {
      const camera = S.cam;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const pixels = S.el.height / (2 * Math.tan(camera.fov * D2R / 2));
      let changed = previous !== S.big;
      previous = S.big;
      S.visibleRotor = false;
      for (const t of farm) {
        t.k = t.D / 175 * S.big;
        t.top = t.H * S.big;
        t.head.set(t.g.x + Math.cos(yaw) * HUB * t.k, t.g.y + Math.sin(yaw) * HUB * t.k, t.g.z + t.top);
        sphere.set(t.head, 87.5 * t.k);
        const radius = pixels * sphere.radius / Math.max(1, camera.position.distanceTo(t.head));
        if (radius >= 5 && frustum.intersectsSphere(sphere)) S.visibleRotor = true;
        const batch = radius > 55 || camera.position.distanceTo(t.g) < 650 ? near : far;
        if (t.batch !== batch) { changed = true; t.batch = batch; }
      }
      if (!changed) return;
      for (const mesh of batches) mesh.count = 0;
      for (const b of [near, far]) b.rotor.boundingSphere.makeEmpty();
      for (const t of farm) {
        const b = t.batch, i = t.index = b.tower.count++;
        m.compose(t.g, heading, scale.set(t.k, t.k, t.top - 2 * t.k));
        b.tower.setMatrixAt(i, m);
        if (b === near) {
          b.seams.setMatrixAt(i, m);
          m.compose(t.g, heading, scale.setScalar(t.k));
          b.base.setMatrixAt(i, m); b.access.setMatrixAt(i, m); b.rails.setMatrixAt(i, m);
        }
        p.set(t.g.x, t.g.y, t.g.z + t.top);
        m.compose(p, heading, scale.setScalar(t.k));
        b.nacelle.setMatrixAt(i, m);
        if (b === near) { b.vents.setMatrixAt(i, m); b.beacon.setMatrixAt(i, m); }
        b.rotor.boundingSphere.union(sphere.set(t.head, 88 * t.k));
      }
      for (const b of [near, far]) for (const mesh of Object.values(b)) {
        mesh.count = b.tower.count;
        mesh.visible = mesh.count > 0;
        if (!mesh.visible || mesh === b.rotor) continue;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      }
      V.turn(V.last ?? 0.35);
      S.R.shadowMap.needsUpdate = true;
    };
  }
  /* ── Yards, houses, masts and fences ── */
  // A level slab with a skirt, and a function that turns the yard's own metres into the scene's
  function yard(q, l, w, pave = true) {
    const a = (q.a || 0) * D2R, c = Math.cos(a), n = Math.sin(a), lv = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(p => S.level(q.x + (p[0] * l * c - p[1] * w * n) / 2, q.y + (p[0] * l * n + p[1] * w * c) / 2)), top = S.Z(Math.max(...lv)) + 0.15, low = S.Z(Math.min(...lv)) - 1, o = S.at(q.x, q.y); o.z = top;
    const set = g => { if (g) { g.rotateZ(a); g.translate(o.x, o.y, o.z); } return g; }; if (pave) { const g = box(0, 0, low - top, l, w, top - low); put(set(g), M('gravel', 0xbdb6a6, { roughness: 1 })); } return { set, l, w };
  }
  function fence(pts, h = 2.4) { // pts in the scene's metres
    const P = [], E = [], posts = []; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; P.push(...a, ...b, b[0], b[1], b[2] + h, ...a, b[0], b[1], b[2] + h, a[0], a[1], a[2] + h); E.push(a[0], a[1], a[2] + h, b[0], b[1], b[2] + h); posts.push(rod([a[0], a[1], a[2] - 0.5], [a[0], a[1], a[2] + h + 0.1], 0.05, 0.05, 5)); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); S.world.add(new T.Mesh(g, S.mat('mesh', () => new T.MeshLambertMaterial({ color: 0xaab2b8, transparent: true, opacity: 0.28, side: T.DoubleSide, depthWrite: false })))); put(join(posts), grey());
    const k = new T.BufferGeometry(); k.setAttribute('position', new T.Float32BufferAttribute(E, 3)); S.world.add(new T.LineSegments(k, S.mat('rail', () => new T.LineBasicMaterial({ color: 0x7c868e }))));
  }
  const round = (Y, l, w) => { const o = [], c = [[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2], [-l / 2, -w / 2]], g = new T.BufferGeometry(); for (let i = 1; i < 5; i++) { const n = Math.ceil(Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]) / 3); for (let k = i === 1 ? 0 : 1; k <= n; k++) o.push(c[i - 1][0] + (c[i][0] - c[i - 1][0]) * k / n, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * k / n, 0); } g.setAttribute('position', new T.Float32BufferAttribute(o, 3)); Y.set(g); const p = g.attributes.position, out = []; for (let i = 0; i < p.count; i++) out.push([p.getX(i), p.getY(i), p.getZ(i)]); fence(out); };
  const slab = (b, r) => box(b[0], b[1], 0, b[2], b[3], r);
  function station(q, l, w, room) { // a switch room, a transformer behind its wall, and the gantry the line leaves from
    const Y = yard(q, l, w), at = -l / 2; round(Y, l - 1.5, w - 1.5); put(Y.set(join([slab([at + 11, -w / 4, 16, 7], 3.6)])), green()); put(Y.set(join([box(at + 11, -w / 4, 3.6, 16.8, 7.8, 0.35), box(at + 7, -w / 4 - 3.55, 0, 1.2, 0.15, 2.2)])), dark()); if (room) return;
    put(Y.set(join([box(2, -w / 6, 0.4, 6.4, 3.4, 3.4), box(2, -w / 6 - 2.5, 0.8, 5.4, 0.9, 2.6), box(2, -w / 6 + 2.5, 0.8, 5.4, 0.9, 2.6), rod([0.2, -w / 6, 5], [5, -w / 6, 5], 0.6)])), grey()); put(Y.set(join([box(2, -w / 6, 0, 9.5, 7.5, 0.4)])), conc()); put(Y.set(join([-1.6, 0, 1.6].map(d => rod([2 + d, -w / 6, 3.8], [2 + d, -w / 6 + 0.7, 6.2], 0.16, 0.12)))), rust());
    const x = l / 2 - 9, H = 12, legs = [-w / 2 + 6, w / 2 - 6], b = 0.09, gan = []; legs.forEach(y => { [[-0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]].forEach(d => gan.push(rod([x + d[0], y + d[1], 0], [x + d[0] * 0.6, y + d[1] * 0.6, H], b, b, 5))); for (let z = 0; z < H; z += 1.5) { const s = z / 1.5 % 2 ? 1 : -1; [-0.7, 0.7].forEach(d => gan.push(rod([x + d, y - 0.7 * s, z], [x + d, y + 0.7 * s, z + 1.5], 0.05, 0.05, 4), rod([x - 0.7 * s, y + d, z], [x + 0.7 * s, y + d, z + 1.5], 0.05, 0.05, 4))); } }); [-0.4, 0.4].forEach(d => [H - 0.9, H].forEach(z => gan.push(rod([x + d, legs[0], z], [x + d, legs[1], z], b, b, 5)))); put(Y.set(join(gan)), grey());
    put(Y.set(join([-1, 0, 1].flatMap(i => [rod([x - 5, i * 3, 0], [x - 5, i * 3, 3], 0.12), rod([x - 5, i * 3, 3], [x - 5, i * 3, 5.6], 0.16), rod([x - 5, i * 3, 5.6], [x, i * 3, H - 1], 0.03, 0.03, 4), rod([x - 5, i * 3, 5.6], [2 + i * 1.6, -w / 6 + 0.7, 6.2], 0.03, 0.03, 4)]))), rust());
  }
  function battery(q) {
    const l = q.l || 60, w = q.w || 40, Y = yard(q, l, w), list = [], tops = [], n = Math.max(1, Math.ceil((q.mwh || 200) / 4)); round(Y, l - 1.5, w - 1.5); let k = 0;
    for (let y = -w / 2 + 6; y < w / 2 - 5 && k < n; y += 5.4) for (let x = -l / 2 + 6.5; x < l / 2 - 5 && k < n; x += 7.6, k++) { list.push(box(x, y, 0.2, 6.06, 2.44, 2.9)); tops.push(box(x + 1.9, y, 3.1, 1.7, 1.9, 0.28), box(x - 1.9, y, 3.1, 1.7, 1.9, 0.28)); } put(Y.set(join(list)), white()); put(Y.set(join(tops)), dark());
  }
  function things() {
    const d = app.d, houses = []; app.E.features().forEach(q => { if (q.kind === 'home' && houses.length < 900) { const r = q.g[0], x = r.reduce((s, p) => s + p[0], 0) / r.length, y = r.reduce((s, p) => s + p[1], 0) / r.length; houses.push([x, y]); } });
    d.items.forEach(q => {
      if (q.k === 'home') houses.push([q.x, q.y]); if (u.step < 2) return;
      if (q.k === 'sw') station(q, q.l || 50, q.w || 30, true); if (q.k === 'bat') battery(q);
      if (q.k === 'inv') { const Y = yard(q, 8, 4, false); put(Y.set(join([box(0, 0, 0, 6, 2.4, 2.6), box(-3.6, 0, 0, 1.2, 2, 2)])), green()); }
      if (q.k === 'tx') { const Y = yard(q, 5, 4, false); put(Y.set(join([box(0, 0, 0.2, 2.6, 2.2, 2.3), box(0, 1.35, 0.4, 2.2, 0.5, 1.7), box(0, -1.35, 0.4, 2.2, 0.5, 1.7)])), dark()); }
      if (q.k === 'mast') { const g = S.at(q.x, q.y), h = q.h || 100, L = [rod([g.x, g.y, g.z], [g.x, g.y, g.z + h], 0.3, 0.2, 8)]; [0.35, 0.68, 0.98].forEach(f => [0, 120, 240].forEach(a => L.push(rod([g.x, g.y, g.z + h * f], [g.x + Math.cos(a * D2R) * h * 0.45, g.y + Math.sin(a * D2R) * h * 0.45, g.z - 0.5], 0.03, 0.03, 4)))); [0.5, 0.75, 1].forEach(f => L.push(rod([g.x - 2.2, g.y, g.z + h * f], [g.x + 2.2, g.y, g.z + h * f], 0.05, 0.05, 5))); put(join(L), grey()); }
      if (q.k === 'fence') { const P = [], l = q.p.concat([q.p[0]]); for (let i = 1; i < l.length; i++) { const n = Math.max(1, Math.ceil(FL.length([l[i - 1], l[i]]) / 3)); for (let k = i === 1 ? 0 : 1; k <= n; k++) { const g = S.at(l[i - 1][0] + (l[i][0] - l[i - 1][0]) * k / n, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * k / n); P.push([g.x, g.y, g.z]); } } if (P.length < 4000) fence(P); }
      if (q.k === 'mv') S.line(q.p, 2, CIRC.light[6], S.world, 1);
    });
    if (houses.length && !S.slab) { const n = houses.length, wall = join([box(0, 0, -1, 14, 9, 4)]), roof = new T.BufferGeometry(); roof.setAttribute('position', new T.Float32BufferAttribute([-7.4, -5, 2.9, 7.4, -5, 2.9, 7.4, 0, 5.4, -7.4, -5, 2.9, 7.4, 0, 5.4, -7.4, 0, 5.4, 7.4, 5, 2.9, -7.4, 5, 2.9, -7.4, 0, 5.4, 7.4, 5, 2.9, -7.4, 0, 5.4, 7.4, 0, 5.4, 7.4, -5, 2.9, 7.4, 5, 2.9, 7.4, 0, 5.4, -7.4, 5, 2.9, -7.4, -5, 2.9, -7.4, 0, 5.4], 3)); roof.computeVertexNormals(); const A = new T.InstancedMesh(wall, M('wall', 0xe6e0d4, { roughness: 0.9 }), n), B = new T.InstancedMesh(roof, M('roof', 0x8a5a4a, { roughness: 0.8 }), n), m = new T.Matrix4(); houses.forEach((h, i) => { const g = S.at(h[0], h[1]); m.makeRotationZ(i * 0.9 % 3.1); m.setPosition(g.x, g.y, g.z); A.setMatrixAt(i, m); B.setMatrixAt(i, m); }); S.world.add(cast(A), cast(B)); }
    V.houses = houses; if (u.step === 2 && d.hub && !(d.items.some(q => q.k === 'sw' && Math.hypot(q.x - d.hub.x, q.y - d.hub.y) < 40))) { if (S.slab) { const g = S.at(d.hub.x, d.hub.y), b = 150; put(box(g.x, g.y, g.z, b, b, 40), M('mark', 0xc0392b)); } else station(d.hub, 70, 46, false); }
  }
  function pads(R) {
    if (u.step === 2 && !S.slab) {
      const slabs = R.pads.filter(p => p && p.level != null).map(p => {
        const g = new T.PlaneGeometry(p.l, p.w);
        g.rotateZ(p.ang * D2R);
        const c = S.at(p.cx, p.cy, p.level);
        return g.translate(c.x, c.y, c.z + 0.05);
      });
      const g = join(slabs);
      if (g) {
        const p = g.attributes.position, uv = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) { uv[2 * i] = p.getX(i); uv[2 * i + 1] = p.getY(i); }
        g.setAttribute('uv', new T.BufferAttribute(uv, 2));
        const pad = new T.Mesh(g, S.mat('pad', () => new T.MeshLambertMaterial({
          color: 0xd6d0c3, map: grit(T, 1, 1, 8), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
        })));
        pad.receiveShadow = true;
        S.world.add(pad);
      }
    }
    // From far off a pad is a speck: on the slab it is painted wider, dug side and built-up side
    if (u.step === 1 && S.slab) { const B = app.E.earth(), P = { cut: [], fill: [] }; R.pads.forEach(p => { if (!p) return; const a = p.ang * D2R, nx = -Math.sin(a), ny = Math.cos(a), far = p.w * 0.35, s = B.depth(p.cx + nx * far, p.cy + ny * far) - B.depth(p.cx - nx * far, p.cy - ny * far); [1, -1].forEach(k => { const g = new T.PlaneGeometry(230, 90); g.translate(0, 45 * k, 0); g.rotateZ(a); const c = S.at(p.cx, p.cy, p.level); g.translate(c.x, c.y, c.z + 14); P[s * k < 0 ? 'cut' : 'fill'].push(g); }); }); for (const k in P) { const g = join(P[k]); if (g) S.world.add(new T.Mesh(g, S.mat('p' + k, () => new T.MeshBasicMaterial({ color: S.L[k], side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })))); } }
  }

  /* ── Keeping up with the design ── */
  V.build = () => {
    const G = app.data.ground(), R = app.E.R, B = u.step ? app.E.earth() : null;
    farm = null;
    S.before = null;
    S.visibleRotor = false;
    V.turn = null;
    S.empty(S.world);
    if (!G) { S.spin = null; return false; }
    S.shade = u.step === 1;
    const features = app.E.features().map(q => ({
      k: q.kind === 'line' ? 'power' : q.kind, r: q.g, line: !q.area,
    }));
    const roads = u.step && R ? R.roads.concat(R.hand || []).filter(r => r.st)
      .map(r => ({ st: r.st, w: r.w || app.d.road.w })) : [];
    S.land({ G, features, round: app.data.S.round, rings: app.d.rings, B, works: R ? R.works : [], roads }, !!B);
    things(); if (u.step && R) { pads(R); if (u.step === 2) turbines(); } return true;
  };
  V.update = force => {
    if (V.shot) return; const G = app.data.ground(), R = app.E.R; let msg = host.querySelector('.fk-msg'); if (!G) { if (!msg) { msg = document.createElement('div'); msg.className = 'fk-msg'; host.appendChild(msg); } msg.innerHTML = `<div>${app.d.rings.length ? 'Waits for the heights.' : 'Draw the boundary first.'}</div>`; } else if (msg) msg.remove();
    S.up = V.stood ? 1 : u.up3 || 2; const k = [u.step, S.up, G && G.x0, G && G.nx, app.d.rings.length].join(); if (!force && k === key && seen === R) { S.wake(); return; } const c = S.from(S.ctl.target), eye = S.cam.position.clone().sub(S.ctl.target), z0 = S.up; void z0; key = k; seen = R; const first = !V.placed || V.placed !== G; if (!V.build()) return;
    if (first) { V.placed = G; S.fit('iso'); } else { const t = S.at(c[0], c[1]); S.look(t.clone().add(eye), t); } spinning();
  };
  function spinning() { S.spin = u.turning !== false && u.step === 2 ? V.turn : null; S.R.shadowMap.needsUpdate = true; S.wake(); }
  // Close to a turbine: from the side its pad lies on, high enough to see the pad
  V.near = (id, far = 430, high = 0.28) => { const q = item(app.d, id), p = q && app.E.padOf(id); if (!q) return; const H = app.E.hubOf(q), a = p ? Math.atan2(p.cy - q.y, p.cx - q.x) - 0.9 : -1.2, t = S.at(q.x, q.y); t.z += u.step === 2 ? H * 0.42 : 0; S.look(t.clone().add(new T.Vector3(Math.cos(a) * far, Math.sin(a) * far, far * high + 20)), t); };
  // Eyes at 1.7 m, on ground drawn at its true height
  V.stand = to => { V.stood = to || null; V.update(); if (!to) { S.cam.fov = 38; S.fit('iso'); return; } S.cam.fov = 55; let from = null; const T0 = own(app.d); if (to[0] === 't') { V.near(+to.slice(1)); return; } if (to === 'home') from = nearest(V.houses || []); else if (to === 'hub' && app.d.hub) from = [app.d.hub.x, app.d.hub.y]; if (!from || !T0.length) return; const q = T0.reduce((b, t) => (Math.hypot(t.x - from[0], t.y - from[1]) < Math.hypot(b.x - from[0], b.y - from[1]) ? t : b)), l = Math.hypot(q.x - from[0], q.y - from[1]) || 1, k = to === 'hub' ? -80 : 25, e = S.at(from[0] + (q.x - from[0]) / l * k, from[1] + (q.y - from[1]) / l * k), g = S.at(q.x, q.y); e.z += 1.7; g.z += app.E.hubOf(q) * 0.5; S.look(e, e.clone().add(g.sub(e).setLength(60))); };
  const nearest = list => { let b = null; own(app.d).forEach(t => list.forEach(h => { const g = Math.hypot(t.x - h[0], t.y - h[1]); if (!b || g < b.g) b = { g, h }; })); return b && b.h; };
  V.cam = k => { V.stood = null; S.cam.fov = 38; V.update(); S.fit(k); }; V.fit = () => V.cam('iso'); V.zoom = f => S.zoom(f); V.pause = () => S.pause(); V.resume = () => S.show(); V.theme = () => { S.theme(document.body.classList.contains('light') ? 'day' : 'night'); key = ''; V.update(); };
  V.names = () => { S.wake(); }; V.turning = spinning;

  /* ── Names over the picture ── */
  S.after = (c, at) => {
    if (V.marks) V.marks.forEach(m => { m.at = at(m.p); }); if (!farm || V.shot) return; const s = app.sel && app.sel.id, on = u.names3; if (!on && !s) return; const N = names(app.d), done = [], light = document.body.classList.contains('light'); c.font = '700 12px "DM Sans", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    farm.map(t => ({ t, p: at(new T.Vector3(t.g.x, t.g.y, t.g.z + t.top + t.D / 2 * t.k * 175 / t.D + 6)) })).filter(q => q.p && (on || q.t.q.id === s)).sort((a, b) => (b.t.q.id === s) - (a.t.q.id === s) || a.p[2] - b.p[2]).forEach(({ t, p }) => { const w = c.measureText(N.get(t.q.id)).width + 12, x = p[0], y = p[1] - 11, r = [x - w / 2, y - 9, x + w / 2, y + 9]; if (done.some(d => d[0] < r[2] + 2 && d[2] > r[0] - 2 && d[1] < r[3] + 2 && d[3] > r[1] - 2)) return; done.push(r); const me = t.q.id === s; c.beginPath(); c.roundRect(r[0], r[1], w, 18, 6); c.fillStyle = me ? '#0B57D0' : light ? '#FFFFFF' : '#1B2537'; c.fill(); c.strokeStyle = me ? '#0B57D0' : light ? '#1B2132' : '#5B6B86'; c.lineWidth = 1; c.stroke(); c.fillStyle = me ? '#FFFFFF' : light ? '#1B2132' : '#E8EDF5'; c.fillText(N.get(t.q.id), x, y + 0.5); });
  };
  S.press((x, y) => { if (!farm) return; let b = null; farm.forEach(t => { const a = S.toScreen(t.g), h = S.toScreen(new T.Vector3(t.g.x, t.g.y, t.g.z + t.top)); if (!a || !h) return; const dx = h[0] - a[0], dy = h[1] - a[1], l = dx * dx + dy * dy || 1, k = Math.max(0, Math.min(1.3, ((x - a[0]) * dx + (y - a[1]) * dy) / l)), g = Math.hypot(a[0] + dx * k - x, a[1] + dy * k - y); if (g < 14 && (!b || a[2] < b.d)) b = { d: a[2], id: t.q.id }; }); app.sel = b ? { id: b.id } : null; app.onSel(); S.wake(); });
  // From far off turbines are drawn larger, or they would not show; the legend says so
  S.onStep = () => { const far = !V.shot && !V.stood && S.cam.position.distanceTo(S.ctl.target) > 5000 ? 2.4 : 1; if (!V.shot && far !== S.big) { S.big = far; S.wake(); } if (app.legend && !V.shot) app.legend(); };

  /* ── The three steps as pictures: the whole farm on a slab, and one turbine close up ── */
  V.shoot = (step, kind, w, h, id) => {
    const was = { step: u.step, up: S.up, big: S.big, slab: S.slab, fov: S.cam.fov, e: S.cam.position.clone(), t: S.ctl.target.clone(), spin: S.spin, angle: V.last }; V.shot = true; S.spin = null; u.step = step; let c; const marks = V.marks = [];
    try {
      S.slab = kind === 'farm' ? '#FFFFFF' : false; S.big = kind === 'farm' ? 2.4 : 1; S.up = kind === 'farm' ? 3 : 1; S.cam.fov = kind === 'farm' ? 26 : 38; S.theme('day'); V.build(); if (V.turn) V.turn(0.35);
      c = S.picture(w, h, () => {
        if (kind === 'farm') { S.fit('iso', 0.95); const r = app.d.rings[0]; const top = r.reduce((b, p) => (p[1] - p[0] > b[1] - b[0] ? p : b)); marks.push({ k: 'edge', p: S.at(top[0], top[1]) }); if (app.d.hub) marks.push({ k: 'hub', p: S.at(app.d.hub.x, app.d.hub.y) }); }
        else if (kind === 'near') { const q = item(app.d, id), p = app.E.padOf(id), a = p ? Math.atan2(p.cy - q.y, p.cx - q.x) - 0.75 : -1.2, t = S.at(p ? (q.x + p.cx) / 2 : q.x, p ? (q.y + p.cy) / 2 : q.y); t.z += 45; S.look(t.clone().add(new T.Vector3(Math.cos(a) * 470, Math.sin(a) * 470, 95)), t); if (p) marks.push({ k: 'pad', p: S.at(p.cx, p.cy, step ? p.level : undefined) }); marks.push({ k: 'wt', p: S.at(q.x, q.y) }); }
      });
    } finally { V.marks = null; u.step = was.step; S.up = was.up; S.big = was.big; S.slab = was.slab; S.cam.fov = was.fov; V.shot = false; V.last = was.angle; S.theme(document.body.classList.contains('light') ? 'day' : 'night'); V.build(); S.look(was.e, was.t); S.spin = was.spin; spinning(); }
    return { c, marks };
  };
  /* One picture of all six: the farm on the left, one turbine on the right, a step to a row */
  V.sheet = async (tell = () => {}) => {
    const R = app.E.R, T0 = own(app.d), W = 2400, pw = 1158, ph = 702, gap = 24, mx = 30, y0 = 168, rowH = ph + 104, H = y0 + 3 * rowH + 108, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H; if (!R || !T0.length) throw new Error('it needs turbines first');
    if (document.fonts && document.fonts.load) await Promise.all(['400', '700'].map(w => document.fonts.load(w + ' 24px "DM Sans"'))).catch(() => {});
    const ink = '#14181F', soft = '#4A5160', F = (w, s) => { x.font = `${w} ${s}px "DM Sans", sans-serif`; }, say = (t, a, b, w, s, col) => { F(w, s); x.fillStyle = col || ink; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText(t, a, b); }; x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, W, H);
    // The turbine that shows the most: the one whose pad moves the most soil
    const N = names(app.d), show = T0.reduce((b, q) => { const p = app.E.padOf(q.id), v = p ? p.cut + p.fill : -1; return v > b.v ? { q, v } : b; }, { q: T0[0], v: -2 }).q, km2 = app.d.rings.reduce((a, r) => a + Math.abs(FL.area(r)), 0) / 1e6, pad = app.E.padOf(show.id), hs = [...new Set(T0.map(q => app.E.hubOf(q)))].sort((a, b) => a - b), rec = app.E.typeOf(T0[0]), one = T0.every(q => app.E.typeOf(q).id === rec.id), len = (R.roadLen || 0) / 1000;
    say(`From raw land to finished farm: ${app.title()}`, mx, 62, 700, 42); say(`Left: the whole farm, its heights drawn 3 times and its turbines 2.4 times so they show. Right: close to ${N.get(show.id)}, everything to scale.`, mx, 104, 400, 24, soft);
    const rows = [['Raw land', `Ground as ${app.data.S.survey ? 'the survey gives it' : 'the open height map gives it'}.`], ['Cut and fill', `${num(R.n)} crane pad${R.n > 1 ? 's' : ''}${len > 0.05 ? ` and ${num(len, 1)} km of road` : ''}. ${num(R.earth.cut)} m³ dug, ${num(R.earth.fill)} m³ built up.`], ['Finished', `${num(R.n)} turbine${R.n > 1 ? 's' : ''}${one ? ` of ${short(rec.mw, 2)} MW with a ${short(rec.rotor, 0)} m rotor` : ''}, hub${R.n > 1 ? 's' : ''} at ${hs.length > 1 ? `${short(hs[0], 1)} to ${short(hs[hs.length - 1], 1)}` : short(hs[0], 1)} m${R.circuits.length ? `, ${R.circuits.length} cable circuit${R.circuits.length > 1 ? 's' : ''}` : ''}.`]];
    V.log = []; const tag = (t, at, ox, oy, X, Y) => { F(400, 23); const w = x.measureText(t).width + 24, a = [X + at[0], Y + at[1]], bx = Math.max(X + 10, Math.min(X + pw - w - 10, a[0] + ox - w / 2)), by = Math.max(Y + 10, Math.min(Y + ph - 50, a[1] + oy)); x.strokeStyle = ink; x.lineWidth = 2; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(Math.max(bx + 6, Math.min(bx + w - 6, a[0] + ox)), oy < 0 ? by + 40 : by); x.stroke(); x.fillStyle = ink; x.beginPath(); x.arc(a[0], a[1], 6, 0, 7); x.fill(); x.fillStyle = '#FFFFFF'; x.fillRect(bx, by, w, 40); x.strokeStyle = '#B9BEC8'; x.lineWidth = 1.5; x.strokeRect(bx, by, w, 40); x.fillStyle = ink; x.textBaseline = 'middle'; x.fillText(t, bx + 12, by + 21); V.log.push([t, bx, by, w, 40]); };
    for (let i = 0; i < 3; i++) {
      tell(i / 3, rows[i][0]); await new Promise(r => setTimeout(r, 20)); const y = y0 + i * rowH; say(`${i + 1}  ${rows[i][0]}`, mx, y, 700, 32); say(rows[i][1], mx, y + 34, 400, 23, soft);
      ['farm', 'near'].forEach((k, j) => {
        const s = V.shoot(i, k, pw, ph, show.id), X = mx + j * (pw + gap), Y = y + 50, at = n => { const m = s.marks.find(q => q.k === n); return m && m.at; }; x.drawImage(s.c, X, Y, pw, ph); x.strokeStyle = '#C9CED8'; x.lineWidth = 2; x.strokeRect(X, Y, pw, ph); let p;
        if (k === 'farm' && i === 0 && (p = at('edge'))) tag(`Farm boundary, ${num(km2, 1)} km²`, p, 60, -120, X, Y); if (k === 'farm' && i === 2 && (p = at('hub'))) tag('Grid connection', p, p[0] > pw / 2 ? 90 : -90, 150, X, Y);
        if (k === 'near' && i === 1 && pad && (p = at('pad'))) tag(pad.cut + pad.fill > 20 ? 'Level pad: dug on one side, built up on the other' : 'Level pad', p, 60, 150, X, Y); if (k === 'near' && i === 2 && pad && (p = at('pad'))) tag(`Crane pad, ${short(pad.l || app.d.pad.l, 0)} by ${short(pad.w || app.d.pad.w, 0)} m`, p, 60, 150, X, Y);
      });
    }
    let kx = mx; const ky = H - 72, L0 = S.L; [['cut', 'Cut'], ['fill', 'Fill'], ['in', 'Left as it is']].forEach(([k, t]) => { x.fillStyle = L0[k]; x.fillRect(kx, ky, 34, 24); say(t, kx + 46, ky + 21, 400, 23); kx += 80 + x.measureText(t).width; });
    const o = app.d.sheet, no = docNo(app.d, '3D'); say('Colour is deepest at 0.5 m or more. On the left, pads are painted wider. Heights are not a survey, so the volumes are not a quantity to build from.', mx, H - 16, 400, 20, soft); F(400, 20); x.textAlign = 'right'; x.fillStyle = soft; x.fillText([no, 'revision ' + o.rev, o.date].join(', '), W - mx, H - 51); return c;
  };
  V.save = () => S.picture(1920, 1080);
  void FH; void num; void short; return V;
}
