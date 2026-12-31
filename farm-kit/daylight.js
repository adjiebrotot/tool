/* The light the farms stand in and the ground it falls on, as the Substation Designer lights a yard: one sun with
   sharp shadows, a sky the metal reflects, and soil and crushed rock that keep their grain down to the boots.

     const L = daylight(R, scene, { up: 'z', dir })   L.theme('day' | 'night')   L.dir
     L.follow(target, half, tall)                     the shadows cover this far round a place; true when redrawn
     ready(R, scene, cam)                             its shaders, before the first picture
     soil({ map, tint, tex, tile, up })               a ground material: broad colour from map, grain from tex */
import { T, makeEnv, texture, canvasTex, rng } from '../substation-designer/builder/js/mesh.js';

// A paler sky than over a yard: across open country a deep one turns every shadow blue
const ZENITH = [0.42, 0.52, 0.68];
const LOOK = { day: { sun: 2.55, hemi: 0.5, env: 0.66 }, night: { sun: 1.5, hemi: 0.3, env: 0.42 } };
export function daylight(R, scene, { up = 'z', dir, size = 4096 } = {}) {
  R.outputColorSpace = T.SRGBColorSpace; R.toneMapping = T.NeutralToneMapping; R.toneMappingExposure = 1;
  R.shadowMap.enabled = true; R.shadowMap.autoUpdate = false; R.shadowMap.type = T.PCFSoftShadowMap;
  const sun = new T.DirectionalLight(0xfff3e0, 2.6), hemi = new T.HemisphereLight(0xdfe9ff, 0x6a675c, 0.35), at = new T.Vector3(Infinity, 0, 0), L = { sun, hemi, dir: dir.clone().normalize() };
  if (up === 'z') hemi.position.set(0, 0, 1);
  const side = Math.min(size, R.capabilities.maxTextureSize); sun.shadow.mapSize.set(side, side); sun.castShadow = true;
  let half = 0, env = null;
  scene.add(sun, hemi, sun.target);
  L.aim = d => { L.dir.copy(d).normalize(); if (env) env.dispose(); scene.environment = env = makeEnv(R, L.dir, up, ZENITH); at.x = Infinity; };
  L.theme = k => { const q = LOOK[k] || LOOK.day; sun.intensity = q.sun; hemi.intensity = q.hemi; scene.environmentIntensity = q.env; };
  /* A map that covers just what is looked at, moved in steps: it is drawn again only once the view has gone a fifth
     of its width, and its bias follows the size of its cells, so a bolt and a hill both throw a clean shadow. */
  L.follow = (target, want, tall = 0, now = false) => {
    if (!now && half && Math.abs(half - want) < half * 0.2 && at.distanceTo(target) < half * 0.22) return false;
    half = want; at.copy(target);
    const c = sun.shadow.camera, far = half * 1.5 + tall + 60;
    sun.target.position.copy(target); sun.position.copy(target).addScaledVector(L.dir, far); sun.target.updateMatrixWorld();
    c.left = c.bottom = -half; c.right = c.top = half; c.near = 1; c.far = 2 * far; c.updateProjectionMatrix();
    const cell = 2 * half / side; sun.shadow.bias = -Math.max(0.02, cell * 0.9) / (2 * far); sun.shadow.normalBias = Math.max(0.015, cell * 0.8);
    R.shadowMap.needsUpdate = true;
    return true;
  };
  L.dispose = () => { if (env) env.dispose(); sun.shadow.dispose(); };
  L.aim(L.dir); L.theme('day');
  return L;
}

/* Make the shaders of what is in view ready beside the page, not in its way. A browser that cannot makes them as they are first drawn. */
export const ready = (R, scene, cam) => R.extensions.has('KHR_parallel_shader_compile') ? R.compileAsync(scene, cam).catch(() => {}) : Promise.resolve();

