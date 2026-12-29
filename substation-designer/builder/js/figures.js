/* The figures of the 3D view's walk (view3d.js): a person in a blue safety helmet, a car, a truck
   and a tractor with an empty 40 ft trailer. This module comes in the first time Walk is asked for,
   and each figure's model (models/) the first time that figure is, never before.

   The person is one skinned mesh with idle, walk and run clips, the helmet with the circled A drawn
   here and riding on the head bone. A vehicle is a few pieces to draw: its bodies and wheels, all in
   one material that reads colour, gloss and lamps from a strip of swatches (palette); and its livery,
   the mark, Adjiebrotot Power and the tagline, drawn on a canvas (livery) rather than shipped as a
   picture, so it is sharp and costs no download. Both weather through one small picture of grime that
   the vehicles share (grimed), where each model says dirt gathers.

   Every figure's frame: metres, z up, facing -y at yaw 0, the ground at 0. A vehicle's origin is the
   middle of its rear axles, the point that never slides sideways, so it turns as a vehicle does
   (drive.js). */

import { drawLogo } from './plates.js';
import { DRIVE } from './drive.js';

const GRIME = 'grime.webp';
const FILES = { man: 'person.glb', car: 'car.glb', truck: 'truck.glb', ctruck: 'container-truck.glb' };

let loader = null, tools = null;
const loads = new Map();
/* The figure of a kind, its model fetched once: { kind, root, yaw } and, for the person, { mixer,
   act, w }, for a vehicle, { spec, pose }. */
export function loadFigure(T, kind) {
  if (!loads.has(kind)) loads.set(kind, (async () => {
    if (!loader) { const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); loader = new GLTFLoader(); }
    const at = f => new URL('../models/' + f, import.meta.url).href, vehicle = kind !== 'man';
    // What every vehicle needs and the person does not
    if (vehicle && !tools) tools = Promise.all([import('three/addons/libs/meshopt_decoder.module.js'), new T.TextureLoader().loadAsync(at(GRIME))]).then(([{ MeshoptDecoder }, pic]) => {
      loader.setMeshoptDecoder(MeshoptDecoder);
      pic.wrapS = pic.wrapT = T.RepeatWrapping; pic.anisotropy = 4; dirt = pic;
    }).catch(e => { tools = null; throw e; });
    if (vehicle) await tools;
    const gltf = await loader.loadAsync(at(FILES[kind]));
    return kind === 'man' ? makePerson(T, gltf) : makeVehicle(T, gltf, kind);
  })().catch(e => { loads.delete(kind); throw e; }));
  return loads.get(kind);
}

// glTF is y up, the scene z up
function stand(T, body) {
  const upright = new T.Group(), root = new T.Group();
  upright.rotation.x = Math.PI / 2;
  upright.add(body); root.add(upright);
  root.updateMatrixWorld(true);
  return root;
}
/* A soft shadow on the ground, w wide and l long about y: the sun's shadow map is drawn only when the
   model changes, so nothing that moves is in it. e: how much of its width fades out. */
function blob(T, w, l, y, e, dark) {
  const n = 64, cv = document.createElement('canvas'), W = Math.round(n * Math.min(1, w / l)) || 1; cv.width = W; cv.height = n;
  const c = cv.getContext('2d'), im = c.createImageData(W, n), s = l / n, u = x => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  for (let j = 0; j < n; j++) for (let i = 0; i < W; i++) {
    const dx = Math.min(i + 0.5, W - i - 0.5) * w / W, dy = Math.min(j + 0.5, n - j - 0.5) * s;
    im.data[(j * W + i) * 4 + 3] = 255 * dark * u(dx / e) * u(dy / e);
  }
  c.putImageData(im, 0, 0);
  const m = new T.Mesh(new T.PlaneGeometry(w, l), new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.position.set(0, y, 0.02); m.renderOrder = 2; m.name = 'shadow';
  return m;
}

function makePerson(T, gltf) {
  const body = gltf.scene, root = stand(T, body);
  body.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false; o.receiveShadow = true;
    // (the hair lies close on the head: its thin edge blends into the skin, and it needs no sorting)
    if (o.material.transparent || o.material.alphaTest) { o.material.transparent = o.material.depthWrite = true; o.material.alphaTest = 0.06; }
  });
  const bone = n => body.getObjectByName('mixamorig' + n) || body.getObjectByName('mixamorig:' + n);   // the loader drops the colon
  const top = bone('HeadTop_End'), head = bone('Head');
  if (head && top) {
    const hat = helmet(T), tp = top.getWorldPosition(new T.Vector3());
    hat.scale.multiplyScalar(0.93);
    hat.position.set(tp.x, tp.y, tp.z - 0.072);
    hat.updateMatrixWorld(true);
    head.attach(hat);
  }
  root.add(blob(T, 0.9, 0.9, 0, 0.45, 0.45));
  root.traverse(o => { o.raycast = () => {}; });
  const mixer = new T.AnimationMixer(body), act = {};
  for (const n of ['idle', 'walk', 'run']) {
    const clip = T.AnimationClip.findByName(gltf.animations, n);
    if (!clip) continue;
    act[n] = mixer.clipAction(clip);
    act[n].play();
    act[n].setEffectiveWeight(n === 'idle' ? 1 : 0);
  }
  mixer.update(0);
  return { kind: 'man', root, yaw: 0, mixer, act, w: { idle: 1, walk: 0, run: 0 } };
}
/* A safety helmet in blue: a shell a little longer than wide, a ridge from the back over the crown (stopping short of the logo), a short
   peak at the front, and the circled A on its brow. Built z up, facing -y, its base at 0. */
