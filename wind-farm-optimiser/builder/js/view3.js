/* The 3D view: the farm on its ground in three steps, and the picture sheet of all three.
   The ground, contours and camera are farm-kit/view3d.js, its stations and fences farm-kit/plant.js and the turbine
   turbine.js; here is where each of them stands. */
import { docNo } from './sheets.js';
import { createScene, box, join } from '../../../farm-kit/view3d.js';
import { surface, fence, yard, enclose, connection, switching } from '../../../farm-kit/plant.js';
import { apron, platform, stone } from '../../../farm-kit/daylight.js';
import { mast } from '../../../farm-kit/skids.js';
import { turbineKit } from './turbine.js';
import { num, short } from '../../../farm-kit/builder-shell.js';
import { own, names, item } from './state.js';
import { CIRC } from './plan.js';
const FL = window.FarmLand, FH = window.FarmHeights, D2R = Math.PI / 180;

export async function createThree(app, host) {
  const S = await createScene(host, { label: 'The farm in 3D' }), T = S.T, V = { S }, u = app.ui; let key = '', farm = null, seen = null;
  S.free = () => (V.shot ? { l: 0, r: 0, t: 0, b: 0 } : app.inset()); S.theme(document.body.classList.contains('light') ? 'day' : 'night');
  const P = S.plant;

  /* ── The turbines ── turbine.js draws one for a rotor of 175 m, and each is scaled to its own */
  const HUB = 5.4, TILT = -5 * D2R;
  const PARTS = ['tower', 'foot', 'nacelle', 'rotor'];
  function turbines() {
    const list = own(app.d);
    if (!list.length) return;
    const m = new T.Matrix4(), p = new T.Vector3(), scale = new T.Vector3(), up = new T.Vector3(0, 0, 1);
    const wd = (app.mainDir() || 0) * D2R, yaw = Math.atan2(Math.cos(wd), Math.sin(wd));
    const heading = new T.Quaternion().setFromAxisAngle(up, yaw), facing = new T.Quaternion();
    const tilted = new T.Quaternion().setFromEuler(new T.Euler(0, TILT, yaw, 'ZYX'));
    const rotation = new T.Quaternion(), axis = new T.Vector3(1, 0, 0);
    // Three levels of detail, each a mesh a surface for every part, instanced over the turbines drawn at it
    const levels = turbineKit().map(kit => {
      const at = { count: 0, meshes: [], sphere: new T.Sphere() };
      for (const part of PARTS) at[part] = kit[part].map(q => {
        const mesh = new T.InstancedMesh(q.geometry, surface(q.kind), list.length);
        Object.assign(mesh.userData, { shared: true, part }); // the kit lives across edits and picture steps
        mesh.castShadow = q.shade; mesh.receiveShadow = true; mesh.count = 0; mesh.visible = false;
        if (part === 'rotor') { mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.boundingSphere = at.sphere; }
        S.world.add(mesh); at.meshes.push(mesh);
        return mesh;
      });
      return at;
    });
    farm = list.map((q, i) => {
      // The door and its stairs face the crane pad
      const pad = app.E.padOf(q.id);
      return { q, phase: i * 1.7, D: app.E.typeOf(q).rotor, H: app.E.hubOf(q), g: S.at(q.x, q.y), door: pad ? Math.atan2(pad.cy - q.y, pad.cx - q.x) : yaw + Math.PI, head: new T.Vector3() };
    });
    V.turn = angle => {
      V.last = angle;
      if (!farm[0].on) return;
      for (const t of farm) {
        rotation.setFromAxisAngle(axis, angle * 160 / t.D + t.phase).premultiply(tilted);
        m.compose(t.head, rotation, scale.setScalar(t.k));
        for (const mesh of t.on.rotor) mesh.setMatrixAt(t.index, m);
      }
      for (const l of levels) if (l.count) for (const mesh of l.rotor) mesh.instanceMatrix.needsUpdate = true;
    };
    const sphere = new T.Sphere(), frustum = new T.Frustum();
    let previous = 0;
    S.before = () => {
      const camera = S.cam;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const pixels = S.el.height / (2 * Math.tan(camera.fov * D2R / 2)), zoom = Math.max(1, Math.min(2, S.el.height / 1000));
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
        // How far the eye is from the nearest of its tower and its hub
        const e = camera.position, d = Math.hypot(e.x - t.g.x, e.y - t.g.y, Math.max(0, t.g.z - e.z, e.z - t.g.z - t.top)) / t.k;
        const on = levels[d < 230 * zoom ? 0 : radius > 55 || d < 650 ? 1 : 2];
        if (t.on !== on) { changed = true; t.on = on; }
      }
      if (!changed) return;
      for (const l of levels) { l.count = 0; l.sphere.makeEmpty(); }
      for (const t of farm) {
        const i = t.index = t.on.count++, set = part => { for (const mesh of t.on[part]) mesh.setMatrixAt(i, m); };
        m.compose(t.g, heading, scale.set(t.k, t.k, t.top - 2 * t.k)); set('tower');
        m.compose(t.g, facing.setFromAxisAngle(up, t.door), scale.setScalar(t.k)); set('foot');
        m.compose(p.set(t.g.x, t.g.y, t.g.z + t.top), heading, scale); set('nacelle');
        t.on.sphere.union(sphere.set(t.head, 88 * t.k)); // it holds every angle of the blades
      }
      for (const l of levels) for (const mesh of l.meshes) {
        mesh.count = l.count;
        mesh.visible = l.count > 0;
        if (!mesh.visible || mesh.userData.part === 'rotor') continue;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      }
      V.turn(V.last ?? 0.35);
      S.R.shadowMap.needsUpdate = true;
    };
  }

  /* ── Yards, houses, masts and fences ── */
  // A level platform of crushed rock with its banks run out to the ground, and the plant laid out on it
  const beds = [];
  function bed(q, l, w) {
    const a = (q.a || 0) * D2R, c = Math.cos(a), n = Math.sin(a), at = (x, y) => S.level(q.x + x * c - y * n, q.y + x * n + y * c), lv = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(p => at(p[0] * l / 2, p[1] * w / 2)), o = S.at(q.x, q.y);
    beds.push({ x: o.x, y: o.y, z: S.Z(Math.max(...lv)) + 0.15, l, w, a, ground: (x, y) => S.Z(at(x, y)) });
    return yard(P, [o.x, o.y, S.Z(Math.max(...lv)) + 0.15], q.a || 0);
  }
  function battery(q) {
    const l = q.l || 60, w = q.w || 40, put = bed(q, l, w), n = Math.max(1, Math.ceil((q.mwh || 200) / 4));
    enclose(P, put, l, w, { lights: l > 24 }); let k = 0;
    for (let y = -w / 2 + 6; y < w / 2 - 5 && k < n; y += 5.4) for (let x = -l / 2 + 6.5; x < l / 2 - 5 && k < n; x += 7.6, k++) put('bat6', x, y);
  }
  function things() {
    const d = app.d;
    d.items.forEach(q => {
      if (u.step < 2) return;
      const o = q.x == null ? null : S.at(q.x, q.y);
      if (q.k === 'sw') { const l = q.l || 50, w = q.w || 30; switching(P, bed(q, l, w), l, w); }
      if (q.k === 'bat') battery(q);
      if (q.k === 'inv') P.add('inverter', o.x, o.y, o.z, q.a || 0);
      if (q.k === 'tx') P.add('tx2', o.x, o.y, o.z, q.a || 0);
      if (q.k === 'mast') { const h = Math.round(q.h || 100), name = 'mast-' + h; P.define(name, () => mast(h)); P.add(name, o.x, o.y, o.z); }
      // A bay every 3 m, each standing on its own bit of ground
      if (q.k === 'fence' && FL.length(q.p.concat([q.p[0]])) < 12000) {
        const l = q.p.concat([q.p[0]]), pts = [];
        for (let i = 1; i < l.length; i++) { const n = Math.max(1, Math.round(FL.length([l[i - 1], l[i]]) / 3)); for (let k = i === 1 ? 0 : 1; k <= n; k++) pts.push(S.at(l[i - 1][0] + (l[i][0] - l[i - 1][0]) * k / n, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * k / n).toArray()); }
        fence(P, pts, { kind: 'fence-plain', shut: false });
      }
      if (q.k === 'mv') S.line(q.p, 2, CIRC.light[6], S.world, 1);
    });
    if (u.step !== 2 || !d.hub || d.items.some(q => q.k === 'sw' && Math.hypot(q.x - d.hub.x, q.y - d.hub.y) < 40)) return;
    if (S.slab) { const g = S.at(d.hub.x, d.hub.y), b = 150; S.world.add(new T.Mesh(box(g.x, g.y, g.z, b, b, 40), S.mat('mark', () => new T.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.7 })))); }
    else connection(P, bed(d.hub, 70, 46), 70, 46, d.grid.kv);
  }
  function pads(R) {
    if (u.step === 2 && !S.slab) {
      const list = R.pads.filter(p => p && p.level != null).map(p => { const c = S.at(p.cx, p.cy, p.level); return { x: c.x, y: c.y, z: c.z + 0.05, l: p.l, w: p.w, a: p.ang * D2R }; });
      if (list.length) { const m = new T.Mesh(apron(list), stone(S.L.stone)); m.receiveShadow = true; S.world.add(m); }
    }
    // From far off a pad is a speck: on the slab it is painted wider, dug side and built-up side
    if (u.step === 1 && S.slab) { const B = app.E.earth(), Q = { cut: [], fill: [] }; R.pads.forEach(p => { if (!p) return; const a = p.ang * D2R, nx = -Math.sin(a), ny = Math.cos(a), far = p.w * 0.35, s = B.depth(p.cx + nx * far, p.cy + ny * far) - B.depth(p.cx - nx * far, p.cy - ny * far); [1, -1].forEach(k => { const g = new T.PlaneGeometry(230, 90); g.translate(0, 45 * k, 0); g.rotateZ(a); const c = S.at(p.cx, p.cy, p.level); g.translate(c.x, c.y, c.z + 14); Q[s * k < 0 ? 'cut' : 'fill'].push(g); }); }); for (const k in Q) { const g = join(Q[k]); if (g) S.world.add(new T.Mesh(g, S.mat('p' + k, () => new T.MeshBasicMaterial({ color: S.L[k], toneMapped: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })))); } }
  }

  /* ── Keeping up with the design ── */
  V.build = () => {
    const G = app.data.ground(), R = app.E.R, B = u.step ? app.E.earth() : null;
    farm = null;
    S.before = null;
    S.visibleRotor = false;
    V.turn = null;
    S.empty(S.world); P.clear(); beds.length = 0;
    if (!G) { S.spin = null; return false; }
    S.shade = u.step === 1;
    const features = app.E.features().map(q => ({
      k: q.kind === 'line' ? 'power' : q.kind, r: q.g, line: !q.area,
    }));
    const roads = u.step && R ? R.roads.concat(R.hand || []).filter(r => r.st)
      .map(r => ({ st: r.st, w: r.w || app.d.road.w })) : [];
    const homes = V.houses = app.E.features().filter(q => q.kind === 'home').slice(0, 900).map(q => { const r = q.g[0]; return [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]; }).concat(app.d.items.filter(q => q.k === 'home').map(q => [q.x, q.y]));
    S.land({ G, features, homes, round: app.data.S.round, rings: app.d.rings, B, works: R ? R.works : [], roads }, !!B);
    things(); if (u.step && R) { pads(R); if (u.step === 2) turbines(); }
    if (beds.length) { const m = new T.Mesh(platform(beds), S.mat('bed' + S.L.stone, () => stone(S.L.stone, { edge: false, depthWrite: true, polygonOffset: false }))); m.castShadow = m.receiveShadow = true; S.world.add(m); }
    return true;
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
