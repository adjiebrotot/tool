/* The 3D model: the same primitives the drawings project, meshed with three.js and lit. three.js
   comes from its CDN the first time the 3D view (or a GLB file) is asked for; if it cannot load,
   the view says so and every drawing still works.

   The scene is z up, as the model is. Geometry is merged by material so a large yard stays quick
   to orbit; each merged mesh keeps which triangles belong to which owner, so a click still picks
   the breaker or the bay it lands on. The GLB file instead keeps one node per piece of
   equipment, named by its designation, and turns the model to the y-up glTF expects. */

import { movePrim } from './geo.js';
export { latMembers } from './geo.js';
import { T, Orbit, BGU, L2, SUN_DIR, loadThree, makeEnv, fanSet, MAT, THIN, FINE, CLOSE, FAR, NEAR, CELL, LOD, fineOf, NO_SHADOW, isNet, matOf, texture, primGeoms, insulatorFar, mergeAll, mergeKept, isRotor } from './mesh.js';
export { loadThree, fanSet } from './mesh.js';
import { layoutItem } from './layout.js';
import * as GR from './grips.js';
import * as OL from './outline.js';
import * as NET from './net.js';
import { gateTo } from './perimeter.js';
import { solidGeom } from './rolling.js';
import { walkGrid, canStand, floorAt, freeNear, clearTo, focusOf, mapPixels } from './walk.js';
import { DRIVE, ahead as heading, placeFor, parked, drive } from './drive.js';
import { createWalkHud } from './ui/walkhud.js';
import { DEFS, stateOf } from './library.js';
import { isTx, ratio, ratings } from './windings.js';
import { statusMap } from './status.js';
import { filterName } from './parts/harmonic-filter.js';
import { plateCtx, picSpec, drawPic, picPixels, picSurface, hash } from './plates.js';

/* The two ground planes with an opening over each dig (a slab marked dig: a trench whose covers are
   off), so what stands in it is seen. A plane is made again as a shape with holes, its texture in
   metres. The rock is opened only by a dig that is wholly inside the fence. */