function helmet(T) {
  const r = 0.122, g = new T.Group();
  const shell = new T.MeshStandardMaterial({ color: 0x1565c0, roughness: 0.32, metalness: 0 });
  const zUp = geo => geo.rotateX(Math.PI / 2);   // y up as three.js builds it, to z up
  const dome = new T.Mesh(zUp(new T.SphereGeometry(r, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2)), shell);
  const ridge = new T.Mesh(new T.TorusGeometry(r, r * 0.07, 8, 24, Math.PI * 0.55).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), shell);
  const rim = new T.Mesh(zUp(new T.CylinderGeometry(r * 1.05, r * 1.08, r * 0.1, 40, 1, true)), shell);
  rim.position.z = r * 0.02;
  const peak = new T.Mesh(zUp(new T.CylinderGeometry(r * 1.0, r * 1.02, r * 0.05, 40, 1, false, -Math.PI * 0.38, Math.PI * 0.76)), shell);
  peak.scale.set(1.08, 1.45, 1); peak.position.set(0, -r * 0.02, -r * 0.02);
  rim.material = peak.material = new T.MeshStandardMaterial({ color: 0x1565c0, roughness: 0.32, side: T.DoubleSide });
  // The logo: a patch of a slightly larger sphere, as wide as it is tall where it sits
  const tc = 1.02, half = 0.34, lg = new T.SphereGeometry(r * 1.006, 24, 12, Math.PI / 2 - half / Math.sin(tc), 2 * half / Math.sin(tc), tc - half, 2 * half);
  const logo = new T.Mesh(zUp(lg), new T.MeshStandardMaterial({ map: logoTexture(T), transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  g.add(dome, ridge, rim, peak, logo);
  g.scale.set(1, 1.12, 1);
  return g;
}
// The Adjie Brotools mark (logos/logo.svg) in a white ring
function logoTexture(T) {
  const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const c = cv.getContext('2d');
  c.scale(n / 680, n / 680);
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(340, 340, 338, 0, Math.PI * 2); c.fill();
  c.translate(340, 340); c.scale(0.84, 0.84); c.translate(-340, -340);
  c.fillStyle = '#0052cc'; c.beginPath(); c.arc(340, 340, 300, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#ffffff'; c.lineWidth = 46;
  c.stroke(new Path2D('M242 570A250 250 0 0 1 234 113A250 250 0 0 1 446 113A250 250 0 0 1 438 570'));
  c.lineWidth = 42; c.lineCap = 'round';
  c.beginPath(); c.moveTo(113, 354); c.lineTo(567, 354); c.stroke();
  const t = new T.CanvasTexture(cv);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/* What a vehicle is painted and made of: colour, roughness, metalness and how much it glows, in the
   order of models/README.md. A model's points carry which of them in the whole part of 32 u, how
   dirty the spot gets in the rest of it, and how open it is to the light in v. */
const SWATCH = [
  ['#eceff1', 0.26, 0], ['#0b4bb3', 0.26, 0], ['#17191b', 0.62, 0], ['#25282c', 0.58, 0.1],
  ['#0d1418', 0.05, 0.2], ['#b9bec4', 0.36, 0.85], ['#17181a', 0.92, 0], ['#59626b', 0.16, 0.85],
  ['#a30d17', 0.12, 0, 0.18], ['#e87d10', 0.16, 0, 0.18], ['#eeeee8', 0.45, 0], ['#7b8086', 0.55, 0.6],
  ['#b9121c', 0.3, 0], ['#d3d7da', 0.34, 0.7], ['#08090a', 0.42, 0], ['#e6ad0c', 0.45, 0],
  ['#f4f8ff', 0.2, 0, 0.9], ['#dfe3e7', 0.1, 1], ['#0c0d0e', 0.95, 0], ['#aebfca', 0.05, 0.55, 0.12],
  ['#a51a20', 0.45, 0.1], ['#0f489f', 0.42, 0],
];
let paint = null, sign = null, dirt = null;
/* The grime over a vehicle: dust that settles where the model says a spot gets dirty, broken up by
   the blotches, splashes and runs of one small picture that repeats (models/grime.webp), so it stays
   sharp close by. It is laid along the face's nearest axis, in metres. */
function grimed(T, m, head, amount) {
  m.onBeforeCompile = s => {
    s.uniforms.grime = { value: dirt };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vFace = normal;');
    let f = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D grime; varying vec3 vAt, vFace;`);
    const put = (chunk, code) => { f = f.replace('#include <' + chunk + '>', code); };
    put('map_fragment', head + `
      vec3 ax = abs(vFace); vec2 gu, gx, gy; vec3 px = dFdx(vAt), py = dFdy(vAt); bool lid = ax.y > max(ax.x, ax.z);
      if (lid) { gu = vAt.xz; gx = px.xz; gy = py.xz; } else if (ax.x > ax.z) { gu = -vAt.zy; gx = -px.zy; gy = -py.zy; } else { gu = -vAt.xy; gx = -px.xy; gy = -py.xy; }
      vec3 g1 = textureGrad(grime, gu * 0.41, gx * 0.41, gy * 0.41).rgb, g2 = textureGrad(grime, gu * 1.73 + 0.31, gx * 1.73, gy * 1.73).rgb;
      float gn = g1.r * 0.62 + g2.r * 0.38;
      ` + amount + `
      float dust = clamp(max(smoothstep(0.34, 1.05, wear * 1.25 + (gn - 0.5) * mix(0.95, 0.5, dark)) * 0.86, wear * mix(0.42, 0.75, dark) * (0.35 + gn))
        + smoothstep(0.42, 0.75, g2.g + g1.g * 0.35) * smoothstep(0.16, 0.6, wear) * 0.42
        + (lid ? 0.0 : g1.b * 0.30 * smoothstep(0.02, 0.35, wear)), 0.0, 0.92);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.97 + 0.06 * g2.r), mix(vec3(0.115, 0.098, 0.078), vec3(0.30, 0.262, 0.212), 0.25 + 0.75 * gn) * mix(1.0, 0.55, dark), dust);`);
    put('roughnessmap_fragment', 'float roughnessFactor = mix(clamp(stuff.x + (gn - 0.5) * 0.10, 0.04, 1.0), 0.95, dust);');
    put('metalnessmap_fragment', 'float metalnessFactor = stuff.y * (1.0 - dust);');
    put('emissivemap_fragment', 'totalEmissiveRadiance = diffuseColor.rgb * stuff.z * (1.0 - dust);');
    // The sun is not shadowed on a figure (its map holds only what stands still): what is deep in is dark
    put('aomap_fragment', `reflectedLight.indirectDiffuse *= open; reflectedLight.directDiffuse *= smoothstep(0.08, 0.5, open); reflectedLight.directSpecular *= smoothstep(0.2, 0.6, open);
      reflectedLight.indirectSpecular *= clamp(pow(saturate(dot(geometryNormal, geometryViewDir)) + open, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + open, 0.0, 1.0);`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => head;
  return m;
}
function palette(T) {
  if (paint) return paint;
  const n = SWATCH.length, d = new Uint8Array(n * 8), c = new T.Color(), lin = Array(n).fill(0).map((_, i) => { c.set(SWATCH[i][0]); return [c.r, c.g, c.b]; });
  // Two rows of a strip, read by place: the colour (its root, for the darks), then what it is made of
  SWATCH.forEach(([, r, m, e = 0], i) => { for (let k = 0; k < 3; k++) d[4 * i + k] = Math.round(Math.sqrt(lin[i][k]) * 255); d.set([Math.round(r * 255), Math.round(m * 255), Math.round(e * 255), 255], 4 * (n + i)); d[4 * i + 3] = 255; });
  const strip = new T.DataTexture(d, n, 2); strip.needsUpdate = true;
  paint = grimed(T, new T.MeshStandardMaterial({ map: strip, emissive: 0xffffff }), `
      float at = vMapUv.x * 32.0; int sw = int(at);
      vec3 stuff = texelFetch(map, ivec2(sw, 1), 0).rgb, tint = texelFetch(map, ivec2(sw, 0), 0).rgb; diffuseColor.rgb = tint * tint;
      float open = vMapUv.y, dark = sw == 2 || sw == 3 || sw == 6 || sw == 18 ? 1.0 : 0.0;`, `
      float wear = clamp((fract(at) - 0.04) / 0.92, 0.0, 1.0);
      // Working steel: its paint chipped to primer and rust
      if (sw == 21 || sw == 11) { float ch = smoothstep(0.66, 0.74, g2.r * 0.55 + g1.r * 0.35 + g2.g * 0.5 + (lid ? 0.10 : 0.0)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.115, 0.045, 0.02), vec3(0.20, 0.10, 0.055), g2.r), ch * 0.85); stuff.xy = mix(stuff.xy, vec2(0.9, 0.1), ch); }`);
  return paint;
}
/* The livery: the circled A with its bolt in the left square, the name and the tagline beside it.
   The models' livery pieces take the whole of it, or that square alone. */
function livery(T) {
  if (sign) return sign;
  const W = 2048, H = 352, cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = W; cv.height = H;
  drawLogo(c, H / 2, H / 2, H / 2 - 8);
  const line = (s, font, px, y, col) => {
    const f = p => { c.font = font + ' ' + p + 'px Arial, Helvetica, sans-serif'; return c.measureText(s).width; }, w = f(px), room = W - H - 56;
    if (w > room) f(px * room / w);
    c.fillStyle = col; c.fillText(s, H + 40, y);
  };
  c.textBaseline = 'alphabetic';
  line('Adjiebrotot Power', 'bold', 240, 184, '#0a3d91');
  line('Tot-tally energising', 'italic bold', 132, 318, '#3a4048');
  const t = new T.CanvasTexture(cv);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; t.premultiplyAlpha = true;
  // (it weathers with the panel it is on: dusty low down, its film scuffed here and there)
  return (sign = grimed(T, new T.MeshStandardMaterial({ map: t, emissive: 0xffffff, transparent: true, premultipliedAlpha: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), `
      vec4 film = texture2D(map, vMapUv); diffuseColor = vec4(film.rgb / max(film.a, 0.01), film.a); vec3 stuff = vec3(0.34, 0.0, 0.0); float open = 0.9, dark = 0.0;`, `
      float wear = 0.06 + 0.34 * (1.0 - smoothstep(0.3, 1.3, vAt.y)); diffuseColor.a *= 1.0 - 0.55 * smoothstep(0.62, 0.9, g2.g + g1.g * 0.3);`));
}
// A model's points are small integers its node scales: written out in metres, which the grime is laid in
function metres(T, o) {
  const g = o.geometry, k = g.attributes.position;
  if (!g.userData.metres) {
    const v = new T.Vector3(), a = new Float32Array(k.count * 3);
    o.updateMatrix();
    for (let i = 0; i < k.count; i++) v.fromBufferAttribute(k, i).applyMatrix4(o.matrix).toArray(a, i * 3);
    g.setAttribute('position', new T.BufferAttribute(a, 3)); g.boundingSphere = g.boundingBox = null; g.computeBoundingSphere(); g.userData.metres = true;
  }
  o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1);
}
function makeVehicle(T, gltf, kind) {
  const spec = DRIVE[kind], body = gltf.scene, root = stand(T, body), fig = { kind, root, yaw: 0, spec, steer: [], spin: [], trailer: null };
  body.traverse(o => {
    // A wheel turns on its axle inside its own steering: y, then x
    if (/^(steer|spin)/.test(o.name)) { o.userData.side = new T.Euler().setFromQuaternion(o.quaternion, 'YXZ').y; o.rotation.order = 'YXZ'; (o.name.startsWith('steer') ? fig.steer : fig.spin).push(o); }
    if (o.name === 'trailer') fig.trailer = o;
    if (!o.isMesh) return;
    metres(T, o);
    const sg = o.material.name === 'livery';
    o.material = sg ? livery(T) : palette(T);
    o.receiveShadow = true;
    if (sg) o.renderOrder = 3;
  });
  const e = 0.55, W = 2 * spec.w + 0.5;
  root.add(blob(T, W, spec.f + spec.b + 0.5, (spec.b - spec.f) / 2, e, 0.62));
  if (fig.trailer) {
    const s = blob(T, W, spec.t.b + spec.t.f + 0.5, (spec.t.b - spec.t.f) / 2, e, 0.55), up = new T.Group();
    up.rotation.x = -Math.PI / 2; up.add(s); fig.trailer.add(up);
  }
  root.traverse(o => { o.raycast = () => {}; });
  fig.pose = (a, d, t, up) => poseVehicle(fig, a, d, t, up);
  return fig;
}
/* Pose a vehicle: the front wheels turned by a, every wheel rolled on by d metres, the trailer
   standing at yaw t to the tractor and level while the tractor climbs by up. */
function poseVehicle(fig, a, d, t, up) {
  const turn = (o, st) => {
    const u = o.userData;
    u.roll = ((u.roll || 0) + d / fig.spec.r) % (Math.PI * 2);
    o.rotation.set(Math.abs(u.side) > 1 ? -u.roll : u.roll, u.side + st, 0);   // (the wheels of one side are the other's turned about)
  };
  for (const o of fig.steer) turn(o, a);
  for (const o of fig.spin) turn(o, 0);
  if (fig.trailer) fig.trailer.rotation.set(up, t, 0);
}