/* The mean of a texture as the light sees it, so its grain can be laid over any colour without changing it */
const MEAN = new Map();
function mean(kind) {
  if (MEAN.has(kind)) return MEAN.get(kind);
  const src = (kind === 'patch' ? patch() : texture(kind)).image, c = document.createElement('canvas'), n = c.width = c.height = 128, x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n).data, s = [0, 0, 0], q = new T.Color();
  for (let i = 0; i < d.length; i += 4) { q.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, T.SRGBColorSpace); s[0] += q.r; s[1] += q.g; s[2] += q.b; }
  const v = new T.Vector3(...s.map(v => v / (n * n))); MEAN.set(kind, v);
  return v;
}
// Soft light and dark patches, for the variation between one stride of ground and the next
let patches = null;
function patch() {
  if (patches) return patches;
  patches = canvasTex(256, (c, n) => {
    const r = rng(41); c.fillStyle = '#c0c0c0'; c.fillRect(0, 0, n, n);
    for (const [count, size, a] of [[70, 46, 0.1], [260, 17, 0.12], [900, 6, 0.13]]) for (let i = 0; i < count; i++) {
      const x = r() * n, y = r() * n, q = size * (0.5 + r()), v = r() < 0.5 ? 0 : 255;
      for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) {
        if (x + ox < -q || x + ox > n + q || y + oy < -q || y + oy > n + q) continue;
        const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, q); g.addColorStop(0, `rgba(${v},${v},${v},${a})`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); c.fillStyle = g; c.fillRect(x + ox - q, y + oy - q, 2 * q, 2 * q);
      }
    }
  });
  return patches;
}
/* Ground drawn from one broad picture (a few metres a pixel) would be a smear up close. Its grain comes from a small
   texture laid over it twice, once turned and larger so no tile is seen to repeat, under soft patches wider still. edge: the alpha
   across a strip or a pad comes with its vertices, so stone thins out into the grass. */