const digKey = digs => digs.map(q => '|' + q.pg.map(p => p.map(v => v.toFixed(3)).join(' ')).join(',')).join('');
function openGround(st, digs, far, grass, yard, gmat) {
  const v2 = p => new T.Vector2(p[0], p[1]), f = st.f, box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const fence = st.poly ? st.fence : box(f, f, st.W - f, st.D - f), cx = st.W / 2, cy = st.D / 2;
  const inside = p => { let c = false; for (let i = 0, j = fence.length - 1; i < fence.length; j = i++) { const [xi, yi] = fence[i], [xj, yj] = fence[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
  const redo = (mesh, pg, holes, kind, tile, push) => {
    const sh = new T.Shape(pg.map(v2)), z = mesh.position.z;
    sh.holes = holes.map(q => new T.Path(q.pg.map(v2)));
    mesh.geometry.dispose(); mesh.material.map.dispose(); mesh.material.dispose();
    mesh.geometry = new T.ShapeGeometry(sh); mesh.material = gmat(kind, tile, 1, 1, push); mesh.position.set(0, 0, z);
  };
  redo(grass, box(cx - far / 2, cy - far / 2, cx + far / 2, cy + far / 2), digs, 'grass', 4, 6);
  redo(yard, fence, digs.filter(q => q.pg.every(inside)), 'gravel', 2.5, 3);
}

/* ---- The view ---- */
/* The moving parts of one piece (its prims with mv) in pose f, 0 closed and 1 open, as
   exportGLB({ plain, origin }) puts the piece in its file: y up, that point of the plan at 0, 0,
   each material its average colour. The component pages draw the rest from the GLB and swing
   these over it, a group a frame, so this is synchronous: three.js must be loaded (loadThree). */
const plainMats = {};
function plainMat(m) {
  if (!plainMats[m]) { const s = MAT[m] || MAT.alu; plainMats[m] = new T.MeshStandardMaterial({ color: new T.Color(s.c), roughness: s.r != null ? s.r : 0.6, metalness: s.m || 0 }); }
  return plainMats[m];
}
export function posedGroup(prims, f, opts = {}) {
  const by = {};
  for (const q of prims) if (q.mv) { const n = movePrim(q, q.mv, q.mv.at, f); (by[matOf(n)] = by[matOf(n)] || []).push(n); }
  const grp = new T.Group();
  grp.rotation.x = -Math.PI / 2;
  for (const m of Object.keys(by)) {
    const list = [];
    for (const q of by[m]) primGeoms(q, list);
    const g = mergeAll(list);
    if (!g) continue;
    if (opts.origin) g.translate(-opts.origin[0], -opts.origin[1], 0);
    grp.add(new T.Mesh(g, plainMat(m)));
  }
  return grp;
}
// The same for a piece's fans: a group in the file's frame, and turn(ms) to set how far they have gone
export function fanGroup(prims, opts = {}) {
  const F = fanSet(prims, plainMat, opts);
  F.group.rotation.x = -Math.PI / 2;
  return F;
}

/* print: a view that is never on the screen, made to take pictures for a report (report/shots.js): in
   daylight whatever the page's theme, with no pointer, keys or window to answer to. */
export function createView3d(app, host, msg, print = false) {
  let renderer = null, scene = null, camera = null, controls = null, model = null, hi = null, ground = null;
  let picks = [], built = '', ro = null, raf = 0, shown = false, sun = null, matCache = {}, lineMats = [], env = null, hemi = null;
  /* What a rebuild keeps from the last one. Every edit lays the design out afresh, but most of
     the model is as it was: each primitive's geometry is kept with the primitive (gCache: the
     layout hands out the same one until something changes it, keep.js), and each merged mesh by
     the primitives in it (mCache), so an edit builds only the pieces it changed and merges only
     the meshes they are in. A material with many pieces is several meshes, by owner. */
  let gCache = new WeakMap();
  const mCache = new Map();
  let siteKey = '';
  // A wire thinner than a texel of the shadow map casts a broken shadow (dashes on the ground),
  // so thin tubes go in a mesh of their own that casts none
  // What stands already, comes later or goes (status.js) keeps its shape and takes a tint of its own
  const TINT = { ex: { c: 0x9aa3ad, mix: 0.62 }, fu: { c: 0x5b8def, mix: 0.55, a: 0.38 }, rm: { c: 0xd0453a, mix: 0.6, a: 0.45 } };
  let stat = null;
  const tintOf = q => { const s = stat && q.o ? stat.get(q.o) : null; return s && s !== 'new' ? '~' + s : ''; };
  const keyOf = q => (q.pic ? picKey(q) : matOf(q)) + tintOf(q) + (q.k === 'tube' && q.r < 0.05 ? THIN : '');
  /* Signs and plates (plates.js): each picture is a material of its own, keyed by what it shows,
     so the same sign anywhere in the yard is one texture, and a rating plate its piece's own (the
     three phases of a piece share theirs). PICS holds each key's picture; picX the design they
     are read from. */
  const PICS = new Map();
  let picX = null, picK = new WeakMap();
  function picsFrom(a) { picX = plateCtx(a); picK = new WeakMap(); }
  function picKey(q) {
    let k = picK.get(q);
    if (k) return k;
    if (!picX) picsFrom(app);
    let s;
    try { s = picSpec(q, picX); } catch (e) { console.error(e); s = { k: q.pic, w: q.s[0], h: q.s[2] }; }
    k = 'pic:' + hash(JSON.stringify(s)).toString(36);
    if (!PICS.has(k)) PICS.set(k, s);
    picK.set(q, k);
    return k;
  }
  const isPic = m => m.startsWith('pic:');
  // Roofs off: the buildings open from above, to look at the switchgear and rooms inside
  let roofs = true;
  function setRoofs(on) { roofs = !!on; if (renderer) rebuild(true); }
  // Rolling sphere (rolling.js): over the model while the switch is on, the surface the sphere
  // cannot get under (a thin green tent over the yard, from the lowest switchyard's zone line up:
  // lower down it spreads round every pole and says nothing), each switchyard's zone line at its
  // height, and in red each stretch of busbar or conductor the sphere touches, a few with a ball
  // that shows through, to find them by. Never in a GLB: that is made from the scene's prims,
  // not from what the view adds.
  let rsOn = false, rsMats = null;
  function setRs(on) { rsOn = !!on; if (renderer) rebuild(true); }
  function rsColours() {
    if (!rsMats) return;
    const g = cssColor('--accent2', '#1F7F63');
    rsMats.canopy.color.copy(g); rsMats.zone.color.copy(g);
    rsMats.hit.color.copy(cssColor('--negative-em', '#C6382F')); rsMats.mark.color.copy(rsMats.hit.color);
  }
  function rsLayer() {
    const R = solidGeom(app.S, app.d), grp = new T.Group(), w = host.clientWidth || 1, hh = host.clientHeight || 1;
    rsFree();
    rsMats = {
      canopy: new T.MeshLambertMaterial({ transparent: true, opacity: 0.22, side: T.DoubleSide, depthWrite: false }),
      zone: new L2.Mat({ linewidth: 2, worldUnits: false, fog: true }),
      hit: new L2.Mat({ linewidth: 4, worldUnits: false, fog: true }),
      mark: new T.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthTest: false, depthWrite: false }),
    };
    for (const k of ['zone', 'hit']) { rsMats[k].resolution.set(w, hh); lineMats.push(rsMats[k]); }
    rsColours();
    // The surface from the lowest zone line up: each cell's two triangles cut at that height
    const sf = R.sf, L0 = R.zones.length ? Math.min(...R.zones.map(z => z.level)) : null;
    if (sf && L0 != null) {
      const { x0, y0, g, nx, ny, h } = sf, pos = [];
      const P = (i, j) => [x0 + i * g, y0 + j * g, h[j * nx + i]];
      const tri = (A, B, C) => {
        // (the part of the triangle at or over L0: none, the whole, or a piece cut on the level)
        const v = [A, B, C], out = [];
        for (let k = 0; k < 3; k++) {
          const p = v[k], q = v[(k + 1) % 3], pi = p[2] >= L0, qi = q[2] >= L0;
          if (pi) out.push(p);
          if (pi !== qi) { const t = (L0 - p[2]) / (q[2] - p[2]); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, L0]); }
        }
        for (let k = 1; k + 1 < out.length; k++) pos.push(...out[0], ...out[k], ...out[k + 1]);
      };
      for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
        const k = j * nx + i;
        if (Math.max(h[k], h[k + 1], h[k + nx], h[k + nx + 1]) < L0) continue;
        const a = P(i, j), b = P(i + 1, j), c = P(i, j + 1), e = P(i + 1, j + 1);
        tri(a, b, e); tri(a, e, c);
      }
      if (pos.length) {
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        geo.computeVertexNormals();
        const mesh = new T.Mesh(geo, rsMats.canopy);
        mesh.renderOrder = 2; mesh.raycast = () => {};
        grp.add(mesh);
      }
    }
    const lines = (pos, mat) => {
      if (!pos.length) return;
      const lg = new L2.Geo(); lg.setPositions(pos);
      const ls = new L2.Seg(lg, mat);
      ls.frustumCulled = false; ls.raycast = () => {}; ls.renderOrder = 3;
      grp.add(ls);
    };
    const zp = [], hp = [];
    for (const z of R.zones) for (const r of z.rings) for (let i = 0; i + 1 < r.length; i++) zp.push(r[i][0], r[i][1], z.level, r[i + 1][0], r[i + 1][1], z.level);
    for (const l of R.hits) for (let i = 0; i + 1 < l.length; i++) hp.push(...l[i], ...l[i + 1]);
    lines(zp, rsMats.zone);
    lines(hp, rsMats.hit);
    if (R.hits.length <= 12) for (const l of R.hits) {
      const m = l[Math.floor(l.length / 2)], ball = new T.Mesh(new T.SphereGeometry(0.9, 16, 12), rsMats.mark);
      ball.position.set(m[0], m[1], m[2]); ball.renderOrder = 4; ball.raycast = () => {};
      grp.add(ball);
    }
    return grp;
  }
  function rsFree() { if (rsMats) { rsMats.canopy.dispose(); rsMats.mark.dispose(); rsMats = null; } }

  function cssColor(name, fallback) {
    if (print) return new T.Color(fallback);
    const v = getComputedStyle(document.body).getPropertyValue(name).trim();
    try { return new T.Color(v || fallback); } catch (_) { return new T.Color(fallback); }
  }
  // A material as the view draws it; forExport leaves out what a GLB cannot carry
  function makeMat(name) {
    if (isPic(name)) return picMat(name);
    const [m, tint] = name.split('~'), s = MAT[m] || MAT.alu, tx = s.t ? texture(s.t) : null;
    const col = new T.Color(s.c);
    if (tx && tx.userData && tx.userData.mean) col.multiplyScalar(1 / tx.userData.mean);
    const clear = isNet(m);
    const M = new T.MeshStandardMaterial({
      color: col, roughness: s.r != null ? s.r : 0.6, metalness: s.m || 0, map: tx,
      transparent: clear, side: clear ? T.DoubleSide : T.FrontSide, depthWrite: !clear, alphaTest: clear ? 0.02 : 0,
    });
    const t = tint && TINT[tint];
    if (t) { M.color.lerp(new T.Color(t.c), t.mix); if (t.a) { M.transparent = true; M.opacity = t.a; M.depthWrite = false; } }
    // (named for what it is: a GLB's materials become a DXF's layers, which take no colon)
    M.name = s.k === 'np' ? 'rating_plate' : 'sign_' + s.k;
    return M;
  }
  function mat(m) { return matCache[m] || (matCache[m] = makeMat(m)); }
  // A sign's or a plate's material: its picture on a canvas of its own proportions
  function picMat(name) {
    const [k, tint] = name.split('~'), s = PICS.get(k) || { k: 'x', w: 0.1, h: 0.1 }, [W, H] = picPixels(s);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    try { drawPic(cv.getContext('2d'), s, W, H); } catch (e) { console.error(e); }
    const tx = new T.CanvasTexture(cv);
    tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8; tx.wrapS = tx.wrapT = T.ClampToEdgeWrapping;
    tx.userData.mimeType = 'image/jpeg';   // opaque, and the brushed grain packs far smaller than as PNG in a GLB
    const sf = picSurface(s), M = new T.MeshStandardMaterial({ color: 0xffffff, map: tx, roughness: sf.r, metalness: sf.m });
    const t = tint && TINT[tint];
    if (t) { M.color.lerp(new T.Color(t.c), t.mix); if (t.a) { M.transparent = true; M.opacity = t.a; M.depthWrite = false; } }
    M.name = name;
    return M;
  }

  /* Opened: three.js loaded and the model built, with a card over the canvas that says so and how far
     it is. The canvas goes in, or the card off it, once the first picture is drawn. A model already
     built comes back at once, with what changed since. */
  let warming = false, opening = 0;
  function saying(text) {
    msg.hidden = false;
    msg.innerHTML = '<div class="sdb-load" role="status"><span class="sdb-load-t"></span><span class="sdb-load-bar"><i></i></span></div>';
    msg.querySelector('.sdb-load-t').textContent = text;
    const bar = msg.querySelector('i');
    return f => { bar.style.transform = 'scaleX(' + Math.min(1, f).toFixed(3) + ')'; };
  }
  // (being left for a view still to be drawn: no more pictures of the model meanwhile, app.js openView)
  let leaving = false;
  async function show() {
    shown = true; leaving = false;
    host.hidden = false;
    const mine = ++opening, here = () => shown && mine === opening;
    if (!T) {
      saying('Loading the 3D view')(0.03);
      try { await loadThree(); }
      catch (e) {
        if (here()) msg.innerHTML = '<div>The 3D view needs three.js from the jsDelivr CDN, which did not load. Everything else still works.</div>';
        return false;
      }
      if (!here()) return false;
    }
    if (!renderer || unbuilt() > 1500) {
      const say = saying('Building the 3D model');
      warming = true;
      try {
        say(0.03); await breathe();
        if (!here()) return false;
        if (!renderer) { init(); await breathe(); }
        while (here() && !await warm(say));
        if (!here()) return false;
        warming = false;
        resize(); rebuild(); say(0.98);
        // (the card stays until there is a picture under it)
        try { await renderer.compileAsync(scene, camera); } catch (e) { /* made as it is first drawn */ }
        if (!here()) return false;
        draw();
      } finally { if (mine === opening) warming = false; }
    } else {
      msg.hidden = true;
      // (not where its pieces are made ready: the picture of before would show for a frame)
      if (built !== app.rev && aheadOf !== app.S) { await breathe(); if (!here()) return false; }
      resize(); rebuild();
    }
    if (!renderer.domElement.parentNode) host.appendChild(renderer.domElement);
    msg.hidden = true;
    if (walking) walkLoop();
    return true;
  }
  function hide() { shown = false; leaving = false; host.hidden = true; msg.hidden = true; keys.clear(); }

  function init() {
    renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;   // the sun and the model only change on a rebuild
    renderer.toneMapping = T.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.domElement.setAttribute('aria-label', 'The 3D model');
    renderer.domElement.tabIndex = 0;
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(38, 1, 0.3, 6000);
    camera.up.set(0, 0, 1);
    controls = new Orbit(camera, renderer.domElement);
    controls.enableDamping = false;
    controls.screenSpacePanning = false;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = 0.5;
    controls.addEventListener('change', () => { fanSlow = 0; requestRender(); });
    // A drag or a wheel that moves the eye leaves the ready view it was in (walking, it only turns round the figure)
    let camAt = null;
    controls.addEventListener('start', () => { camAt = [camera.position.clone(), controls.target.clone()]; });
    controls.addEventListener('end', () => {
      if (camAt && !walking && (camAt[0].distanceToSquared(camera.position) > 1e-6 || camAt[1].distanceToSquared(controls.target) > 1e-6)) setCam('');
      camAt = null;
    });
    if (!print) walkKeys();
    // Changing the drawing buffer on each wheel event stalls rendering and
    // shows a softer image. Keep its resolution stable throughout navigation.
    env = makeEnv(renderer);
    scene.environment = env;
    scene.environmentIntensity = 0.75;
    hemi = new T.HemisphereLight(0xdfe9ff, 0x6a675c, 0.35);
    scene.add(hemi);
    sun = new T.DirectionalLight(0xfff3e0, 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.04;
    sun.shadow.radius = 2.5;
    scene.add(sun); scene.add(sun.target);
    if (print) return;
    ro = new ResizeObserver(resize); ro.observe(host);
    window.addEventListener('resize', resize);   // includes display-density changes
    // A click (no drag) picks; in a walk the view is for looking, and nothing is picked or operated from it
    let down = null;
    renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    renderer.domElement.addEventListener('pointerup', e => {
      if (walking || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4 || e.button !== 0) return;
      app.select(pick(e.clientX, e.clientY, true));
    });
    // A double-click on a breaker, disconnector or earthing switch operates it, slowly
    renderer.domElement.addEventListener('dblclick', e => { const o = !walking && pick(e.clientX, e.clientY); if (o) operate(o); });
    new MutationObserver(() => { if (shown) { theme(); requestRender(); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  function theme() {
    const bg = cssColor('--bg', print ? '#dce8f6' : '#f0f4ff'), dark = !print && !document.body.classList.contains('light');
    scene.background = bg;
    if (scene.fog) scene.fog.color.copy(bg);
    // Night is the same yard under a dimmer sky, not a different place
    scene.environmentIntensity = dark ? 0.5 : 0.75;
    if (sun) sun.intensity = dark ? 1.9 : 2.6;
    if (ground) {
      ground.grass.material.color.set(dark ? 0x6f7a69 : 0xcfd6c4);
      if (print) { ground.grass.material.color.set(0x9db083); if (ground.grass.material.map) { ground.grass.material.map.dispose(); ground.grass.material.map = null; ground.grass.material.needsUpdate = true; } }   // (plain, so what is printed on it reads)
      ground.yard.material.color.set(0xb0aa9c).multiplyScalar(dark ? 1.5 : 2.5);   // the rock texture averages mid grey
    }
    rsColours();
    if (walking && WG) drawMap();
  }
  function resize() {
    if (!renderer || !shown) return;
    const w = host.clientWidth || 1, hh = host.clientHeight || 1;
    const ratio = print ? 2 : Math.min(window.devicePixelRatio || 1, 2);
    const canvas = renderer.domElement;
    if (renderer.getPixelRatio() !== ratio || canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(hh * ratio)) {
      renderer.setDrawingBufferSize(w, hh, ratio);
    }
    for (const lm of lineMats) lm.resolution.set(w, hh);
    if (dims) dims.grp.traverse(o => { if (o.material && o.material.resolution) o.material.resolution.set(w, hh); });
    camera.aspect = w / hh; camera.updateProjectionMatrix();
    if (walking) hudFrame();
    requestRender();
  }
  // Show the near or the far of each square of the yard, by how far off it is (further on a finer screen)
  function nearFar() {
    if (!model) return;
    const D = NEAR * Math.min(2, Math.max(1, renderer.domElement.height / 1000)) + CELL * 0.71;
    for (const o of model.children) if (o.userData.lod) { const near = camera.position.distanceTo(o.userData.at) < D; o.visible = o.userData.lod === 'far' ? !near : near; }
  }
  function draw() { nearPlane(); nearFar(); syncMarks(); turnFans(); renderer.render(scene, camera); placeGrips(); if (dims) placeDims(); fanNext(); }
  // (while walking, the walk's own frame draws: it is only told something changed)
  function requestRender() { if (walkRaf) { walkDirty = true; return; } if (raf) return; raf = requestAnimationFrame(() => { raf = 0; if (renderer && shown && !leaving) draw(); }); }

  /* The fans turn for as long as one is in view and near enough to see its blades. The rest of the
     view is drawn only when something changes; while a fan turns it is drawn about 30 times a
     second, and not at all with the 3D view shut, the tab hidden, no fan in sight, or a reader
     whose system asks for less motion (they stand still then). On a computer that takes longer
     than SLOW to draw the yard they turn only while the view is moving, so they never hold up
     the page. */
  const FAN_FRAME = 30, FAN_PX = 5, SLOW = 90, SLOW_MAX = 8;
  const calm = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  if (calm && calm.addEventListener) calm.addEventListener('change', requestRender);
  let fans = null, fanRaf = 0, fanAt = 0, fanMs = 0, fanLast = 0, fanSlow = 0;
  function setFans() {
    if (fans) { if (fans.group.parent) fans.group.parent.remove(fans.group); fans.dispose(); fans = null; }
    picks = picks.filter(p => !p.fans);
    const list = app.S.prims.filter(q => isRotor(q) && (roofs || !q.lid)).map(q => { const t = tintOf(q); return t ? { ...q, m: q.m + t } : q; });
    if (!list.length) return;
    fans = fanSet(list, mat);
    fans.turn(fanMs);
    for (const e of fans.sets) picks.push({ mesh: e.mesh, fans: e.at });
    model.add(fans.group);
  }
  const still = () => print || !!(calm && calm.matches);
  function turnFans() {
    if (!fans || still()) return;
    const now = performance.now();
    // (time stands still for them while nothing is drawn, so they go on from where they stopped)
    fanMs += Math.min(100, Math.max(0, now - fanLast)); fanLast = now;
    fans.turn(fanMs);
  }
  const fanF = { m: null, f: null, s: null };
  function fanSeen() {
    if (!fanF.f) { fanF.f = new T.Frustum(); fanF.m = new T.Matrix4(); fanF.s = new T.Sphere(); }
    fanF.f.setFromProjectionMatrix(fanF.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const k = (host.clientHeight || 1) / (2 * Math.tan(camera.fov * Math.PI / 360));   // pixels a metre at a metre
    for (const e of fans.sets) for (const f of e.at) {
      if (f.r * k / Math.max(0.1, camera.position.distanceTo(f.c)) < FAN_PX) continue;
      fanF.s.center.copy(f.c); fanF.s.radius = f.r;
      if (fanF.f.intersectsSphere(fanF.s)) return true;
    }
    return false;
  }
  // After a drawing: book the next turn of the fans, if there is one to make
  function fanNext() {
    if (fanRaf || walkRaf || walking || !fans || still() || fanSlow > SLOW_MAX || !fanSeen()) return;
    fanAt = performance.now();
    fanRaf = requestAnimationFrame(fanFrame);
  }
  function fanFrame(now) {
    fanRaf = 0;
    if (!shown || leaving || !renderer || walking || !fans) return;
    if (now - fanAt < FAN_FRAME) { fanRaf = requestAnimationFrame(fanFrame); return; }
    fanSlow = now - fanAt > SLOW ? fanSlow + 1 : 0;
    if (!raf) draw();     // (a drawing already booked turns them itself)
  }
  // The near plane moves out as the eye moves away: depth precision falls with the square of the
  // distance over the near plane, and a fixed 0.3 m left the ground flickering from far off
  function nearPlane() {
    const n = Math.min(3, Math.max(0.1, camera.position.distanceTo(controls.target) / 400));
    if (Math.abs(n - camera.near) > 0.01) { camera.near = n; camera.updateProjectionMatrix(); }
  }

  /* The scene's primitives by the material they are drawn in. The gates' leaves are drawn on
     their own (drawLeaves), to swing open on a walk. */
  // Into the list of its material (keyOf), and of how near it is drawn from
  function bin(byMat, q) {
    const k = keyOf(q);
    if (q.k === 'ins') { (byMat[k + CLOSE] ||= []).push(q); (byMat[k + FAR] ||= []).push(q); }
    else (byMat[fineOf(q) ? k + FINE : k] ||= []).push(q);
  }
  const cellOf = q => { const p = q.c || q.p || q.pts[0]; return Math.floor(p[0] / CELL) + '_' + Math.floor(p[1] / CELL); };
  function sorted() {
    const byMat = {}, sm = statusMap(app.d);
    stat = sm.any ? sm : null;
    picsFrom(app);
    leafPrims = [];
    for (const q of app.S.prims) if (!q.planOnly && !q.only2d && !isRotor(q) && !swinging(q) && (roofs || !q.lid)) { if (q.leaf != null) leafPrims.push(q); else bin(byMat, q); }
    return byMat;
  }
  // Each mesh to make, [its key, its primitives]: a solid material with many of them in a few, by owner
  const ownN = new Map();
  function partsOf(byMat) {
    const out = [];
    for (const key of Object.keys(byMat)) {
      if (LOD.test(key)) {
        const by = new Map();
        for (const q of byMat[key]) { const c = cellOf(q); if (!by.has(c)) by.set(c, []); by.get(c).push(q); }
        for (const [c, l] of by) out.push([key + '#c' + c, l]);
        continue;
      }
      const all = byMat[key], n = isPic(key) || isNet(key) || /~(fu|rm)/.test(key) || all.length < 800 ? 1 : all.length < 3000 ? 4 : 8;
      if (n === 1) { out.push([key, all]); continue; }
      const by = Array.from({ length: n }, () => []);
      for (const q of all) { const o = q.o || ''; let h = ownN.get(o); if (h === undefined) ownN.set(o, h = Math.abs(hash(o))); by[h % n].push(q); }
      by.forEach((l, i) => { if (l.length) out.push([key + '#' + n + '.' + i, l]); });
    }
    return out;
  }
  function geomsOf(q) {
    let l = gCache.get(q);
    if (!l) {
      l = [];
      primGeoms(q, l);
      l = l.filter(Boolean);
      if (!q.pic && !MAT[matOf(q)]?.t) for (const g of l) g.deleteAttribute('uv');
      gCache.set(q, l);
    }
    return l;
  }
  const farCache = new WeakMap();
  function farOf(q) {
    let l = farCache.get(q);
    if (!l) { l = [insulatorFar(q)]; l[0].deleteAttribute('uv'); farCache.set(q, l); }
    return l;
  }
  const geomsIn = part => part.split('#')[0].endsWith(FAR) ? farOf : geomsOf;
  // The material a mesh's key names, without what else the key says
  const plainKey = key => key.replace(LOD, '').replace(THIN, '');
  const sameSig = (a, b) => a.length === b.length && b.every((l, i) => a[i] === l);
  // The pieces of a mesh in one, with how many triangles are whose
  function merged(m, items, sig) {
    const geoms = [], cum = [];
    let triangles = 0;
    for (let i = 0; i < items.length; i++) {
      for (const g of sig[i]) {
        geoms.push(g);
        triangles += (g.index || g.attributes.position).count / 3;
      }
      if (sig[i].length) cum.push([triangles, items[i].o, items[i].ru]);
    }
    return { sig, g: mergeKept(geoms, isPic(m) || MAT[m.split('~')[0]]?.t), cum };
  }
  /* What the model will need for the scene S, made a step at a time before it is asked for (app.js
     app.soon and catchUp): the pieces' geometry, and the meshes they alter. rebuild() finds it. */
  const ahead = new Map();
  let aheadOf = null;   // the scene they are made ready for, once they all are
  function prepare(S) {
    if (S && aheadOf === S) return null;   // (made ready while the page was idle)
    for (const w of ahead.values()) if (w.g) w.g.dispose();
    ahead.clear();
    aheadOf = null;
    return S && renderer && !warming ? preparing(S) : null;
  }
  function* preparing(S) {
    const byMat = {};
    let at = performance.now();
    const late = () => performance.now() - at > 25;
    for (const q of S.prims) if (!q.planOnly && !q.only2d && !q.pic && q.leaf == null && !isRotor(q) && !swinging(q) && (roofs || !q.lid)) {
      geomsOf(q);
      if (q.k === 'ins') farOf(q);
      bin(byMat, q);
      if (late()) { yield; at = performance.now(); }
    }
    for (const [part, items] of partsOf(byMat)) {
      const sig = items.map(geomsIn(part)), old = mCache.get(part);
      if (!(old && sameSig(old.sig, sig))) ahead.set(part, merged(plainKey(part.split('#')[0]), items, sig));
      if (late()) { yield; at = performance.now(); }
    }
    aheadOf = S;
  }
  // A mesh of the model, the one kept if its pieces are as they were: { sig, mesh, pick }, or null for nothing
  function meshOf(part, items) {
    const [key, cell] = part.split('#'), m = plainKey(key), lod = (key.match(LOD) || [])[1];
    const sig = items.map(geomsIn(part)), old = mCache.get(part);
    if (old && sameSig(old.sig, sig)) return old;
    if (old) { old.mesh.geometry.dispose(); mCache.delete(part); }
    const w = ahead.get(part), { g, cum } = w && sameSig(w.sig, sig) ? w : merged(m, items, sig);
    ahead.delete(part);
    if (!g) return null;
    const mesh = new T.Mesh(g, mat(m));
    mesh.castShadow = !NO_SHADOW.has(m) && !key.includes(THIN) && lod !== 'fine' && !/~(fu|rm)/.test(m) && !isPic(m);
    mesh.receiveShadow = !isNet(m);
    if (isNet(m)) mesh.renderOrder = 1;
    mesh.userData.cached = true;
    if (lod) { const [i, j] = cell.slice(1).split('_').map(Number); Object.assign(mesh.userData, { lod, at: new T.Vector3((i + 0.5) * CELL, (j + 0.5) * CELL, 4) }); }
    // Cumulative triangle counts to owners, for picking
    const e = { sig, mesh, pick: { mesh, cum }, live: built };
    mCache.set(part, e);
    return e;
  }
  /* The first build, a few hundredths of a second at a time so the page stays live and can show how
     far it is: every piece's geometry, then the meshes and their surfaces, all kept, so rebuild()
     only has to put them together. False where the design changed or the view was left meanwhile. */
  const breathe = () => new Promise(r => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 120); });
  async function warm(say) {
    const S = app.S, SLICE = 30, parts = partsOf(sorted()), n = parts.reduce((k, p) => k + p[1].length, 0);
    let at = performance.now(), done = 0;
    const pause = async f => { if (performance.now() - at < SLICE) return true; say(f); await breathe(); at = performance.now(); return shown && app.S === S; };
    for (const [key, items] of parts) { const of = geomsIn(key); for (const q of items) { of(q); if (!(++done % 40) && !await pause(done / n * 0.75)) return false; } }
    for (let i = 0; i < parts.length; i++) { meshOf(...parts[i]); if (!await pause(0.75 + 0.2 * (i + 1) / parts.length)) return false; }
    say(0.95);
    await breathe();
    return shown && app.S === S;
  }
  const unbuilt = () => { let n = 0; for (const q of app.S.prims) if (!q.planOnly && !q.only2d && !gCache.has(q)) n++; return n; };
  /* Build the model from the scene the drawings use */
  function rebuild(force) {
    if (!renderer || warming) return;   // (still being built: show() takes the design as it stands then)
    const key = app.rev;
    if (!force && key === built) { highlight(); return; }
    const first = !built;
    built = key;
    if (model) { scene.remove(model); model.traverse(o => { if (o.geometry && !(o.userData && o.userData.cached)) o.geometry.dispose(); }); }
    const digs = app.S.prims.filter(q => q.dig);   // openings in the ground (a trench with covers off)
    const st = app.S.site, sk = [st.W, st.D, st.f].join(',') + (st.poly ? ';' + st.fence.map(p => p.join(' ')).join(',') : '') + digKey(digs);
    if (ground && sk !== siteKey) { scene.remove(ground.g); ground.grass.geometry.dispose(); ground.yard.geometry.dispose(); if (ground.grass.material.map) ground.grass.material.map.dispose(); ground.yard.material.map.dispose(); ground.grass.material.dispose(); ground.yard.material.dispose(); }
    for (const lm of lineMats) lm.dispose();
    lineMats = [];
    model = new T.Group();
    picks = [];
    const byMat = sorted();
    setFans();
    let changed = false;
    for (const [key, items] of partsOf(byMat)) {
      const old = mCache.get(key), e = meshOf(key, items);
      if ((e || undefined) !== old) changed = true;
      if (!e) continue;
      model.add(e.mesh); picks.push(e.pick); e.live = built;
    }
    // What this build did not use goes: a material with nothing in it now, a piece no longer drawn
    for (const [key, e] of mCache) if (e.live !== built) { e.mesh.geometry.dispose(); mCache.delete(key); changed = true; }
    // (and a sign or plate no longer shown, its texture with it)
    const keep = new Set([...mCache.keys()].map(k => k.split('#')[0].split('~')[0]));
    for (const q of leafPrims) if (q.pic) keep.add(picKey(q));
    for (const k of Object.keys(matCache)) if (isPic(k) && !keep.has(k.split('~')[0])) { const M = matCache[k]; if (M.map) M.map.dispose(); M.dispose(); delete matCache[k]; }
    for (const k of PICS.keys()) if (!keep.has(k)) PICS.delete(k);
    // Conductors and earthwires also as lines a few pixels wide, so they stay seen when the
    // tube is thinner than a pixel; where the tube is wider it hides the line
    const LW = { cond: [0xc4c9ce, 1.6], steelw: [0x5a6066, 1.2] };
    for (const m of Object.keys(LW)) {
      const pos = [];
      for (const q of app.S.prims) if (q.k === 'tube' && q.m === m && !q.planOnly && !q.only2d) for (let i = 0; i + 1 < q.pts.length; i++) pos.push(...q.pts[i], ...q.pts[i + 1]);
      if (!pos.length) continue;
      const lg = new L2.Geo(); lg.setPositions(pos);
      const lm = new L2.Mat({ color: LW[m][0], linewidth: LW[m][1], worldUnits: false, fog: true });
      lm.resolution.set(host.clientWidth || 1, host.clientHeight || 1);
      lineMats.push(lm);
      const ls = new L2.Seg(lg, lm);
      ls.frustumCulled = false; ls.raycast = () => {};
      model.add(ls);
    }
    if (rsOn) { try { model.add(rsLayer()); } catch (e) { console.error(e); } }
    else rsFree();
    drawLeaves(!gateMoves.size);
    scene.add(model);
    // Ground: grass to the horizon, crushed rock inside the fence
    if (sk !== siteKey) {
      siteKey = sk;
      changed = true;
      const rr = Math.hypot(st.W, st.D) / 2, far = Math.max(600, rr * 16);
      const gg = new T.Group();
      // The two ground planes and everything laid flat on them (roads, trenches, slabs) sit
      // centimetres apart, too close for the depth buffer from a few hundred metres away: the
      // planes are pushed back in depth, the grass furthest, so what lies on them always wins
      const gmat = (kind, tile, w, d, push) => { const t = texture(kind).clone(); t.needsUpdate = true; t.repeat.set(w / tile, d / tile); return new T.MeshStandardMaterial({ map: t, roughness: 1, polygonOffset: true, polygonOffsetFactor: push, polygonOffsetUnits: push * 2 }); };
      const grass = new T.Mesh(new T.PlaneGeometry(far, far), gmat('grass', 4, far, far, 6));
      grass.position.set(st.W / 2, st.D / 2, -0.06); grass.receiveShadow = true;
      const fw = st.W - 2 * st.f, fd = st.D - 2 * st.f;
      let yard;
      if (st.poly) {
        // A fence of any shape: the rock laid to its outline, the texture in metres (the shape's own x and y)
        const sh = new T.Shape(st.fence.map(p => new T.Vector2(p[0], p[1])));
        yard = new T.Mesh(new T.ShapeGeometry(sh), gmat('gravel', 2.5, 1, 1, 3));
        yard.position.set(0, 0, -0.01);
      } else {
        yard = new T.Mesh(new T.PlaneGeometry(Math.max(1, fw), Math.max(1, fd)), gmat('gravel', 2.5, Math.max(1, fw), Math.max(1, fd), 3));
        yard.position.set(st.W / 2, st.D / 2, -0.01);
      }
      yard.receiveShadow = true;
      if (digs.length) openGround(st, digs, far, grass, yard, gmat);
      scene.fog = new T.Fog(0xffffff, rr * 3, rr * 9);
      gg.add(grass); gg.add(yard);
      scene.add(gg);
      ground = { g: gg, grass, yard };
    }
    theme();
    // The sun over the site, shadows covering it
    const R = Math.max(st.W, st.D) * 0.75 + 20;
    sun.position.set(st.W / 2 + SUN_DIR.x * R * 1.5, st.D / 2 + SUN_DIR.y * R * 1.5, SUN_DIR.z * R * 1.5);
    sun.target.position.set(st.W / 2, st.D / 2, 0);
    const sc = sun.shadow.camera; sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 1; sc.far = R * 5; sc.updateProjectionMatrix();
    // The shadows are drawn again only when something that casts one changed
    if (changed || first) renderer.shadowMap.needsUpdate = true;
    if (first) fit();
    highlight();
    requestRender();
  }
  function fit() {
    if (!camera) return;
    stopWalk();
    setCam('iso');
    const st = app.S.site, f = Math.max(0, +app.d.site.fence || 0);
    let x0 = f, y0 = f, x1 = Math.max(f + 1, st.W - f), y1 = Math.max(f + 1, st.D - f);
    if (st.poly) { const xs = st.fence.map(p => p[0]), ys = st.fence.map(p => p[1]); x0 = Math.min(...xs); x1 = Math.max(...xs); y0 = Math.min(...ys); y1 = Math.max(...ys); }
    // The free part of the canvas, between the panels, in screen units (-1 to 1)
    const w = host.clientWidth || 1, hh = host.clientHeight || 1;
    const ins = app.insets ? app.insets(host) : { l: 0, r: 0, t: 0, b: 0 };
    let fl = -1 + 2 * ins.l / w, fr = 1 - 2 * ins.r / w, fb = -1 + 2 * ins.b / hh, ft = 1 - 2 * ins.t / hh;
    if (fr - fl < 0.5) { fl = -1; fr = 1; }
    if (ft - fb < 0.5) { fb = -1; ft = 1; }
    // Look from the south-west at the fenced yard (and the tops of gantries and masts)
    const pts = [];
    for (const z of [0, 12]) for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) pts.push([x, y, z]);
    aim(pts, [-0.55, -0.95, 0.62], [fl, fr, fb, ft]);
  }
  /* The eye placed along `from` (a direction out of the middle of pts), then moved in and across until
     the points fill most of the free area [left, right, bottom, top] (-1 to 1): each pass scales the
     distance by the room left and slides the view so they sit in the middle of that area. */
  function aim(at, from, [fl, fr, fb, ft]) {
    const st = app.S.site, fcx = (fl + fr) / 2, fcy = (fb + ft) / 2, r = Math.hypot(st.W, st.D) / 2;
    const dir = new T.Vector3(...from).normalize(), pts = at.map(p => new T.Vector3(...p)), mid = i => (Math.min(...at.map(p => p[i])) + Math.max(...at.map(p => p[i]))) / 2;
    const tgt = new T.Vector3(mid(0), mid(1), 2);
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
  /* Put the eye at `from` looking at `target` (metres, z up). The audit harness uses it; it leaves the ready views. */
  function look(target, from) {
    if (!camera) return;
    stopWalk();
    setCam('');
    place(target, from);
  }
  function place(target, from) {
    controls.target.set(target[0], target[1], target[2]);
    camera.position.set(from[0], from[1], from[2]);
    camera.lookAt(controls.target);
    controls.update();
    requestRender();
  }
  /* Ready views of the yard: 'iso' (the opening view), 'plan' (from above), 'south', 'east',
     'north', 'west' (low, along each side), 'walk' (the figure where the eye was looking; asked
     for again while walking, it ends the walk and leaves the eye where it is). */
  function preset(name) {
    if (!camera) return;
    const st = app.S.site, cx = st.W / 2, cy = st.D / 2, r = Math.hypot(st.W, st.D) / 2;
    const side = { south: [0, -1], north: [0, 1], east: [1, 0], west: [-1, 0] }[name];
    if (name === 'iso') { fit(); return; }
    if (name === 'walk') { if (walking) { stopWalk(); setCam(''); } else startWalk(); return; }
    stopWalk();
    if (name === 'plan') place([cx, cy, 0], [cx, cy - 0.01 * r, r * 2.2]);
    else if (side) place([cx, cy, 4], [cx + side[0] * r * 1.8, cy + side[1] * r * 1.8, r * 0.35]);
    else return;
    setCam(name);
  }
  // Which ready view the eye is in ('' once the reader has moved it), for the Look buttons
  let camName = '', onCam = null;
  function setCam(n) { if (n === camName) return; camName = n; if (onCam) onCam(n); }

  /* ---- Walk: a figure in a blue safety helmet walks the yard, the eye a few metres behind ----
     W A S D (or the arrows) walk the way the camera looks, Shift runs, a drag turns
     the view round the figure and the wheel brings the eye nearer or further. On a touch screen
     a pad walks it. Walk starts where the eye was looking (the point it orbited), the eye flying
     down to it. The figure keeps to what it can stand on (walk.js): it steps onto a kerb, a
     plinth or a trench cover, walks through a doorway, stops at a wall, a fence, a support or a
     closed gate, and the eye stops in front of a wall rather than look through it.
     Walking up to a piece of equipment names it on a card with what it is, its voltage, its
     state and size: E opens or closes a breaker, disconnector or earthing switch, or a
     gate; M draws its size in the model. A click on the model selects nothing, and no handles
     show.
     The strip over the card (or V) puts the reader in a car, a truck or a container truck instead
     (ride), on the nearest road with room for it: the same keys drive it (drive.js), the eye turns
     with it, and back on foot the person steps out beside the cab. Each figure is a small model of
     its own (figures.js, models/) loaded the first time it is asked for, one in the scene at a time. */
  let walker = null, walking = false, walkRaf = 0, walkT = 0;
  let kind = 'man', V = null, riding = 0;   // which figure; a vehicle's place and motion (drive.js); the latest change asked for
  let WG = null;                       // the walk grid (walk.js), made when Walk starts and again when the design changes
  let wz = 0, wvz = 0;                 // the figure's feet height and its upward speed (it falls off a step)
  let wantDist = Math.hypot(4.2, 1.05), camD = wantDist;   // how far behind the figure the eye wants to be, and is
  const dists = {};                    // the same for the other figures, as the wheel left them
  let turned = 0;                      // when a drag last turned the view (Infinity while it does)
  let fly = null;                      // the eye's flight down to the figure as Walk starts, or to another
  let walkDirty = false, lastDraw = 0, frameT = 0, focusT = 0;
  let focus = null, glowMesh = null, dims = null, dimsOn = false, hud = null, mapKey = '';
  const keys = new Set();
  const WALK_KEYS = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
  const ACT_KEYS = { KeyE: 'operate', KeyM: 'dims', KeyV: 'next', Escape: 'back' };
  const WALK_SPEED = 1.45, RUN_SPEED = 3.9;   // m/s, near what the clips step at
  const EYE = 1.45, GRAV = 9.81;              // m above the feet the eye orbits; m/s² down
  const REACH = 8;                            // m: how far ahead of its bumper a vehicle faces something (a gate in time to open it)
  function walkKeys() {
    const typing = t => t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    // Caught before the page's own keys, so the arrows walk rather than nudge the selection and
    // Escape steps back out of the walk rather than only clear the selection
    window.addEventListener('keydown', e => {
      if (!walking || !shown || typing(e.target)) return;
      // (the keys that change a selection rest: one made from Checks is only looked at)
      const mod = e.ctrlKey || e.metaKey;
      if (e.code === 'Delete' || e.code === 'Backspace' || (mod ? e.code === 'KeyD' : e.code === 'KeyR')) { e.preventDefault(); e.stopPropagation(); return; }
      if (mod || e.altKey) return;
      if (e.shiftKey) keys.add('run');
      const k = WALK_KEYS[e.code], a = ACT_KEYS[e.code];
      if (!k && !a) return;
      e.preventDefault(); e.stopPropagation();
      if (k) { keys.add(k); return; }
      if (e.repeat) return;
      if (a === 'back') back();
      else if (a === 'next') { const k = FIGURES; ride(k[(k.indexOf(hud ? hud.who() : kind) + 1) % k.length]); }
      else walkAct(a);
    }, true);
    window.addEventListener('keyup', e => {
      if (e.key === 'Shift') keys.delete('run');
      const k = WALK_KEYS[e.code];
      if (k) keys.delete(k);
    }, true);
    window.addEventListener('blur', () => keys.clear());
    // The wheel sets how far behind the eye is (the orbit's own zoom is off while walking)
    renderer.domElement.addEventListener('wheel', e => {
      if (!walking) return;
      e.preventDefault();
      const D = DRIVE[kind];
      wantDist = Math.max(D ? D.eye.near : 1.5, Math.min(D ? 60 : 30, wantDist * Math.pow(1.0015, e.deltaY)));
      walkDirty = true;
    }, { passive: false });
    // A drag that turns the view: a vehicle's eye leaves it there a while before it comes back behind
    controls.addEventListener('start', () => { turned = Infinity; });
    controls.addEventListener('end', () => { turned = performance.now(); });
  }
  // A figure ready to draw: its model fetched and its materials compiled off the frame, so nothing stalls as it comes in
  const FIGURES = ['man', 'car', 'truck', 'ctruck'], CALLED = { man: 'person', car: 'car', truck: 'truck', ctruck: 'container truck' };
  async function figure(k) {
    const f = await (await import('./figures.js')).loadFigure(T, k);
    if (!f.ready) { try { await renderer.compileAsync(f.root, camera, scene); } catch (e) { /* made as it is first drawn */ } f.ready = true; }
    return f;
  }
  // The yard's roads, for a vehicle to stand on
  const roadsOf = S => Object.values(S.items || {}).filter(R => R.item.type === 'road' && R.P && R.P.L > 0).map(R => ({ x: +R.item.x, y: +R.item.y, hl: R.P.L / 2, yaw: R.yaw || 0 }));
  /* Go on as another figure: into a vehicle on the nearest road with room for it, or out of it on foot */
  async function ride(k) {
    if (!walking || !walker || fly && !walker.root.parent || !FIGURES.includes(k) || k === (hud ? hud.who() : kind)) return;
    const my = ++riding;
    if (hud) hud.figure(k);
    if (k === kind) return;
    let f;
    try { f = await figure(k); }
    catch (e) { console.warn('[Substation Designer] figure:', e); if (walking && my === riding) { hud.figure(kind); app.toast('The ' + CALLED[k] + ' did not load. Check the connection and pick it again.', 'warn'); } return; }
    if (!walking || my !== riding || !WG) return;
    const at = walker.root.position, yaw = V ? V.yaw : walker.yaw, D = DRIVE[k];
    let q;
    if (D) q = placeFor(WG, D, at.x, at.y, yaw, roadsOf(app.S));
    else {
      // Out by the driver's door, facing the way it faces
      const O = DRIVE[kind], [hx, hy] = heading(yaw), p = freeNear(WG, at.x + hx * O.L - hy * (O.w + 0.7), at.y + hy * O.L + hx * (O.w + 0.7), 30);
      q = p && [p[0], p[1], yaw, p[2]];
    }
    if (!q) { hud.figure(kind); app.toast('No room here for the ' + CALLED[k] + '.', 'warn'); return; }
    dists[kind] = wantDist;
    scene.remove(walker.root);
    walker = f; kind = k; keys.clear();
    enter(q[0], q[1], q[2], D ? floorAt(WG, q[0], q[1]) : q[3]);
    wantDist = camD = dists[k] || (D ? D.eye.far : Math.hypot(4.2, 1.05));
    const [hx, hy] = heading(q[2]), t1 = new T.Vector3(...eyeAt()), low = D ? 0.3 : 0.25, n = Math.hypot(1, low);
    const d1 = eyeClear(t1, -hx / n, -hy / n, low / n), p1 = t1.clone().add(new T.Vector3(-hx / n, -hy / n, low / n).multiplyScalar(d1));
    fly = { t0: performance.now(), ms: 550, p0: camera.position.clone(), q0: controls.target.clone(), p1, q1: t1 };
    controls.enabled = false;
    setFocus(null); focusT = 0;
    walkLoop();
  }
  // The figure of the moment stood at (x, y), facing yaw, its feet or wheels at z
  function enter(x, y, yaw, z) {
    const D = DRIVE[kind];
    wz = z; wvz = 0;
    V = D ? parked(x, y, yaw, z) : null;
    walker.yaw = yaw;
    walker.root.position.set(x, y, z);
    walker.root.rotation.set(0, 0, yaw, 'ZXY');
    if (D) walker.pose(0, 0, 0, 0);
    scene.add(walker.root);
  }
  // The point the eye turns round, and how far behind it the eye can be along (dx, dy, dz)
  function eyeAt() {
    const p = walker.root.position, D = DRIVE[kind];
    if (!D) return [p.x, p.y, wz + EYE];
    const [hx, hy] = heading(D.eye.x < 0 ? V.t : V.yaw);
    return [p.x + hx * D.eye.x, p.y + hy * D.eye.x, V.z + D.eye.z];
  }
  const eyeClear = (t, dx, dy, dz) => { const D = DRIVE[kind]; return Math.min(wantDist, Math.max(D ? D.eye.near : 0, clearTo(WG, t.x, t.y, t.z, dx, dy, dz, wantDist))); };
  async function startWalk() {
    if (walking || !app.S || !app.S.site) return;
    const st = app.S.site;
    WG = walkGrid(app.S); WG.rev = app.rev;
    // The way the eye faced, on the level (from straight above: the top of the screen)
    const tg = controls.target, cp = camera.position;
    let fx = tg.x - cp.x, fy = tg.y - cp.y;
    if (Math.hypot(fx, fy) < 1e-3 * (cp.distanceTo(tg) + 1)) { const up = new T.Vector3(0, 1, 0).applyQuaternion(camera.quaternion); fx = up.x; fy = up.y; }
    const fl = Math.hypot(fx, fy);
    if (fl > 1e-9) { fx /= fl; fy /= fl; } else { fx = 0; fy = 1; }
    // Where it was looking: the point the orbit turns round, on the land, at the nearest spot
    // the figure can stand; failing that, inside the gate facing the middle of the yard
    const cl = (v, a, b) => Math.max(a, Math.min(b, v));
    let p = freeNear(WG, cl(tg.x, 1.5, st.W - 1.5), cl(tg.y, 1.5, st.D - 1.5), 40);
    if (!p) {
      const cx = st.W / 2, cy = st.D / 2, g = st.gate;
      const q = g && g.a && g.b ? [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2] : [cx, st.f];
      const dl = Math.hypot(cx - q[0], cy - q[1]) || 1;
      fx = (cx - q[0]) / dl; fy = (cy - q[1]) / dl;
      p = [q[0] + fx * 9, q[1] + fy * 9, 0];
    }
    // Nothing stays selected, and Space or Enter does not press the Walk button again
    app.select(null);
    if (document.activeElement && document.activeElement.matches('[data-cam]')) document.activeElement.blur();
    walking = true;
    setCam('walk');
    wz = p[2]; wvz = 0; focus = null; focusT = 0; dimsOn = false;
    if (kind !== 'man') { dists[kind] = wantDist; kind = 'man'; V = null; walker = null; wantDist = dists.man || Math.hypot(4.2, 1.05); }
    controls.enablePan = false; controls.enableZoom = false; controls.minDistance = 0.2; controls.maxDistance = Infinity;
    controls.enabled = false;
    // The flight down: from the eye as it is to a few metres behind the figure, a little above
    camD = wantDist;
    const t1 = new T.Vector3(p[0], p[1], wz + EYE), back = wantDist * 0.97, up = wantDist * 0.243;
    const dir = new T.Vector3(-fx * back, -fy * back, up).normalize();
    const d1 = clearTo(WG, t1.x, t1.y, t1.z, dir.x, dir.y, dir.z, wantDist);
    const p1 = t1.clone().addScaledVector(dir, d1);
    fly = { t0: performance.now(), ms: Math.max(500, Math.min(1300, 350 + 3.5 * cp.distanceTo(p1))), p0: cp.clone(), q0: tg.clone(), p1, q1: t1 };
    if (!hud) hud = createWalkHud(host, { act: walkAct, teleport, ride });
    walkClass(true);
    hud.figure('man'); hud.show(); hudFrame(); drawMap(); hud.focus(null);
    walkLoop();
    const my = ++riding;
    let f;
    try { f = await figure('man'); }
    catch (e) { console.warn('[Substation Designer] figure:', e); if (walking) app.toast('The walking figure did not load (offline?). The view stays at eye height.', 'warn'); return; }
    if (!walking || my !== riding) return;
    walker = f;
    enter(p[0], p[1], Math.atan2(fx, -fy), wz);
    walkLoop();
  }
  function stopWalk() {
    if (!walking) return;
    walking = false; riding++;
    keys.clear(); fly = null;
    if (walkRaf) cancelAnimationFrame(walkRaf);
    walkRaf = 0;
    if (walker) scene.remove(walker.root);
    controls.enabled = true; controls.enablePan = true; controls.enableZoom = true; controls.minDistance = 0.5; controls.maxDistance = Infinity;
    focus = null; dimsOn = false; glow(); clearDims();
    if (hud) hud.hide();
    walkClass(false);
    if (gateOpen.size || gateMoves.size) { gateOpen.clear(); gateMoves.clear(); drawLeaves(true); }
    WG = null;
    highlight();   // (what a panel selected during the walk gets its handles)
    requestRender();
  }
  // (the app knows a walk is on: the toasts rise clear of the card)
  // The page around the walk: the app marked walking (and the Components panel folded, app.js)
  function walkClass(on) {
    const a = host.closest('.sdb-app');
    if (a) a.classList.toggle('is-walking', on);
    if (app.walkMode) app.walkMode(on);
  }
  // Escape steps back: the size off, then the selection, then out of the walk
  function back() {
    if (dimsOn) walkAct('dims');
    else if (app.sel) app.select(null);
    else { stopWalk(); setCam(''); }
  }
  /* What the card's buttons and the keys do: operate, dims */
  function walkAct(a) {
    if (!walking) return;
    if (!focus && !(a === 'dims' && dimsOn)) { app.toast('Walk up to a piece of equipment first.'); return; }
    if (a === 'dims') { dimsOn = !dimsOn; showDims(dimsOn ? focus : null); card(); walkDirty = true; return; }
    const o = focus.o;
    if (a === 'operate') {
      if (focus.type === 'gate') swingGate(o);
      else {
        const f = app.S.els[o];
        if (!f || !stateOf(f.el)) { app.toast(app.nameOf(o) + ' does not open or close. E works a breaker, a disconnector, an earthing switch or a gate.'); return; }
        operate(o);
        // A switch moving does not move what the figure walks round (its blades swing overhead)
        if (WG) WG.rev = app.rev;
      }
    }
    card();
    walkDirty = true;
  }
  // The card for what the figure faces
  /* The card: the name, a badge for a switch (or a gate) open or closed, then one line of what
     it is: where it stands, its voltage or rating and its size */
  function card() {
    if (!hud) return;
    if (!focus) { hud.focus(null); return; }
    const w = focus, fmt = v => (Math.round(v * 100) / 100).toFixed(2), cap = t => t.charAt(0).toUpperCase() + t.slice(1);
    const size = fmt(w.u1 - w.u0) + ' × ' + fmt(w.v1 - w.v0) + ' m, ' + fmt(w.z1 - w.z0) + ' m high';
    if (w.type === 'gate') {
      const R = app.S.items[w.o], P = (R && R.P) || {}, open = gateGoes(w.o) > 0.5;
      hud.focus({
        name: app.nameOf(w.o), state: open ? 'Open' : 'Closed',
        sub: +(+P.W || 0).toFixed(2) + ' m ' + ({ slide: 'sliding gate', ped: 'pedestrian gate' }[P.kind] || 'swing gate'),
        op: open ? 'Close' : 'Open', opTip: 'For this walk only', dims: dimsOn,
      });
      return;
    }
    const R = app.S.els[w.o] || app.S.items[w.o], parts = [];
    if (R && R.el) {
      const D = DEFS[R.el.type], s = stateOf(R.el);
      if (R.bay && R.bay.name) parts.push(R.bay.name);
      if (R.c && R.c.kv) parts.push(R.c.kv + ' kV');
      parts.push(size);
      hud.focus({
        name: (R.el.desig ? R.el.desig + ' ' : '') + (D ? D.name : R.el.type), state: s ? cap(s) : '', sub: parts.join(' · '),
        op: s ? (s === 'open' ? 'Close' : 'Open') : '', opTip: s ? 'Changes the design' : '', dims: dimsOn,
      });
    } else if (R && R.item) {
      const P = R.P || {}, t = R.item.type, D = DEFS[t], name = app.nameOf(w.o), has = v => v != null && v !== '';
      if (isTx(t)) { if (has(P.mva)) parts.push(ratings(t, P) + ' MVA'); if (has(P.hv) && has(P.lv)) parts.push(ratio(t, P) + ' kV'); }
      else if (t === 'pst') parts.push(P.mva + ' MVA', P.hv + ' kV', '±' + P.ang + '°');
      else if (t === 'reactor') { if (has(P.mvar)) parts.push(P.mvar + ' Mvar'); if (has(P.hv)) parts.push(P.hv + ' kV'); }
      else if (t === 'capbank') { if (has(P.mvar)) parts.push(P.mvar + ' Mvar'); }
      else if (t === 'syncon') { if (has(P.mvar)) parts.push(P.mvar + ' Mvar'); if (has(P.hv)) parts.push(P.hv + ' kV'); if (P.mws > 0) parts.push('flywheel ' + P.mws + ' MWs'); }
      else if (t === 'hfilter') parts.push(P.mvar + ' Mvar', P.hv + ' kV', filterName(P));
      else if (t === 'statcom') { if (has(P.mvar)) parts.push('±' + P.mvar + ' Mvar'); if (has(P.hv)) parts.push(P.hv + ' kV'); }
      else { const k = t === 'bld' && P.label ? P.label : D ? D.name : ''; if (k && !name.toLowerCase().includes(k.toLowerCase())) parts.push(k); }
      parts.push(size);
      hud.focus({ name, state: '', sub: parts.join(' · '), op: '', dims: dimsOn });
    } else hud.focus(null);
  }
  function setFocus(w) {
    focus = w;
    glow();
    if (dimsOn) showDims(w);
    card();
    walkDirty = true;
  }
  // The thing faced, lit faintly in the selection colour (not when it is the selection, already lit)
  function glow() {
    if (glowMesh) { scene.remove(glowMesh); glowMesh.geometry.dispose(); glowMesh.material.dispose(); glowMesh = null; }
    if (!walking || !focus || app.selOwners().includes(focus.o)) return;
    const list = [], made = [];
    for (const q of app.S.prims) {
      if (q.o !== focus.o || q.leaf != null || q.planOnly || q.only2d || isRotor(q) || swinging(q) || (!roofs && q.lid)) continue;
      const c = gCache.get(q);
      if (c) list.push(...c); else { const n = made.length; primGeoms(q, made); list.push(...made.slice(n).filter(Boolean)); }
    }
    const g = mergeKept(list.filter(Boolean), false, false);
    for (const m of made) if (m) m.dispose();
    if (!g) return;
    glowMesh = new T.Mesh(g, new T.MeshBasicMaterial({ color: cssColor('--accent2', '#1F7F63'), transparent: true, opacity: 0.24, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    glowMesh.renderOrder = 2; glowMesh.raycast = () => {};
    scene.add(glowMesh);
  }
  /* The size of what is faced, drawn in the model: its box, and its length, width and height
     dimensioned on the sides toward the eye, the figures on labels over the canvas */
  function clearDims() {
    if (!dims) return;
    scene.remove(dims.grp);
    dims.grp.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    dims = null;
    if (hud) hud.dimLabels([]);
  }
  function showDims(w) {
    clearDims();
    if (!w || !scene) return;
    const P = (u, v, z) => [u * w.c - v * w.s, u * w.s + v * w.c, z];
    const eu = camera.position.x * w.c + camera.position.y * w.s, ev = camera.position.y * w.c - camera.position.x * w.s;
    const L = w.u1 - w.u0, B = w.v1 - w.v0, z0 = w.z0 + 0.03, z1 = w.z1;
    const off = Math.max(0.4, 0.12 * Math.max(L, B)), t = Math.min(0.12, off * 0.3);
    const sv = ev < (w.v0 + w.v1) / 2 ? -1 : 1, vS = sv < 0 ? w.v0 : w.v1, vL = vS + sv * off;
    const su = eu < (w.u0 + w.u1) / 2 ? -1 : 1, uS = su < 0 ? w.u0 : w.u1, uW = uS + su * off;
    const box = [], ln = [], seg = (a, b, out = ln) => out.push(...a, ...b);
    const cs = [[w.u0, w.v0], [w.u1, w.v0], [w.u1, w.v1], [w.u0, w.v1]];
    for (let i = 0; i < 4; i++) {
      const a = cs[i], b = cs[(i + 1) % 4];
      seg(P(a[0], a[1], z0), P(b[0], b[1], z0), box); seg(P(a[0], a[1], z1), P(b[0], b[1], z1), box); seg(P(a[0], a[1], z0), P(a[0], a[1], z1), box);
    }
    // Length, along: extension lines out from the near side, the line, a slash at each end
    for (const u of [w.u0, w.u1]) { seg(P(u, vS, z0), P(u, vL + sv * t, z0)); seg(P(u - t, vL - t, z0), P(u + t, vL + t, z0)); }
    seg(P(w.u0, vL, z0), P(w.u1, vL, z0));
    // Width, across, at the near end
    for (const v of [w.v0, w.v1]) { seg(P(uS, v, z0), P(uW + su * t, v, z0)); seg(P(uW - t, v - t, z0), P(uW + t, v + t, z0)); }
    seg(P(uW, w.v0, z0), P(uW, w.v1, z0));
    // Height, up the outside corner
    for (const z of [z0, z1]) { seg(P(uS, vS, z), P(uW, vL, z)); seg(P(uW - t, vL, z - t), P(uW + t, vL, z + t)); }
    seg(P(uW, vL, z0), P(uW, vL, z1));
    const col = cssColor('--accent2', '#1F7F63'), grp = new T.Group(), wpx = host.clientWidth || 1, hpx = host.clientHeight || 1;
    for (const [pos, lw, op] of [[box, 1.2, 0.5], [ln, 2, 1]]) {
      const lg = new L2.Geo(); lg.setPositions(pos);
      const lm = new L2.Mat({ color: col, linewidth: lw, worldUnits: false, transparent: op < 1, opacity: op, depthTest: false, depthWrite: false, toneMapped: false });
      lm.resolution.set(wpx, hpx);
      const ls = new L2.Seg(lg, lm);
      ls.frustumCulled = false; ls.raycast = () => {}; ls.renderOrder = 7;
      grp.add(ls);
    }
    scene.add(grp);
    const fmt = v => (Math.round(v * 100) / 100).toFixed(2) + ' m';
    dims = { grp, at: [P((w.u0 + w.u1) / 2, vL, z0), P(uW, (w.v0 + w.v1) / 2, z0), P(uW, vL, (z0 + z1) / 2)].map(a => new T.Vector3(...a)) };
    hud.dimLabels([fmt(L), fmt(B), fmt(z1 - w.z0)]);
  }
  function placeDims() {
    if (!dims || !hud) return;
    const w = host.clientWidth, hh = host.clientHeight, v = new T.Vector3();
    hud.placeDims(dims.at.map(a => { v.copy(a).project(camera); return v.z > 1 || v.z < -1 ? null : [(v.x + 1) / 2 * w, (1 - v.y) / 2 * hh]; }));
  }
  // The free area for the walk's card and map: between the panels and below the camera's bar
  function hudFrame() {
    if (!hud) return;
    const ins = app.insets ? app.insets(host) : { l: 12, r: 12, t: 72, b: 40 };
    // (Properties folded to its title bar, the free area runs to the edge below the bar)
    const side = document.getElementById('sdbSide');
    if (side && side.classList.contains('is-folded') && window.innerWidth > 767) ins.r = 12;
    const bar = document.getElementById('sdbCambar');
    if (bar && !bar.hidden && bar.offsetHeight) ins.t = Math.max(ins.t, Math.round(bar.getBoundingClientRect().bottom - host.getBoundingClientRect().top + 16));
    hud.frame(ins);
  }
  function drawMap() {
    if (!hud || !WG) return;
    const ink = cssColor('--text', '#222').toArray().map(v => Math.round(v * 255)), soft = cssColor('--muted', '#888').toArray().map(v => Math.round(v * 255));
    hud.map(WG, mapPixels(WG, 336, ink, soft));
  }
  // A click on the map: the figure goes to the nearest spot it can stand on there
  function teleport(x, y) {
    if (!walking || !WG || !walker || fly) return;
    if (V) {
      const q = placeFor(WG, DRIVE[kind], x, y, V.yaw, roadsOf(app.S), 25);
      if (!q) { app.toast('No room there for the ' + CALLED[kind] + '.', 'warn'); return; }
      const off = camera.position.clone().sub(controls.target).applyAxisAngle(new T.Vector3(0, 0, 1), q[2] - V.yaw);
      enter(q[0], q[1], q[2], floorAt(WG, q[0], q[1]));
      controls.target.set(...eyeAt()); camera.position.copy(controls.target).add(off);
      walkDirty = true;
      return;
    }
    const p = freeNear(WG, x, y, 15);
    if (!p) { app.toast('There is nowhere to stand there.', 'warn'); return; }
    moveBy(p[0] - walker.root.position.x, p[1] - walker.root.position.y);
    setZ(p[2]); wvz = 0;
    walkDirty = true;
  }
  // Move the figure, the point the eye orbits and the eye together
  function moveBy(dx, dy) {
    walker.root.position.x += dx; walker.root.position.y += dy;
    camera.position.x += dx; camera.position.y += dy;
    controls.target.x += dx; controls.target.y += dy;
  }
  function setZ(z) {
    const dz = z - wz;
    wz = z; walker.root.position.z = z;
    camera.position.z += dz; controls.target.z += dz;
  }

  /* A gate opens and closes for the walk only: its leaves swing about their hinges, slowly, or slide
     along the fence (parts/gate.js gives each leaf's pieces and hinge), and they stop the figure
     where they stand at the moment. The design is left as it is: every drawing keeps the gates shut. */
  let leafPrims = [], leafGrp = null;
  const gateOpen = new Map(), gateMoves = new Map();   // by gate: how far open it stands, and the swing it is in { f0, f1, t0 }
  const GATE_MS = 2200, openOf = o => gateOpen.get(o) || 0, gateGoes = o => gateMoves.has(o) ? gateMoves.get(o).f1 : openOf(o);
  function setGateOpen(o, f) {
    if (f > 0) gateOpen.set(o, f); else gateOpen.delete(o);
    if (WG) for (const L of WG.leaves) if (L.o === o) L.f = f;
  }
  function swingGate(o) {
    gateMoves.set(o, { f0: openOf(o), f1: gateGoes(o) > 0.5 ? 0 : 1, t0: performance.now() });
    drawLeaves(false);
    renderer.shadowMap.needsUpdate = true;
    if (app.selOwners().includes(o)) highlight();
  }
  function gateFrame(now) {
    const done = [];
    for (const [o, a] of gateMoves) {
      const u = Math.min(1, (now - a.t0) / (GATE_MS * Math.max(0.15, Math.abs(a.f1 - a.f0))));
      setGateOpen(o, a.f0 + (a.f1 - a.f0) * ease(u));
      if (u >= 1) done.push(o);
    }
    for (const o of done) gateMoves.delete(o);
    drawLeaves(!gateMoves.size);
    if (done.length) { renderer.shadowMap.needsUpdate = true; card(); if (app.selOwners().some(o => done.includes(o))) highlight(); }
  }
  // A piece of a leaf where it stands now: turned about its hinge, or along with a sliding one
  function leafPosed(q) {
    const f = openOf(q.o), L = f > 0 && app.S.site && (app.S.site.leaves || []).find(v => v.o === q.o && v.k === q.leaf);
    if (!L) return q;
    if (L.slide) return movePrim(q, { k: 'lin', a: [-L.d[0] * L.slide, -L.d[1] * L.slide, 0] }, 0, f);
    return movePrim(q, { k: 'rot', p: [L.h[0], L.h[1], 0], a: [0, 0, 1], ang: (Math.sign(L.d[0] * L.i[1] - L.d[1] * L.i[0]) || 1) * Math.PI / 2 }, 0, f);
  }
  // The gates' leaves, a group of their own beside the merged model, posed as they stand; they cast a
  // shadow only at rest, so the shadows are not drawn again each frame of a swing
  function drawLeaves(shadow = true) {
    if (leafGrp) { if (leafGrp.parent) leafGrp.parent.remove(leafGrp); leafGrp.traverse(o => { if (o.geometry) o.geometry.dispose(); }); leafGrp = null; }
    picks = picks.filter(p => !p.leaf);
    if (!leafPrims.length || !model) return;
    const by = {};
    for (const q of leafPrims) { const n = leafPosed(q); (by[keyOf(n)] ||= []).push(n); }
    leafGrp = new T.Group();
    for (const key of Object.keys(by)) {
      const m = key.endsWith(THIN) ? key.slice(0, -THIN.length) : key, list = [], cum = [];
      let tri = 0;
      // (which gate each run of triangles is of, for a click)
      for (const q of by[key].sort((a, b) => a.o < b.o ? -1 : a.o > b.o ? 1 : 0)) {
        const n = list.length;
        primGeoms(q, list);
        for (const g of list.slice(n)) if (g) tri += (g.index ? g.index.count : g.attributes.position.count) / 3;
        if (cum.length && cum[cum.length - 1][1] === q.o) cum[cum.length - 1][0] = tri; else cum.push([tri, q.o]);
      }
      const g = mergeAll(list);
      if (!g) continue;
      const mesh = new T.Mesh(g, mat(m));
      mesh.castShadow = shadow && !NO_SHADOW.has(m) && m === key && !isPic(m); mesh.receiveShadow = !isNet(m);
      if (isNet(m)) mesh.renderOrder = 1;
      leafGrp.add(mesh);
      picks.push({ mesh, cum, leaf: true });
    }
    model.add(leafGrp);
  }

  function walkLoop() { if (!walkRaf && walking && shown) { walkT = 0; walkRaf = requestAnimationFrame(walkFrame); } }
  function walkFrame(now) {
    walkRaf = 0;
    if (!walking || !shown || !renderer) return;
    // (a slow frame is walked in short steps, so the figure keeps its pace and never steps
    // through a wall; a long stall, a hidden tab, is not made up)
    const dt = walkT ? Math.min(0.25, (now - walkT) / 1000) : 0;
    walkT = now;
    let active = walkDirty || !!anim;
    if (gateMoves.size) { gateFrame(now); active = true; }
    // The design changed under the walk (an edit, an undo): the grid again, the gates as they stood
    if (WG && WG.rev !== app.rev) {
      WG = walkGrid(app.S); WG.rev = app.rev;
      for (const L of WG.leaves) L.f = openOf(L.o);
      drawMap(); focusT = 0; focus = focus && WG.owners.find(w => w.o === focus.o) || null; setFocus(focus);
    }
    if (now - frameT > 1000) { frameT = now; hudFrame(); }
    if (fly) {
      const u = Math.min(1, (now - fly.t0) / fly.ms), e = ease(u);
      camera.position.lerpVectors(fly.p0, fly.p1, e);
      controls.target.lerpVectors(fly.q0, fly.q1, e);
      camera.lookAt(controls.target);
      if (u >= 1) { fly = null; controls.enabled = true; camD = camera.position.distanceTo(controls.target); controls.update(); }
      draw(); lastDraw = now; walkDirty = false;
      walkRaf = requestAnimationFrame(walkFrame);
      return;
    }
    const W = walker;
    if (!W || !W.root.parent) {
      if (active) { controls.update(); draw(); lastDraw = now; walkDirty = false; }
      walkRaf = requestAnimationFrame(walkFrame);
      return;
    }
    if (V) { driveFrame(now, dt, active); walkRaf = requestAnimationFrame(walkFrame); return; }
    const root = W.root, G = WG;
    // Flat forward and right of the camera
    let fx = controls.target.x - camera.position.x, fy = controls.target.y - camera.position.y;
    const fl = Math.hypot(fx, fy) || 1;
    fx /= fl; fy /= fl;
    // What is asked: keys, or the pad (its push is how fast; to its edge runs)
    let ix = 0, iy = 0, run = keys.has('run'), pace = 1;
    if (keys.has('f')) iy += 1;
    if (keys.has('b')) iy -= 1;
    if (keys.has('r')) ix += 1;
    if (keys.has('l')) ix -= 1;
    const st = hud && hud.stick;
    if (st && st.on) { ix = st.x; iy = -st.y; pace = Math.min(1, Math.hypot(ix, iy)); run = pace > 0.92; if (pace < 0.12) ix = iy = 0; }
    const mx = fx * iy + fy * ix, my = fy * iy - fx * ix, ml = Math.hypot(mx, my), moving = ml > 1e-6;
    const n = Math.max(1, Math.ceil(dt / 0.04)), h = dt / n, speed = run ? RUN_SPEED : WALK_SPEED * Math.max(0.35, pace);
    const cl = (a, lo, hi) => Math.max(lo, Math.min(hi, a)), ok = (a, b) => canStand(G, a, b, wz);
    for (let k = 0; k < n; k++) {
      if (moving) {
        const v = speed * h, x = root.position.x, y = root.position.y;
        // Kept to the land, a metre in from its edge
        const nx = cl(x + mx / ml * v, 1, G.W - 1), ny = cl(y + my / ml * v, 1, G.D - 1);
        // Where it cannot go it slides along what stops it; stuck inside something (an edit put it
        // there, a gate leaf swung onto it) it walks out freely
        let tx = x, ty = y;
        if (!ok(x, y) || ok(nx, ny)) { tx = nx; ty = ny; }
        else if (ok(nx, y)) tx = nx;
        else if (ok(x, ny)) ty = ny;
        if (tx !== x || ty !== y) moveBy(tx - x, ty - y);
      }
      // Up a step, down off one
      const fz = floorAt(G, root.position.x, root.position.y);
      if (wvz !== 0 || wz > fz + 0.005) {
        wvz -= GRAV * h;
        let z = wz + wvz * h;
        if (z <= fz) { z = fz; wvz = 0; }
        setZ(z);
      } else if (wz < fz) setZ(Math.min(fz, wz + Math.max(0.01, (fz - wz) * h * 14)));
    }
    if (moving) {
      // Turn to face the way it walks, the short way round
      const want = Math.atan2(mx, -my);
      let da = want - W.yaw;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      W.yaw += da * Math.min(1, dt * 10);
      root.rotation.z = W.yaw;
    }
    // Blend the clips toward what it is doing
    const goal = { idle: moving ? 0 : 1, walk: moving && !run ? 1 : 0, run: run && moving ? 1 : 0 };
    let blending = false;
    for (const n of Object.keys(W.act)) {
      W.w[n] += (goal[n] - W.w[n]) * Math.min(1, dt * 8);
      if (Math.abs(goal[n] - W.w[n]) > 0.01) blending = true;
      W.act[n].setEffectiveWeight(W.w[n]);
    }
    if (W.act.walk) W.act.walk.timeScale = run ? 1 : Math.max(0.5, pace);
    W.mixer.update(dt);
    // The eye: as far behind as the wheel set, nearer where a wall stands between
    const tg = controls.target, off = camera.position.clone().sub(tg), len = off.length() || 1;
    off.multiplyScalar(1 / len);
    const lim = Math.min(wantDist, clearTo(G, tg.x, tg.y, tg.z, off.x, off.y, off.z, wantDist));
    camD = lim < camD ? lim : camD + (lim - camD) * Math.min(1, dt * 5);
    if (Math.abs(camD - len) > 1e-4) { camera.position.copy(tg).addScaledVector(off, camD); active = true; }
    controls.update();
    // What it faces, ten times a second
    if (now - focusT > 100) {
      focusT = now;
      const w = focusOf(G, root.position.x, root.position.y, fx, fy);
      if ((w && w.o) !== (focus && focus.o)) setFocus(w);
    }
    if (hud) hud.me(root.position.x, root.position.y, Math.atan2(fy, fx));
    // Drawn every frame while anything moves; standing still, often enough for the idle clip
    if (active || moving || wvz !== 0 || blending || walkDirty || now - lastDraw >= 33) { draw(); lastDraw = now; walkDirty = false; }
    walkRaf = requestAnimationFrame(walkFrame);
  }
  /* A frame at the wheel: the keys or the pad steer and drive it, the eye follows the way it points,
     and what stands ahead of its bumper (behind it, backing up) is what it faces. Parked, nothing is drawn. */
  function driveFrame(now, dt, active) {
    const D = DRIVE[kind], root = walker.root, tg = controls.target, st = hud && hud.stick;
    let go = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0), turn = (keys.has('l') ? 1 : 0) - (keys.has('r') ? 1 : 0), fast = keys.has('run');
    if (st && st.on) { go = Math.abs(st.y) < 0.15 ? 0 : -st.y; turn = Math.abs(st.x) < 0.12 ? 0 : -st.x; fast = -st.y > 0.92; }
    const yaw0 = V.yaw, st0 = V.st, z0 = V.z, up0 = V.up, n = Math.max(1, Math.ceil(dt / 0.04));
    let rolled = 0;
    for (let k = 0; k < n; k++) rolled += drive(WG, D, V, go, turn, fast, dt / n);
    if (rolled) V.back = rolled < 0;
    const moved = rolled !== 0 || Math.abs(V.st - st0) > 1e-4 || Math.abs(V.z - z0) > 1e-4 || Math.abs(V.up - up0) > 1e-4;
    if (moved) {
      root.position.set(V.x, V.y, V.z); wz = V.z;
      root.rotation.set(-V.up, 0, V.yaw);
      walker.pose(V.st, rolled, Math.atan2(Math.sin(V.t - V.yaw), Math.cos(V.t - V.yaw)), V.up);
    }
    // The eye: round with the vehicle, and back behind it once it drives on and the view is left alone
    const off = camera.position.clone().sub(tg), [hx, hy] = heading(V.yaw), len = off.length() || 1;
    let a = V.yaw - yaw0;
    if (V.v > 1 && now - turned > 1500) { const b = Math.atan2(off.x * -hy + off.y * hx, -off.x * hx - off.y * hy); a += b * Math.min(1, dt * 1.2); }
    if (Math.abs(a) > 1e-6) { const c = Math.cos(a), s = Math.sin(a), x = off.x; off.x = x * c - off.y * s; off.y = x * s + off.y * c; active = true; }
    tg.set(...eyeAt());
    off.multiplyScalar(1 / len);
    const lim = eyeClear(tg, off.x, off.y, off.z);
    camD = lim < camD ? lim : camD + (lim - camD) * Math.min(1, dt * 5);
    if (Math.abs(camD - len) > 1e-3) active = true;
    if (moved || active) camera.position.copy(tg).addScaledVector(off, camD);
    controls.update();
    if (now - focusT > 100) {
      focusT = now;
      // (what is ahead, or behind its tail while it backs up)
      const [bx, by] = V.back ? heading(V.t).map(v => -v) : [hx, hy], n = V.back ? (D.t || D).b : D.f, w = focusOf(WG, V.x + bx * n, V.y + by * n, bx, by, REACH);
      if ((w && w.o) !== (focus && focus.o)) setFocus(w);
    }
    if (hud) hud.me(tg.x, tg.y, Math.atan2(hy, hx));
    if (moved || active || walkDirty) { draw(); lastDraw = now; walkDirty = false; }
  }
  // (cond: a bay's own conductor is picked by itself, not as its bay)
  function pick(x, y, cond) {
    const r = renderer.domElement.getBoundingClientRect();
    const v = new T.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    const rc = new T.Raycaster();
    rc.setFromCamera(v, camera);
    const hits = rc.intersectObjects(picks.map(p => p.mesh), false);
    for (const hit of hits) {
      const p = picks.find(q => q.mesh === hit.object);
      if (p && p.fans) { const f = p.fans[hit.instanceId]; if (f && f.o) return f.o; continue; }
      if (!p || hit.faceIndex == null) continue;
      let lo = 0, hi2 = p.cum.length - 1;
      while (lo < hi2) { const mid = (lo + hi2) >> 1; if (p.cum[mid][0] > hit.faceIndex) hi2 = mid; else lo = mid + 1; }
      const [, o, ru] = p.cum[lo];
      if (o) return cond && ru ? o + '~' + ru : o;
    }
    return null;
  }
  /* ---- Drop from the Components panel, on the model ----
     As on the plan: while a part is dragged over the 3D view, what it would make is drawn where
     it would land (see-through, in the selection colour; what it pushes along its bay fainter),
     with a line by the pointer saying where it goes or why it cannot. The point under the
     pointer is where its ray meets the ground; the piece under it, the bay it goes into. */
  let ghost = null, ghostFor = null, dropWarn = '', dropTip = null, dropKey = '', dropRes = null, dropRaf = 0, dropEv = null;
  function groundAt(x, y) {
    const r = renderer.domElement.getBoundingClientRect();
    const rc = new T.Raycaster();
    rc.setFromCamera(new T.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
    const p = rc.ray.intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), 0), new T.Vector3());
    return p ? [p.x, p.y] : [controls.target.x, controls.target.y];
  }
  const dropSpot = (x, y) => ({ m: groundAt(x, y), o: pick(x, y), kind: 'plan', secBay: null, in3d: true });
  function clearGhost() {
    if (!ghost) return;
    scene.remove(ghost);
    ghost.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    ghost = null;
  }
  function ghostOf(r) {
    const g = new T.Group(), col = cssColor('--accent2', '#1F7F63');
    for (const [ids, op] of [[r.ids, 0.6], [r.moved || [], 0.28]]) {
      const set = new Set(ids), list = [];
      for (const q of r.S.prims) if (set.has(q.o) && !q.planOnly && !q.only2d) primGeoms(q, list);
      const geo = mergeAll(list);
      if (!geo) continue;
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.renderOrder = 3; m.raycast = () => {};
      g.add(m);
    }
    return g;
  }
  // A verdict is in (app.js lookFor): looked at again where the pointer is
  function lookAgain() { if (dropEv) { dropKey = ''; if (!dropRaf) dropRaf = requestAnimationFrame(showDrop); } }
  let dropAt = null;   // where the pointer was last looked at, and what is there
  function showDrop() {
    dropRaf = 0;
    const PD = app.partDrag, e = dropEv, part = PD && PD.dragging.part;
    if (!e || !part || !renderer) return;
    const at = dropSpot(e.x, e.y);
    dropAt = { x: e.x, y: e.y, at };
    const key = JSON.stringify([part, at.o, Math.round(at.m[0] * 4), Math.round(at.m[1] * 4)]);
    if (key !== dropKey) {
      dropKey = key;
      dropRes = app.previewDrop(part, at);
      // (while the verdict here is on its way: the last one on the same place, app.js lookFor)
      const L = dropRes.wait && dropRes.last || null, r = dropRes.S ? dropRes : L && L.S ? L : null;
      dropWarn = dropRes.warn || (L && L.warn) || '';
      if (dropWarn || !r || ghostFor !== r) clearGhost();
      if (!dropWarn && r) {
        if (!ghost) { ghost = ghostOf(r); ghostFor = r; scene.add(ghost); }
        ghost.position.set(r !== dropRes && r.at && dropRes.at ? dropRes.at[0] - r.at[0] : 0, r !== dropRes && r.at && dropRes.at ? dropRes.at[1] - r.at[1] : 0, 0);
      }
      requestRender();
    }
    if (!dropTip) { dropTip = document.createElement('div'); dropTip.className = 'sdb-drop-tip'; host.appendChild(dropTip); }
    const msg = dropWarn || dropRes.text || '';
    const hr = host.getBoundingClientRect();
    dropTip.hidden = !msg;
    dropTip.textContent = msg;
    dropTip.classList.toggle('is-bad', !!dropWarn);
    // Right of the pointer, or left of it where the panel on the right would cover it
    const ins = app.insets ? app.insets(host) : { r: 0 }, left = e.x + 16 + dropTip.offsetWidth > hr.right - ins.r;
    dropTip.style.left = (left ? e.x - hr.left - 16 - dropTip.offsetWidth : e.x - hr.left + 16) + 'px';
    dropTip.style.top = (e.y - hr.top - 30) + 'px';
  }
  function endDrop() {
    if (dropRaf) cancelAnimationFrame(dropRaf);
    dropRaf = 0; dropEv = null; dropKey = ''; dropRes = null;
    if (dropTip) dropTip.hidden = true;
    if (scene) { clearGhost(); requestRender(); }
  }
  if (host) {
    const ours = e => { const PD = app.partDrag; return PD && renderer && shown && [...e.dataTransfer.types].includes(PD.mime); };
    host.addEventListener('dragover', e => {
      if (!ours(e)) return;
      e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
      dropEv = { x: e.clientX, y: e.clientY };
      if (!dropRaf) dropRaf = requestAnimationFrame(showDrop);
    });
    host.addEventListener('dragleave', e => { if (!e.relatedTarget || !host.contains(e.relatedTarget)) endDrop(); });
    let landing = false;
    window.addEventListener('dragend', () => { if (!landing) endDrop(); });
    host.addEventListener('drop', e => {
      if (!ours(e)) return;
      const left = dropEv && ghost && !dropWarn;
      if (!left) endDrop();
      let part;
      try { part = JSON.parse(e.dataTransfer.getData(app.partDrag.mime)); } catch (_) { return; }
      if (!part) { endDrop(); return; }
      e.preventDefault();
      // (what the drag showed stays where it is while the change is made behind it: app.js app.soon)
      const at = dropAt && dropAt.x === e.clientX && dropAt.y === e.clientY ? dropAt.at : dropSpot(e.clientX, e.clientY);
      dropAt = null;
      if (!left) { app.dropPart(part, at); return; }
      if (dropRaf) { cancelAnimationFrame(dropRaf); showDrop(); }
      dropEv = null; landing = true;
      if (dropTip) dropTip.hidden = true;
      app.soon(() => app.dropPart(part, at), () => { landing = false; endDrop(); });
    });
  }

  // The selection, drawn over the model in the selection colour
  function highlight() {
    if (!scene) return;
    grips3d();
    if (hi) { scene.remove(hi); hi.geometry.dispose(); hi.material.dispose(); hi = null; }
    if (walking) glow();
    const ids = app.selOwners();
    if (!ids.length) { requestRender(); return; }
    const set = new Set(ids), list = [];
    for (const q of app.S.prims) if ((set.has(q.o) || (q.ru && set.has(q.o + '~' + q.ru))) && !isRotor(q) && !swinging(q)) {
      if (q.leaf != null && gateGoes(q.o) + openOf(q.o) > 0) { if (!gateMoves.has(q.o) && !q.planOnly && !q.only2d) primGeoms(leafPosed(q), list); continue; }   // the walk's open gate
      const cached = gCache.get(q);
      if (cached) list.push(...cached);
      else primGeoms(q, list);   // a switch that just finished moving
    }
    const g = mergeKept(list.filter(Boolean), false, false);
    if (!g) { requestRender(); return; }
    hi = new T.Mesh(g, new T.MeshBasicMaterial({ color: cssColor('--accent2', '#1F7F63'), transparent: true, opacity: 0.55, depthTest: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    hi.renderOrder = 2;
    scene.add(hi);
    requestRender();
  }

  /* ---- Handles on selected plant (grips.js), a gate, a piece of fence and the land ----
     The box the item takes is drawn in the selection colour over the model, and its handles are
     dots on a layer over the canvas, kept on their points as the camera moves: one on each edge
     and corner it stretches and one to turn it, on the ground; one on top for its height. A drag
     works on the ground under the pointer (the height on the upright through its middle), shows
     the item as it would be and commits on release. A gate has one more dot, dragged along the
     fence; a piece of fence has one at each end and one that bends it in two. The orbit does not see a press on a dot, so the model stays where it is. */
  let gz = null;   // { F, box: LineSegments, marks: Group, dots: [{ el, k, p: Vector3 }] }
  let gLayer = null, gTip = null, gGhost = null;
  /* The handles are drawn in the scene, as a modelling program draws them: small square grips on
     the edges and corners, a round one to turn it, a slim arrow standing on the top for its height,
     each kept a few pixels across however near or far, and none round the back of the item's box. The buttons on the layer over the
     canvas only catch the pointer; they show nothing until hovered. */
  const MARK_PX = 6, MARK_ROT_PX = 7, ARROW_PX = 24;
  const markTex = {};
  function markTexture(round) {
    const key = round ? 'r' : 's';
    if (markTex[key]) return markTex[key];
    const n = 32, cv = document.createElement('canvas'); cv.width = cv.height = n;
    const g = cv.getContext('2d'), sel = '#' + cssColor('--accent2', '#1F7F63').getHexString();
    g.fillStyle = sel;
    // Filled in the selection colour with a thin light rim, so it reads on the model and the ground
    g.fillStyle = '#fff';
    if (round) { g.beginPath(); g.arc(n / 2, n / 2, n / 2, 0, 7); g.fill(); g.fillStyle = sel; g.beginPath(); g.arc(n / 2, n / 2, n / 2 - 5, 0, 7); g.fill(); }
    else { g.fillRect(0, 0, n, n); g.fillStyle = sel; g.fillRect(5, 5, n - 10, n - 10); }
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace;
    return (markTex[key] = t);
  }
  function clearGrips() {
    if (!gz) return;
    if (gz.box) { scene.remove(gz.box); gz.box.geometry.dispose(); gz.box.material.dispose(); }
    if (gz.marks) { scene.remove(gz.marks); gz.marks.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
    for (const d of gz.dots) d.el.remove();
    gz = null;
  }
  function buildMarks() {
    const grp = new T.Group(), sel = cssColor('--accent2', '#1F7F63');
    const pts = (keys, round) => {
      const ds = gz.dots.filter(d => keys(d.k));
      if (!ds.length) return null;
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(ds.length * 3), 3));
      const m = new T.Points(geo, new T.PointsMaterial({ map: markTexture(round), size: round ? MARK_ROT_PX : MARK_PX, sizeAttenuation: false, transparent: true, alphaTest: 0.5, depthTest: false, depthWrite: false, toneMapped: false }));
      m.renderOrder = 5; m.raycast = () => {}; m.userData.dots = ds;
      grp.add(m);
      return m;
    };
    gz.sq = pts(k => /^[xy][+-]/.test(k) || k.startsWith('oc:land'), false);
    gz.rd = pts(k => k === 'r' || k === 'm' || k.startsWith('e:') || k.startsWith('om:'), true);
    if (gz.dots.some(d => d.k === 'z')) {
      // An arrow both ways along the upright, one unit long with its foot at the origin, scaled
      // each frame to ARROW_PX on the screen: a slim shaft and a cone at each end
      // A light rim drawn first, a touch bigger, keeps it clear on the selection's own colour
      const a = new T.Group(), b = new T.Group();
      const arrow = (col, r, hl, k, order) => {
        const mat = () => new T.MeshBasicMaterial({ color: col, depthTest: false, depthWrite: false, toneMapped: false });
        const shaft = new T.Mesh(new T.CylinderGeometry(r, r, 1 - 2 * hl, 8), mat()); shaft.position.y = 0.5;
        const up = new T.Mesh(new T.ConeGeometry(k * r, hl, 12), mat()); up.position.y = 1 - hl / 2;
        const dn = new T.Mesh(new T.ConeGeometry(k * r, hl, 12), mat()); dn.position.y = hl / 2; dn.rotation.z = Math.PI;
        for (const m of [shaft, up, dn]) m.renderOrder = order;
        b.add(shaft, up, dn);
      };
      arrow(0xffffff, 0.07, 0.34, 2.6, 5);
      arrow(sel, 0.035, 0.26, 3.4, 6);
      b.rotation.x = Math.PI / 2;    // its own up (y) along the scene's up (z)
      a.add(b);
      a.traverse(o => { o.raycast = () => {}; });
      gz.arrow = a; grp.add(a);
    }
    gz.marks = grp;
    scene.add(grp);
    syncMarks();
  }
  // Put the marks where their dots are now
  function syncMarks() {
    if (!gz || !gz.marks) return;
    const F = lined(gz.F) ? null : (gz.Fv || gz.F);
    for (const m of [gz.sq, gz.rd]) {
      if (!m) continue;
      const pos = m.geometry.attributes.position;
      // Only the grips seen from here: none round the back of the box (the one held stays)
      let n = 0;
      for (const d of m.userData.dots) if (!F || d === gz.active || !behindBox(F, d.p, d.k)) pos.setXYZ(n++, d.p.x, d.p.y, d.p.z);
      m.geometry.setDrawRange(0, n);
      pos.needsUpdate = true; m.geometry.computeBoundingSphere();
    }
    const z = gz.arrow && gz.dots.find(d => d.k === 'z');
    if (z) {
      gz.arrow.position.copy(z.p);
      // metres per pixel where it stands, so it is ARROW_PX tall on the screen at any distance
      const wpp = 2 * Math.tan(camera.fov * Math.PI / 360) * camera.position.distanceTo(z.p) / Math.max(1, host.clientHeight);
      gz.arrow.scale.setScalar(ARROW_PX * wpp);
    }
  }
  // (the land and a piece of fence are lines on the ground, with no box round them)
  const lined = F => !!(F.site || F.run);
  // Line segments round each outline [pg, z]
  function outlineGeo(list) {
    const v = [];
    for (const [pg, z] of list) for (let i = 0; i < pg.length; i++) { const a = pg[i], b = pg[(i + 1) % pg.length]; v.push(a[0], a[1], z, b[0], b[1], z); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    return g;
  }
  function gripBox(F, res) {
    // The edges of the box F would take after res, and the stem to the turning dot
    const box = res ? frameAfter(F, res) : F, b = box.box, z0 = 0.02, z1 = Math.max(0.3, box.top);
    const W = (u, v, z) => { const q = GR.toWorld(box, u, v); return [q[0], q[1], z]; };
    const c = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]], pos = [];
    for (let i = 0; i < 4; i++) {
      const a = c[i], e = c[(i + 1) % 4];
      pos.push(...W(a[0], a[1], z0), ...W(e[0], e[1], z0), ...W(a[0], a[1], z1), ...W(e[0], e[1], z1), ...W(a[0], a[1], z0), ...W(a[0], a[1], z1));
    }
    if (F.G.rot) { const q = GR.rotHandle(box, rotGap(box)); pos.push(...W(q[0], b.y1, z0), ...W(q[0], q[1], z0)); }
    return pos;
  }
  const rotGap = F => Math.max(1.2, 0.18 * Math.max(F.box.x1 - F.box.x0, F.box.y1 - F.box.y0));
  // The frame an item would have after a drag (its size, place and turn), without laying it out
  function frameAfter(F, res) {
    const n = GR.grippedItem(F.it, res), P = Object.assign({}, F.P, res.P || {}), G = F.G;
    const box = { x0: G.x ? -P[G.x] / 2 : F.box.x0, x1: G.x ? P[G.x] / 2 : F.box.x1, y0: G.y ? -P[G.y] / 2 : F.box.y0, y1: G.y ? P[G.y] / 2 : F.box.y1 };
    return Object.assign({}, F, { P, c: [n.x, n.y], yaw: (n.rot || 0) * Math.PI / 180, rot: n.rot || 0, box, top: G.z ? F.base + P[G.z.k] : F.top });
  }
  function dotsOf(F) {
    const out = [], W = (q, z) => new T.Vector3(...GR.toWorld(F, q[0], q[1]), z);
    if (F.run) {
      const [a, b] = F.run, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], P = (k, q, tip) => out.push({ k, p: new T.Vector3(q[0], q[1], 0.05), at: q, tip });
      P('e:0', a, 'End of the fence (Alt: no snap)'); P('e:1', b, 'End of the fence (Alt: no snap)');
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= 6) P('e:m', m, 'New corner');
      return out;
    }
    if (F.site) {
      // The site: a square at each land corner, a dot mid-side to add one
      for (const [which, pg] of [['land', F.land]]) {
        pg.forEach((q, i) => {
          const b = pg[(i + 1) % pg.length];
          out.push({ k: 'oc:' + which + ':' + i, p: new T.Vector3(q[0], q[1], 0.05), at: q, tip: 'Land corner ' + (i + 1) + ' (Alt: no snap)' });
          if (Math.hypot(b[0] - q[0], b[1] - q[1]) >= 6) out.push({ k: 'om:' + which + ':' + i, p: new T.Vector3((q[0] + b[0]) / 2, (q[1] + b[1]) / 2, 0.05), at: [(q[0] + b[0]) / 2, (q[1] + b[1]) / 2], tip: 'New land corner' });
        });
      }
      return out;
    }
    for (const H of GR.planHandles(F)) out.push({ k: H.k, p: W(H.at, 0.05), tip: 'Size (Alt: about its middle)' });
    if (F.G.rot) out.push({ k: 'r', p: W(GR.rotHandle(F, rotGap(F)), 0.05), tip: 'Turn by 15° (Alt: by 1°)' });
    if (F.it.type === 'gate') out.push({ k: 'm', p: new T.Vector3(F.c[0], F.c[1], 0.05), tip: 'Along the fence (Alt: no snap)' });
    if (F.G.z) out.push({ k: 'z', p: W([(F.box.x0 + F.box.x1) / 2, (F.box.y0 + F.box.y1) / 2], F.top + 0.05), tip: 'Height' });
    return out;
  }
  function grips3d() {
    clearGrips();
    if (!scene || !app.sel || walking) { requestRender(); return; }   // (no handles in a walk)
    let F = null;
    if (app.sel === 'site') {
      const st = app.S.site;
      if (st) F = { site: true, land: st.boundary };
    } else {
      const it = app.d.items.find(i => i.id === app.sel), R = it && app.S.items[it.id];
      if (R && it.type === 'fence') F = { run: NET.endsOf(it, R.P), H: R.P.H, id: it.id };
      else F = R && GR.gripsOf(it) ? GR.gripFrame(R) : null;
    }
    if (!F) { requestRender(); return; }
    if (!gLayer) {
      gLayer = document.createElement('div');
      gLayer.className = 'sdb-g3';
      host.appendChild(gLayer);
    }
    gz = { F, dots: [], box: null };
    if (lined(F)) {
      // The land's outline, or the piece of fence at its foot and its top, drawn over the scene
      gz.box = new T.LineSegments(outlineGeo(F.site ? [[F.land, 0.05]] : [[F.run, 0.05], [F.run, F.H]]), new T.LineBasicMaterial({ color: cssColor('--accent2', '#1F7F63'), depthTest: false, transparent: true, opacity: 0.9 }));
      gz.box.renderOrder = 4; gz.box.raycast = () => {};
      scene.add(gz.box);
    } else {
      const lg = new T.BufferGeometry();
      lg.setAttribute('position', new T.Float32BufferAttribute(gripBox(F), 3));
      gz.box = new T.LineSegments(lg, new T.LineBasicMaterial({ color: cssColor('--accent2', '#1F7F63'), depthTest: false, transparent: true, opacity: 0.9 }));
      gz.box.renderOrder = 4; gz.box.raycast = () => {};
      scene.add(gz.box);
    }
    for (const D of dotsOf(F)) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'sdb-g3-dot' + (D.k === 'r' ? ' is-rot' : D.k === 'z' ? ' is-z' : D.k === 'm' || /^(e|om):/.test(D.k) ? ' is-gate' : '');
      el.title = D.tip; el.setAttribute('aria-label', D.tip); el.dataset.g = D.k;
      const dot = Object.assign({ el }, D);
      el.addEventListener('pointerdown', e => gripDown(e, dot));
      if (D.k.startsWith('oc:')) el.addEventListener('dblclick', e => {
        e.preventDefault(); e.stopPropagation();
        const [, which, i] = D.k.split(':'), r = OL.cornerDelete(app.d.site, which, +i);
        if (r) app.setOutline(which, r.pg, r.label); else app.toast('An outline keeps three corners at least, and its sides cannot cross.');
      });
      gLayer.appendChild(el);
      gz.dots.push(dot);
    }
    buildMarks();
    requestRender();
  }
  /* Is world point p behind the item's own box, seen from the camera? The box is shrunk a little so
     the dots on its skin (its bottom edges and corners, its top) count as in front of it. */
  function behindBox(F, p, k) {
    if (k === 'm') return false;   // (a gate's own dot, in its middle)
    const e = 0.03, b = F.box, cam = camera.position;
    const a = GR.toLocal(F, [cam.x, cam.y]), q = GR.toLocal(F, [p.x, p.y]);
    const A = [a[0], a[1], cam.z], d = [q[0] - a[0], q[1] - a[1], p.z - cam.z];
    const lo = [b.x0 + e, b.y0 + e, 0.1], hi = [b.x1 - e, b.y1 - e, Math.max(0.15, F.top - e)];
    let t0 = 0, t1 = 1;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) { if (A[i] < lo[i] || A[i] > hi[i]) return false; continue; }
      let u = (lo[i] - A[i]) / d[i], w = (hi[i] - A[i]) / d[i];
      if (u > w) { const x = u; u = w; w = x; }
      t0 = Math.max(t0, u); t1 = Math.min(t1, w);
      if (t0 > t1) return false;
    }
    return t0 > 0 && t0 < 1;
  }
  // The cursor a stretching dot shows: along its side on the screen, or on the slant at a corner
  function dotCursor(k, dx, dy) {
    if (k.length > 2) return dx * dy > 0 ? 'nwse-resize' : 'nesw-resize';
    const a = ((Math.atan2(dy, dx) * 180 / Math.PI) % 180 + 180) % 180;
    return a < 22.5 || a >= 157.5 ? 'ew-resize' : a < 67.5 ? 'nwse-resize' : a < 112.5 ? 'ns-resize' : 'nesw-resize';
  }
  function placeGrips() {
    if (!gz || !camera) return;
    const w = host.clientWidth, hh = host.clientHeight, v = new T.Vector3();
    const F = lined(gz.F) ? null : (gz.Fv || gz.F);
    let c = null;
    if (F) { v.set(...GR.toWorld(F, (F.box.x0 + F.box.x1) / 2, (F.box.y0 + F.box.y1) / 2), 0.05).project(camera); c = [(v.x + 1) / 2 * w, (1 - v.y) / 2 * hh]; }
    for (const D of gz.dots) {
      v.copy(D.p).project(camera);
      // Off the screen, or round the back of the box from this view: no dot (the one held stays)
      const off = v.z > 1 || v.z < -1 || (F && D !== gz.active && behindBox(F, D.p, D.k));
      D.el.hidden = off;
      if (off) continue;
      const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * hh;
      D.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
      if (c && /^[xy][+-]/.test(D.k)) D.el.style.cursor = dotCursor(D.k, x - c[0], y - c[1]);
    }
  }
  function rayAt(x, y) {
    const r = renderer.domElement.getBoundingClientRect(), rc = new T.Raycaster();
    rc.setFromCamera(new T.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
    return rc.ray;
  }
  function groundPt(x, y) { const p = rayAt(x, y).intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), 0), new T.Vector3()); return p ? [p.x, p.y] : null; }
  // The height on the upright through (cx, cy) nearest the pointer's ray
  function heightAt(x, y, c) {
    const ray = rayAt(x, y), o = ray.origin, d = ray.direction;
    const w0x = o.x - c[0], w0y = o.y - c[1], w0z = o.z;
    const b = d.z, dd = d.dot(d), dw = d.x * w0x + d.y * w0y + d.z * w0z, den = dd - b * b;
    if (Math.abs(den) < 1e-9) return null;
    return (dd * w0z - b * dw) / den;
  }
  function gripDown(e, D) {
    if (e.button !== 0 || !gz) return;
    e.preventDefault(); e.stopPropagation();
    const F = gz.F, el = D.el;
    el.setPointerCapture(e.pointerId);
    gz.active = D;
    controls.enabled = false;
    const G = { D, F, m0: groundPt(e.clientX, e.clientY), z0: lined(F) ? 0 : heightAt(e.clientX, e.clientY, F.c), res: null, key: '' };
    const move = ev => gripDrag(G, ev);
    const up = ev => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      controls.enabled = true;
      if (gTip) gTip.hidden = true;
      const done = () => { clearGhost3(); grips3d(); };
      if (ev.type !== 'pointerup' || !G.res) { done(); return; }
      if (F.site && G.res.bad) { app.toast(G.res.bad + ': the outline is as it was.'); done(); return; }
      if (!lined(F) && !GR.gripChanged(F, G.res)) { done(); return; }
      app.soon(() => { if (F.run) { if (D.k === 'e:m') app.bendRoute(F.id, D.at, G.res.to); else app.moveNode('fence', D.at, G.res.to); } else if (D.k === 'm') app.moveGate(G.res); else if (F.site) app.setOutline(G.res.which, G.res.pg); else app.grip(F.id, G.res); }, done);
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  function clearGhost3() {
    if (!gGhost) return;
    scene.remove(gGhost);
    gGhost.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    gGhost = null;
    requestRender();
  }
  function gripDrag(G, e) {
    const F = G.F, k = G.D.k;
    let res = null;
    if (F.run) {
      const m = groundPt(e.clientX, e.clientY);
      if (m && G.m0) {
        // On to the end of another piece near it, or a half metre
        const q = [G.D.at[0] + m[0] - G.m0[0], G.D.at[1] + m[1] - G.m0[1]], r = Math.round, near = !e.altKey && app.d.items.filter(i => i.type === 'fence' && i.id !== F.id).flatMap(i => NET.endsOf(i)).filter(v => Math.hypot(v[0] - G.D.at[0], v[1] - G.D.at[1]) > 0.1).find(v => Math.hypot(v[0] - q[0], v[1] - q[1]) < 1);
        const to = near || (e.altKey ? [r(q[0] * 100) / 100, r(q[1] * 100) / 100] : [r(q[0] * 2) / 2, r(q[1] * 2) / 2]), far = k === 'e:m' ? F.run : [F.run[k === 'e:0' ? 1 : 0]];
        res = { to, far, label: far.map(v => Math.hypot(v[0] - to[0], v[1] - to[1]).toFixed(1) + ' m').join(' and ') };
      }
    } else if (k === 'm') {
      const m = groundPt(e.clientX, e.clientY);
      if (m && G.m0) { const g = gateTo(app.d, F.id, [F.c[0] + m[0] - G.m0[0], F.c[1] + m[1] - G.m0[1]], e.altKey); res = Object.assign(g, { P: {}, c: g.p }); }
    } else if (F.site) {
      const m = groundPt(e.clientX, e.clientY), [kind, which, i] = k.split(':');
      if (m && G.m0) {
        const to = [G.D.at[0] + m[0] - G.m0[0], G.D.at[1] + m[1] - G.m0[1]];
        res = (kind === 'om' ? OL.cornerInsert : OL.cornerMove)(app.d.site, which, +i, to, e.altKey);
        if (res) res.which = which;
      }
    } else if (k === 'z') {
      const z = heightAt(e.clientX, e.clientY, F.c);
      if (z != null && G.z0 != null) res = GR.dragHeight(F, F.P[F.G.z.k], z - G.z0);
    } else {
      const m = groundPt(e.clientX, e.clientY);
      if (m) res = GR.dragPlan(F, k, m, { mid: e.altKey, free: e.altKey });
    }
    if (!res) return;
    G.res = res;
    const key = JSON.stringify(res);
    if (key !== G.key) {
      G.key = key;
      clearGhost3();
      if (F.site) {
        // The outline where it would go, flat on the ground (red when its sides would cross)
        gGhost = new T.Group();
        const ln = new T.LineSegments(outlineGeo([[res.pg, 0.06]]), new T.LineBasicMaterial({ color: res.bad ? cssColor('--negative', '#C0392B') : cssColor('--accent2', '#1F7F63'), depthTest: false, transparent: true, opacity: 1 }));
        ln.renderOrder = 6; ln.raycast = () => {};
        gGhost.add(ln);
        const D = G.D, q = res.pg[res.i];
        if (q) { D.p.set(q[0], q[1], 0.05); syncMarks(); }
      } else if (F.run) {
        // The piece where it would go, at its foot and its top
        gGhost = new T.Group();
        const ln = new T.LineSegments(outlineGeo(res.far.flatMap(q => [[[q, res.to], 0.06], [[q, res.to], F.H]])), new T.LineBasicMaterial({ color: cssColor('--accent2', '#1F7F63'), depthTest: false }));
        ln.renderOrder = 6; ln.raycast = () => {};
        gGhost.add(ln);
        G.D.p.set(res.to[0], res.to[1], 0.05); syncMarks();
      } else {
        try { gGhost = ghostOf({ S: layoutItem(app.d, GR.grippedItem(F.it, res)), ids: [F.id] }); } catch (err) { console.error(err); }
        if (gz.box) { gz.box.geometry.setAttribute('position', new T.Float32BufferAttribute(gripBox(F, res), 3)); }
        const after = frameAfter(F, res), nd = dotsOf(after);
        gz.Fv = after;
        for (const D of gz.dots) { const q = nd.find(x => x.k === D.k); if (q) D.p.copy(q.p); }
        syncMarks();
      }
      if (gGhost) scene.add(gGhost);
      requestRender();
    }
    if (!gTip) { gTip = document.createElement('div'); gTip.className = 'sdb-drop-tip'; host.appendChild(gTip); }
    const hr = host.getBoundingClientRect();
    gTip.hidden = !res.label;
    gTip.textContent = res.label || '';
    const ins = app.insets ? app.insets(host) : { r: 0 }, left = e.clientX + 16 + gTip.offsetWidth > hr.right - ins.r;
    gTip.style.left = (left ? e.clientX - hr.left - 16 - gTip.offsetWidth : e.clientX - hr.left + 16) + 'px';
    gTip.style.top = (e.clientY - hr.top - 30) + 'px';
  }

  /* Operating a switch: its moving parts (each prim with mv, geo.js: the blades, their heads and
     contacts, a pantograph's scissor) swing slowly from the old pose to the new one. The design
     changes at once (app.toggleSwitch), so the drawings and the merged model are already in the
     new state; the moving parts stay out of the merged model while they swing and are drawn each
     frame between the poses, then join the model where they stopped. */
  const SWING = 2800;                                                     // ms, a motor drive's pace
  const ease = u => 0.5 - 0.5 * Math.cos(Math.PI * u);                    // slow off, slow in
  let anim = null;
  function swinging(q) { return !!(anim && q.mv && q.o === anim.id); }
  function dropSwing(a) {
    if (!a) return;
    if (a.raf) cancelAnimationFrame(a.raf);
    if (a.group) { if (a.group.parent) a.group.parent.remove(a.group); a.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  }
  // ms: how long the swing takes (SWING; the audit slows it down to look at its frames)
  function operate(id, ms) {
    const R = app.S.els[id];
    if (!R || !R.P || !R.P.state) return;                                 // not a switch
    const prev = anim;
    anim = { id, f0: 0, f1: 0, t0: 0, raf: 0, group: null, ms: ms > 0 ? ms : SWING };
    dropSwing(prev);
    const r = app.toggleSwitch(id);                                       // lays out and rebuilds without the moving parts
    if (!r) { anim = null; if (prev) rebuild(true); return; }
    anim.f0 = r.from === 'open' ? 1 : 0; anim.f1 = r.to === 'open' ? 1 : 0; anim.t0 = performance.now();
    swingFrame();
  }
  function swingFrame() {
    const a = anim, now = performance.now();
    if (!a || !renderer || !model) return;
    a.raf = 0;
    const u = Math.min(1, Math.max(0, (now - a.t0) / a.ms)), f = a.f0 + (a.f1 - a.f0) * ease(u);
    if (a.group) { a.group.parent && a.group.parent.remove(a.group); a.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    const by = {};
    for (const q of app.S.prims) if (q.o === a.id && q.mv) { const n = movePrim(q, q.mv, q.mv.at, f); (by[matOf(n)] = by[matOf(n)] || []).push(n); }
    const grp = new T.Group();
    for (const m of Object.keys(by)) {
      const list = [];
      for (const q of by[m]) primGeoms(q, list);
      const g = mergeAll(list);
      if (!g) continue;
      const mesh = new T.Mesh(g, mat(m));
      mesh.castShadow = true; mesh.receiveShadow = true;
      grp.add(mesh);
    }
    a.group = grp;
    if (u < 1) {
      scene.add(grp);
      renderer.shadowMap.needsUpdate = true;
      requestRender();
      a.raf = requestAnimationFrame(swingFrame);
      return;
    }
    // Stopped: the parts join the model (picked as their switch) until the next rebuild merges them
    model.add(grp);
    for (const mesh of grp.children) picks.push({ mesh, cum: [[mesh.geometry.index ? mesh.geometry.index.count / 3 : mesh.geometry.attributes.position.count / 3, a.id]] });
    anim = null;
    renderer.shadowMap.needsUpdate = true;
    highlight();
  }

  /* A GLB of the model: one node per piece of equipment or plant, named, in glTF's y up.
     only (a list of owner ids) keeps just those pieces: the component pages' files are made
     this way, one piece on its own (substation-designer/_build/components-assets.mjs), with
     origin, the point of the plan that becomes the file's 0, 0, and plain. */
  async function exportGLB(opts = {}) {
    const only = opts.only ? new Set(opts.only) : null;
    await loadThree();
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    const root = new T.Group();
    root.name = opts.name || app.d.meta.title || 'Substation';
    root.rotation.x = -Math.PI / 2;
    const byOwner = new Map();
    // (each sign and plate with its own picture, as the view shows it)
    picsFrom(app);
    for (const q of app.S.prims) {
      const o = q.o || 'site';
      if (only && !only.has(o)) continue;
      if (!byOwner.has(o)) byOwner.set(o, {});
      const g = byOwner.get(o), k = q.pic ? picKey(q) : matOf(q);
      (g[k] = g[k] || []).push(q);
    }
    const mats = {};
    // The same materials as the view (their canvas textures go into the file too); the fence
    // panel is cut out with a mask, which every glTF viewer draws. The finer meshes keep blending: a mask
    // drops wires thinner than half a pixel
    // Keep cutouts and printed faces even in a compact component GLB.
    const textured = m => isNet(m) || isPic(m);
    const plainMat = m => { const s = MAT[m] || MAT.alu, M = new T.MeshStandardMaterial({ color: new T.Color(s.c), roughness: s.r != null ? s.r : 0.6, metalness: s.m || 0 }); M.name = m === 'strand' ? 'cond' : m; return M; };
    const matFor = m => mats[m] || (mats[m] = isPic(m) ? picMat(m) : opts.plain && !isNet(m) ? plainMat(m) : (() => { const M = makeMat(m); if (m === 'fence') { M.transparent = false; M.alphaTest = 0.4; M.depthWrite = true; } return M; })());
    for (const [o, ms] of byOwner) {
      const node = new T.Group();
      node.name = app.nameOf(o);
      for (const m of Object.keys(ms)) {
        const list = [];
        for (const q of ms[m]) primGeoms(q, list);
        let g = mergeAll(list);
        if (!g) continue;
        if (opts.origin) g.translate(-opts.origin[0], -opts.origin[1], 0);   // that point of the plan at 0, 0
        if (opts.plain && !textured(m)) { g.deleteAttribute('uv'); g = BGU.mergeVertices(g, 1e-4); }
        const mesh = new T.Mesh(g, matFor(m));
        mesh.name = node.name + ' ' + (isPic(m) ? (PICS.get(m) || {}).k === 'np' ? 'rating plate' : 'sign' : m);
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

  /* A picture for a report: { from: [direction], pts: [what to fill it with], room } or { eye, target },
     with the roofs and the rolling sphere on or off.
     The canvas holds it until the next one is taken. dry: only the camera is put in its place. */
  function shoot(o) {
    if (roofs !== (o.roofs !== false) || rsOn !== !!o.rs) { roofs = o.roofs !== false; rsOn = !!o.rs; rebuild(true); }
    camera.fov = o.fov || 38; camera.updateProjectionMatrix();
    if (o.eye) place(o.target, o.eye); else aim(o.pts, o.from, o.room || [-1, 1, -1, 1]);
    nearPlane(); nearFar();
    if (!o.dry) renderer.render(scene, camera);
    return renderer.domElement;
  }
  /* Which of the last picture is what these owners are: the same view with them white and all else black, for
     report/shots.js to light them by, w pixels wide in the lower left corner of the canvas. through: as if
     nothing stood in front of them. */
  function mask(ids, w, through = false) {
    const W = host.clientWidth, k = w / renderer.domElement.width, set = new Set(ids), solid = [], net = [], pos = [], own = new T.Scene(), made = [];
    for (const q of app.S.prims) {
      if (!set.has(q.o) || q.planOnly || q.only2d || q.L === 'tl' || isRotor(q) || swinging(q) || (!roofs && q.lid)) continue;
      (isNet(matOf(q)) ? net : solid).push(...geomsOf(q));
      if (q.k === 'ins') solid.push(...farOf(q));
      if (q.k === 'tube' && (q.m === 'cond' || q.m === 'steelw')) for (let i = 0; i + 1 < q.pts.length; i++) pos.push(...q.pts[i], ...q.pts[i + 1]);
    }
    // (a fence's mesh is seen through, so it is lit less and hides nothing)
    [[net, 0x6a6a6a, 0], [solid, 0xffffff, 1]].forEach(([l, color, order]) => {
      const g = l.length && mergeKept(l, false, false);
      if (!g) return;
      const m = new T.Mesh(g, new T.MeshBasicMaterial({ color, toneMapped: false, fog: false, depthWrite: !!order, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.renderOrder = order; own.add(m); made.push(g, m.material);
    });
    if (pos.length) { const g = new L2.Geo(), m = new L2.Mat({ color: 0xffffff, linewidth: 1.6, worldUnits: false, toneMapped: false }); g.setPositions(pos); m.resolution.set(host.clientWidth || 1, host.clientHeight || 1); const l = new L2.Seg(g, m); l.frustumCulled = false; l.renderOrder = 1; own.add(l); made.push(g, m); }
    const dark = new T.MeshBasicMaterial({ color: 0, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 }), off = [], bg = scene.background;
    const hide = o => { if (o && o.visible) { o.visible = false; off.push(o); } };
    // (what is thin or see-through hides nothing either)
    if (through) { hide(model); hide(ground.g); } else { for (const o of model.children) if (o.isLineSegments2) hide(o); for (const [k, e] of mCache) if (isNet(plainKey(k.split('#')[0]))) hide(e.mesh); if (fans) hide(fans.group); }
    scene.background = new T.Color(0); scene.overrideMaterial = dark;
    renderer.setViewport(0, 0, W * k, host.clientHeight * k);
    renderer.render(scene, camera);
    renderer.autoClear = false; renderer.render(own, camera); renderer.autoClear = true;
    renderer.setViewport(0, 0, W, host.clientHeight);
    scene.background = bg; scene.overrideMaterial = null;
    for (const o of off) o.visible = true;
    for (const o of made) o.dispose();
    dark.dispose();
    return renderer.domElement;
  }
  // Done with (a view for pictures): the browser keeps few drawing contexts, so this one is given back
  function dispose() {
    hide(); cancelAnimationFrame(raf); raf = 0;
    if (ro) ro.disconnect();
    if (!renderer) return;
    for (const e of mCache.values()) e.mesh.geometry.dispose();
    mCache.clear(); gCache = new WeakMap(); rsFree();
    renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); renderer = null;
  }

  const api = { show, hide, shoot, mask, dispose, rebuild, prepare, leave: () => { leaving = true; }, get stale() { return !!renderer && !warming && !!built && built !== app.rev; },
    // (stale by a few pieces: brought up to date in a moment, where a whole model is built by show() with its own progress)
    get behind() { return this.stale && unbuilt() <= 1500; }, highlight, fit, look, lookAgain, preset, operate, exportGLB, snapshot, setRoofs, get roofs() { return roofs; }, setRs, get rs() { return rsOn; }, get shown() { return shown; },
    // The fans, for the audit: how many there are, whether they are being turned and how far they have gone
    get fans() { return { n: fans ? fans.n : 0, turning: !!fanRaf, ms: fanMs, at: fans ? fans.sets.flatMap(e => e.at.map(f => [f.c.x, f.c.y, f.c.z])) : [] }; },
    get cam() { return camName; }, set onCam(fn) { onCam = fn; }, get walking() { return walking; },
    // Where the figure is and what it faces (for the audit)
    walkInfo: () => walking ? { at: walker && walker.root.parent ? [walker.root.position.x, walker.root.position.y, wz] : null, face: [controls.target.x - camera.position.x, controls.target.y - camera.position.y], focus: focus ? focus.o : null, gate: Object.fromEntries(gateOpen), flying: !!fly, dims: dimsOn, dist: camD, kind, drive: V && { ...V } } : null };
  app.view3d = api;
  return api;
}