export function soil({ map = null, colors = false, tint = 0xffffff, tex = 'grass', tile = 2.6, up = 'z', grain = 1, blotch = 0.32, edge = false, ...o }) {
  const m = new T.MeshStandardMaterial({ color: tint, map, vertexColors: colors, roughness: 1, metalness: 0, transparent: edge, ...o }), k = mean(tex), kp = mean('patch');
  m.envMapIntensity = 1;
  m.onBeforeCompile = s => {
    s.uniforms.fkGrain = { value: texture(tex) }; s.uniforms.fkMean = { value: k }; s.uniforms.fkPatch = { value: patch() }; s.uniforms.fkPatchMean = { value: kp.x }; s.uniforms.fkTile = { value: new T.Vector3(1 / tile, grain, blotch) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFk;' + (edge ? '\nattribute float edge;\nvarying float vEdge;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 fkW = modelMatrix * vec4(transformed, 1.0);\nvFk = ' + (up === 'z' ? 'fkW.xy' : 'vec2(fkW.x, -fkW.z)') + ';' + (edge ? '\nvEdge = edge;' : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFk;\nuniform sampler2D fkGrain;\nuniform sampler2D fkPatch;\nuniform float fkPatchMean;\nuniform vec3 fkMean;\nuniform vec3 fkTile;' + (edge ? '\nvarying float vEdge;' : ''))
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 fkP = vFk * fkTile.x;
        // (the grain and each size of patch fade out before their repeats are small enough to be seen side by side)
        float fkPx = length(fwidth(vFk)) + 1e-4, fkFar = smoothstep(0.012, 0.09, fkPx * fkTile.x);
        vec3 fkA = mix(texture2D(fkGrain, fkP).rgb / fkMean, vec3(1.0), fkFar);
        vec3 fkB = mix(texture2D(fkGrain, mat2(0.8, 0.6, -0.6, 0.8) * fkP * 0.61).rgb / fkMean, vec3(1.0), fkFar);
        float fkC = mix(texture2D(fkPatch, mat2(0.6, -0.8, 0.8, 0.6) * vFk / 23.0).r / fkPatchMean, 1.0, smoothstep(0.15, 0.7, fkPx));
        float fkD = mix(texture2D(fkPatch, mat2(0.28, 0.96, -0.96, 0.28) * vFk / 170.0).r / fkPatchMean, 1.0, smoothstep(1.1, 5.0, fkPx));
        float fkE = texture2D(fkPatch, mat2(0.7, 0.714, -0.714, 0.7) * vFk / 1370.0).r / fkPatchMean;
        vec3 fkG = mix(vec3(1.0), (0.62 * fkA + 0.38 * fkB) * mix(1.0, fkC, fkTile.z) * mix(1.0, fkD * fkE, 0.6 * fkTile.z), fkTile.y);
        diffuseColor.rgb *= fkG;` + (edge ? `
        diffuseColor.a *= smoothstep(0.02, 0.6, vEdge * (0.55 + 0.75 * dot(fkA, vec3(0.333))));` : ''));
  };
  m.customProgramCacheKey = () => 'soil' + up + edge;
  return m;
}

// Free what a renderer that is going away holds of the grain; another one sends its own again
export function release() { for (const k of MEAN.keys()) (k === 'patch' ? patch() : texture(k)).dispose(); }

/* ── Crushed rock laid on the ground ── z up, in the scene's metres */
// Level pads: [{ x, y, z, l, w, a (radians) }], their edges thinning out over the last metre
export function apron(list, feather = 1.1) {
  const P = [], E = [], C = [], I = [];
  for (const { x, y, z, l, w, a = 0 } of list) {
    const n0 = P.length / 3, c = Math.cos(a), s = Math.sin(a), f = Math.min(feather, l / 4, w / 4), side = h => [[-h / 2 - f, 0], [-h / 2 + f * 0.7, 1], [h / 2 - f * 0.7, 1], [h / 2 + f, 0]];
    for (const [v, e] of side(w)) for (const [u, d] of side(l)) { P.push(x + u * c - v * s, y + u * s + v * c, z); E.push(e * d); C.push(1, 1, 1); }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const q = n0 + 4 * j + i; I.push(q, q + 1, q + 5, q, q + 5, q + 4); }
  }
  return laid(P, E, C, I);
}
/* Yards built up level: [{ x, y, z, l, w, a, ground(u, v) }], the banks falling away at 1 in 2 to the ground, whose
   height ground gives at a place in the yard's own metres. */
export function platform(list) {
  const P = [], C = [], I = [];
  for (const { x, y, z, l, w, a = 0, ground } of list) {
    const c = Math.cos(a), s = Math.sin(a), put = (u, v, h, k) => { P.push(x + u * c - v * s, y + u * s + v * c, h); C.push(k, k * 0.985, k * 0.96); return P.length / 3 - 1; }, X = l / 2, Y = w / 2;
    const top = [[-X, -Y], [X, -Y], [X, Y], [-X, Y]].map(([u, v]) => put(u, v, z, 1)); I.push(top[0], top[1], top[2], top[0], top[2], top[3]);
    for (const [u0, v0, u1, v1, nx, ny] of [[-X, -Y, X, -Y, 0, -1], [X, -Y, X, Y, 1, 0], [X, Y, -X, Y, 0, 1], [-X, Y, -X, -Y, -1, 0]]) {
      const n = Math.max(2, Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 6)); let last = null;
      for (let i = 0; i <= n; i++) {
        const f = i / n, u = u0 + (u1 - u0) * f, v = v0 + (v1 - v0) * f, fall = Math.max(0.15, z - ground(u, v)), out = Math.min(9, fall * 2), e = (2 * f - 1) * out, q = [u + nx * out - ny * e, v + ny * out + nx * e];
        const now = [put(u, v, z, 0.95), put(q[0], q[1], Math.min(z - 0.1, ground(...q)) - 0.25, 0.72)];
        if (last) I.push(last[0], last[1], now[1], last[0], now[1], now[0]);
        last = now;
      }
    }
  }
  return laid(P, null, C, I);
}
/* Roads: [{ st: [[x, y, z], ...], w }]. Two wheel tracks worn a little darker each side of the crown, and loose
   shoulders that thin out. */
export function track(list) {
  const P = [], E = [], C = [], I = [];
  for (const { st, w } of list) {
    const h = w / 2, across = [[-h - 0.7, 0, 1.02], [-h + 0.5, 1, 1], ...(w > 3.2 ? [[-1.55, 1, 0.98], [-1.15, 1, 0.8], [-0.75, 1, 0.8], [-0.35, 1, 1.05], [0.35, 1, 1.05], [0.75, 1, 0.8], [1.15, 1, 0.8], [1.55, 1, 0.98]] : []), [h - 0.5, 1, 1], [h + 0.7, 0, 1.02]], m = across.length, n0 = P.length / 3;
    st.forEach((p, i) => {
      const a = st[Math.max(0, i - 1)], b = st[Math.min(st.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / d, ny = -(b[0] - a[0]) / d;
      for (const [u, e, k] of across) { P.push(p[0] + nx * u, p[1] + ny * u, p[2] + (e ? 0.03 : -0.02)); E.push(e); C.push(k, k, k); }
      if (i) for (let j = 0; j < m - 1; j++) { const q = n0 + (i - 1) * m + j; I.push(q, q + 1, q + m + 1, q, q + m + 1, q + m); }
    });
  }
  return laid(P, E, C, I);
}
/* The roads and railways the map gives, laid over the land as it lies: [{ line: [[x, y], ...], w, rail }], at(x, y) the
   ground there as [x, y, z]. A sealed road with its edges and centre marked, or sleepers and two rails on ballast. */
export function sealed(list, at, clip = () => true) {
  const P = [], E = [], C = [], I = [], long = list.reduce((s, { line }) => s + line.reduce((t, q, i) => i ? t + Math.hypot(q[0] - line[i - 1][0], q[1] - line[i - 1][1]) : 0, 0), 0), step = Math.max(8, long / 5000);
  const TAR = [0.15, 0.128, 0.1], WHITE = [0.62, 0.62, 0.58], DIRT = [0.4, 0.34, 0.25], ROCK = [0.25, 0.235, 0.22], STEEL = [0.32, 0.29, 0.27];
  // Quads from one cross section to the next; across: [offset, alpha, colour]
  const strip = (st, across, lift, only) => {
    let last = null; const m = across.length;
    st.forEach(([x, y, nx, ny], i) => {
      if (!clip(x, y)) { last = null; return; }
      const now = P.length / 3; for (const [u, e, k] of across) { const q = at(x + nx * u, y + ny * u); P.push(q[0], q[1], q[2] + lift); E.push(e); C.push(...k); }
      if (last != null && (!only || only(i))) for (let j = 0; j < m - 1; j++) I.push(last + j, last + j + 1, now + j + 1, last + j, now + j + 1, now + j);
      last = now;
    });
  };
  for (const { line, w, rail } of list) {
    const pts = []; line.forEach((b, i) => { if (!i) return pts.push(b); const a = line[i - 1], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let j = 1; j <= n; j++) pts.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); });
    if (pts.length < 2) continue;
    const st = pts.map(([x, y], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [x, y, (b[1] - a[1]) / d, (a[0] - b[0]) / d]; }), h = w / 2, flat = (a, b, k) => [[a, 1, k], [b, 1, k]];
    if (rail) { strip(st, [[-2.4, 0, ROCK], [-1.7, 1, ROCK], [1.7, 1, ROCK], [2.4, 0, ROCK]], 0.08); for (const s of [-0.75, 0.75]) strip(st, flat(s - 0.05, s + 0.05, STEEL), 0.16); continue; }
    strip(st, [[-h - 1.6, 0, DIRT], [-h - 0.5, 1, DIRT], [h + 0.5, 1, DIRT], [h + 1.6, 0, DIRT]], 0.06); strip(st, flat(-h, h, TAR), 0.08);
    if (w >= 5.5) { for (const s of [-1, 1]) strip(st, flat(s * (h - 0.3) - 0.06, s * (h - 0.3) + 0.06, WHITE), 0.1); strip(st, flat(-0.06, 0.06, WHITE), 0.1, i => i % 2); }
  }
  return laid(P, E, C, I);
}
function laid(P, E, C, I) {
  if (!I.length) return null;
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); if (E) g.setAttribute('edge', new T.Float32BufferAttribute(E, 1)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}
export const stone = (tint, o = {}) => soil({ tint, tex: 'gravel', tile: 2.5, blotch: 0.22, colors: true, edge: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, ...o });
