/* Primitives (geo.js) made into three.js geometry, and what they are drawn in: the materials, the procedural
   textures, the small parts that are only drawn near the eye, the fans, and the sky the metal reflects. The
   substation's 3D view (view3d.js) is built on it, and so are the wind and solar farms' (farm-kit/plant.js),
   whose grid connections, transformers and fences are this library's own parts. three.js comes from its CDN
   the first time loadThree is called; nothing here works before that. */
import { insProfile, widthAt, discProfile, latMembers, latFit, sub, dot, cross, norm } from './geo.js';

// (three.js itself, its orbit controls, its geometry helpers and its lines of a set width)
export let T = null, Orbit = null, BGU = null, L2 = null;
let loading = null;

export function loadThree() {
  if (T) return Promise.resolve(T);
  if (!loading) loading = (async () => {
    const [three, orbit, bgu, ls, lg, lm] = await Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js'),
      import('three/addons/utils/BufferGeometryUtils.js'),
      import('three/addons/lines/LineSegments2.js'),
      import('three/addons/lines/LineSegmentsGeometry.js'),
      import('three/addons/lines/LineMaterial.js'),
    ]);
    T = three; Orbit = orbit.OrbitControls; BGU = bgu;
    SUN_DIR = new three.Vector3(-0.6, -0.9, 1.2).normalize();
    L2 = { Seg: ls.LineSegments2, Geo: lg.LineSegmentsGeometry, Mat: lm.LineMaterial };
    return T;
  })().catch(e => { loading = null; throw e; });
  return loading;
}

/* ---- Materials ----
   c colour, r roughness, m metalness, t procedural texture (tile = metres per repeat), o opacity.
   For a textured material the colour is the colour the surface should average to. */
export const MAT = {
  conc: { c: 0xbab7ae, r: 0.92, t: 'conc', tile: 2.5 }, steel: { c: 0x9ca3a8, r: 0.55, m: 0.5 }, galv: { c: 0xa3a8a9, r: 0.6, m: 0.45 },
  alu: { c: 0xd2d5d8, r: 0.3, m: 0.85 }, cab: { c: 0xc4c9c6, r: 0.55, m: 0.2 }, tank: { c: 0x8c949b, r: 0.5, m: 0.3 },
  fan: { c: 0x23282d, r: 0.45, m: 0.3 }, valve: { c: 0xb3231c, r: 0.42 },
  rad: { c: 0x848c93, r: 0.6, m: 0.3 }, coil: { c: 0x6a6f74, r: 0.6, m: 0.2 },
  porc: { c: 0x4c2718, r: 0.14 }, porcg: { c: 0x9c9c97, r: 0.12 }, poly: { c: 0x858b94, r: 0.65 },
  glass: { c: 0x6fae98, r: 0.06 }, cond: { c: 0xbcc1c6, r: 0.35, m: 0.8 }, strand: { c: 0xbcc1c6, r: 0.42, m: 0.7, t: 'strand' }, cable: { c: 0x26282b, r: 0.8 },
  cu: { c: 0xb87333, r: 0.35, m: 0.8 }, steelw: { c: 0x464b50, r: 0.5, m: 0.5 },
  fence: { c: 0xd2d6d8, r: 0.5, m: 0.4, t: 'mesh', tile: 0.3, o: 1, net: 1 }, gate: { c: 0x9a9fa2, r: 0.55, m: 0.4 },
  road: { c: 0x4a4d52, r: 0.95, t: 'asph', tile: 2 }, trench: { c: 0xa6a49d, r: 0.95, t: 'conc', tile: 2.5 },
  bld: { c: 0xd9d4c8, r: 0.9, t: 'conc', tile: 2.5 }, roof: { c: 0x5d6670, r: 0.45, m: 0.35 }, door: { c: 0x4d5b69, r: 0.55, m: 0.2 },
  wall: { c: 0xb6b2a8, r: 0.95, t: 'conc', tile: 2.5 }, stone: { c: 0x9d988d, r: 1, t: 'gravel', tile: 2.5 }, batt: { c: 0x3d4650, r: 0.7, m: 0.1 },
  // (joint: a kerb's mortar; fcr: the compacted fine crushed rock of an unsealed road; rconc: a concrete road's slab)
  joint: { c: 0x8d8a82, r: 1 }, fcr: { c: 0xc4b79c, r: 1, t: 'gravel', tile: 1.2 }, rconc: { c: 0xa5a29a, r: 0.95, t: 'conc', tile: 2.5 },
  asph: { c: 0x4a4d52, r: 0.95, t: 'asph', tile: 2 }, base: { c: 0xa8a49b, r: 0.95, t: 'conc', tile: 2.5 },
  kerb: { c: 0xcdcac2, r: 0.9, t: 'conc', tile: 2.5 }, tcov: { c: 0xa9acae, r: 0.7, m: 0.3 }, duct: { c: 0xd0782a, r: 0.6 },
  hdpe: { c: 0xb02a22, r: 0.55 }, sand: { c: 0xc9b88c, r: 1, t: 'conc', tile: 1.2 },
  paint: { c: 0xcbd0cc, r: 0.45, m: 0.1 }, paintd: { c: 0x7e8579, r: 0.5, m: 0.1 }, rubber: { c: 0x1e1f21, r: 0.9 },
  warn: { c: 0xe8b923, r: 0.6 }, gravel: { c: 0x9d988d, r: 1, t: 'gravel', tile: 2.5 }, brass: { c: 0xb8a548, r: 0.35, m: 0.9 },
  sign: { c: 0xf1f1ee, r: 0.6 },
  // The light grey enamel air-core coils are finished in (Munsell N6.5, ANSI 70)
  enamel: { c: 0xa3a6a6, r: 0.5, m: 0.1 },
  // The third phase's colour on a line's phase plates (red and yellow are indC and warn)
  phB: { c: 0x1f4f9e, r: 0.5 },
  // Brushed stainless sheet
  inox: { c: 0xc8cbcc, r: 0.42, m: 0.35 },
  // Meshes at their true size (parts/barrier.js): 50 mm chain link, 50 x 200 mm and 76.2 x 12.7 mm welded
  chain: { c: 0xd2d6d8, r: 0.5, m: 0.4, t: 'chain', tile: 0.2121, net: 1 }, weld: { c: 0xd2d6d8, r: 0.5, m: 0.4, t: 'weld', tile: 0.2, net: 1 }, weldf: { c: 0xd2d6d8, r: 0.5, m: 0.4, t: 'weldf', tile: 0.0762, net: 1 },
  // A noise wall's faces (parts/noise-wall.js): sheet perforated with 7 mm holes 10 mm apart, 400 x 200 mm blockwork, and its slotted
  // face. run: the texture runs along the piece, whatever way it is turned
  perf: { c: 0x9da4a0, r: 0.6, m: 0.1, t: 'perf', tile: 0.08, run: 1 }, blk: { c: 0xaaa69c, r: 0.95, t: 'blk', tile: 0.4, run: 1 }, blks: { c: 0xa39f95, r: 0.95, t: 'blks', tile: 0.4, run: 1 },
  // A breaker's position indicator: red closed, green open (IEC 62271-1)
  indC: { c: 0xc62828, r: 0.5 }, indO: { c: 0x2e7d32, r: 0.5 },
  // Trench covers: galvanised chequer plate, moulded composite with a grip pattern; the timber they are stacked on
  cheq: { c: 0x9ba1a4, r: 0.5, m: 0.4, t: 'cheq', tile: 0.18 }, grp: { c: 0x43474a, r: 0.85, t: 'grp', tile: 0.2 }, timber: { c: 0xa98c62, r: 0.9 },
};
export let SUN_DIR = null;   // set once three is loaded
// A material made of thin bars or a chain-link panel, not a surface that shadows or is walked on
export const THIN = '~thin';
/* What is drawn only near the eye, so a yard of detailed equipment still turns quickly: the small
   fittings (bolts, washers, lugs) are left out past NEAR metres, where they are under a pixel, and
   an insulator is drawn with every shed up to there and as a plain saw-tooth body beyond. Each is a
   mesh a CELL of the yard, shown or not by how far off that square is. */
export const FINE = '~fine', CLOSE = '~close', FAR = '~far', NEAR = 45, CELL = 16;
export const LOD = /~(fine|close|far)$/;
// (fine: true or false says so outright, whatever its size)
export const fineOf = q => q.only3d && !q.pic && (q.fine != null ? q.fine : q.k === 'bolts' || (q.k === 'cyl' ? Math.max(q.r, q.r2 || 0, q.len / 2) < 0.036 : q.k === 'box' ? Math.max(...q.s) < 0.072
  : q.k === 'ring' ? q.R + q.r < 0.036 : q.k === 'sph' ? q.r < 0.03 : false));
export const NO_SHADOW = new Set(['road', 'asph', 'stone', 'gravel', 'trench', 'fence', 'chain', 'weld', 'weldf']);
// A material seen through: its texture is wires on a clear ground
export const isNet = m => !!(MAT[m] && MAT[m].net);
export const runs = m => !!(MAT[m] && (MAT[m].net || MAT[m].run));
// Fence rails and posts share the fence material in the model; only the panel (a box) is mesh
// A conductor that says its strands (st, parts/leads.js) wears them
export const matOf = q => (q.m === 'fence' && q.k !== 'box' ? 'galv' : q.st && q.m === 'cond' ? 'strand' : q.m);

/* ---- Procedural textures (made once, on canvas: they also go into a GLB) ---- */
const TEX = {};
export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function canvasTex(size, draw) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const ctx = cv.getContext('2d'); draw(ctx, size);
  const t = new T.CanvasTexture(cv);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// Per-pixel grain around a grey level, then whatever the caller draws on top
export function grain(ctx, n, level, spread, rnd) {
  const im = ctx.createImageData(n, n), d = im.data;
  for (let i = 0; i < n * n; i++) { const v = Math.max(0, Math.min(255, level + (rnd() - 0.5) * spread)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  ctx.putImageData(im, 0, 0);
}
export function texture(kind) {
  if (TEX[kind]) return TEX[kind];
  const rnd = rng(kind.length * 97 + kind.charCodeAt(0));
  const g = v => 'rgb(' + v + ',' + v + ',' + v + ')';
  let t;
  if (kind === 'strand') {    // one strand's width, light along its crown and dark in the lay beside it
    t = canvasTex(64, (c, n) => { for (let x = 0; x < n; x++) { const u = 2 * (x + 0.5) / n - 1, v = Math.sqrt(1 - u * u); c.fillStyle = g(55 + 200 * v ** 0.8 | 0); c.fillRect(x, 0, 1, n); } });
    t.anisotropy = 1;   // (from a few metres off the strands blur into one grey, not into a sparkle)
    t.userData.mean = 0.6;
  } else if (kind === 'gravel') {    // crushed rock: grey angular stones, dark gaps (mean about 0.6)
    t = canvasTex(1024, (c, n) => {
      grain(c, n, 120, 60, rnd);
      for (let i = 0; i < 5500; i++) {
        const x = rnd() * n, y = rnd() * n, r = 3 + rnd() * 6, v = 105 + rnd() * 90 | 0, rx = r * (0.6 + rnd() * 0.4), rot = rnd() * 3.14;
        c.fillStyle = g(v); c.strokeStyle = 'rgba(30,28,25,0.55)'; c.lineWidth = 1;
        // Drawn again across an edge so the tile repeats without a seam
        for (const ox of x < r ? [0, n] : x > n - r ? [0, -n] : [0]) for (const oy of y < r ? [0, n] : y > n - r ? [0, -n] : [0]) {
          c.beginPath(); c.ellipse(x + ox, y + oy, r, rx, rot, 0, 6.3); c.fill(); c.stroke();
        }
      }
    });
    t.userData = { mean: 0.5 };
  } else if (kind === 'asph') {   // asphalt: dark binder, pale chippings
    t = canvasTex(512, (c, n) => {
      grain(c, n, 100, 30, rnd);
      for (let i = 0; i < 2600; i++) { const v = 120 + rnd() * 90 | 0; c.fillStyle = 'rgba(' + v + ',' + v + ',' + (v + 4) + ',' + (0.25 + rnd() * 0.4) + ')'; c.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 2, 1 + rnd() * 2); }
      for (let i = 0; i < 18; i++) { c.fillStyle = 'rgba(0,0,0,0.05)'; c.beginPath(); c.arc(rnd() * n, rnd() * n, 30 + rnd() * 70, 0, 6.3); c.fill(); }
    });
    t.userData = { mean: 0.43 };
  } else if (kind === 'conc') {   // concrete: fine pores and soft stains
    t = canvasTex(512, (c, n) => {
      grain(c, n, 222, 22, rnd);
      for (let i = 0; i < 40; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.07)'; c.beginPath(); c.arc(rnd() * n, rnd() * n, 25 + rnd() * 90, 0, 6.3); c.fill(); }
      for (let i = 0; i < 260; i++) { c.fillStyle = 'rgba(60,60,60,' + (0.1 + rnd() * 0.2) + ')'; c.fillRect(rnd() * n, rnd() * n, 1 + rnd(), 1 + rnd()); }
    });
    t.userData = { mean: 0.86 };
  } else if (kind === 'grass') {  // rough grass: green with dry and dark flecks (coloured: its material colour is white)
    t = canvasTex(512, (c, n) => {
      c.fillStyle = '#6f8a4c'; c.fillRect(0, 0, n, n);
      for (let i = 0; i < 9000; i++) { const k = rnd(); c.fillStyle = k < 0.5 ? 'rgba(40,70,25,0.35)' : k < 0.85 ? 'rgba(140,165,80,0.35)' : 'rgba(150,130,70,0.3)'; c.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 2, 2 + rnd() * 5); }
      for (let i = 0; i < 20; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(20,40,10,0.07)' : 'rgba(180,190,100,0.07)'; c.beginPath(); c.arc(rnd() * n, rnd() * n, 30 + rnd() * 80, 0, 6.3); c.fill(); }
    });
  } else if (kind === 'mesh') {   // chain-link: diamond wires on a clear ground
    t = canvasTex(128, (c, n) => {
      const s = n / 3;
      c.clearRect(0, 0, n, n); c.strokeStyle = '#ffffff'; c.lineWidth = 6; c.lineCap = 'butt';
      for (let i = -3; i <= 6; i++) {
        c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s + n, n); c.stroke();
        c.beginPath(); c.moveTo(i * s, n); c.lineTo(i * s + n, 0); c.stroke();
      }
    });
    t.userData = { mean: 1 };
  } else if (kind === 'cheq') {   // chequer plate: raised bars on a plain sheet, alternate ones turned across
    t = canvasTex(128, (c, n) => {
      const s = n / 4;
      grain(c, n, 205, 14, rnd);
      for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) for (const [col, d, w] of [['rgba(40,45,50,0.55)', 1.5, 7], ['#f4f4f4', 0, 5]]) {
        const a = (i + j) % 2 ? Math.PI / 4 : -Math.PI / 4, r = s * 0.34, x = i * s + d, y = j * s + d;
        c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.stroke();
      }
    });
    t.userData = { mean: 0.8 };
  } else if (kind === 'grp') {   // a composite cover's moulded grip: small square studs
    t = canvasTex(128, (c, n) => {
      const s = n / 8;
      grain(c, n, 120, 20, rnd);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { c.fillStyle = g(195 + rnd() * 25 | 0); c.fillRect(i * s + 3, j * s + 3, s - 6, s - 6); }
    });
    t.userData = { mean: 0.6 };
  } else if (kind === 'perf') {   // perforated sheet: 7 mm holes 10 mm apart, 8 by 8 of them, the wool dark behind
    t = canvasTex(256, (c, n) => {
      const s = n / 8;
      c.fillStyle = g(226); c.fillRect(0, 0, n, n);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { c.fillStyle = g(70); c.beginPath(); c.arc((i + 0.5) * s, (j + 0.5) * s, 0.35 * s, 0, 6.3); c.fill(); }
    });
    t.userData = { mean: 0.65 };
  } else if (kind === 'blk' || kind === 'blks') {   // blockwork in running bond, two courses of 400 x 200 mm: plain, or with two slots a block
    t = canvasTex(256, (c, n) => {
      const j = n / 40;
      grain(c, n, 200, 34, rnd);
      for (const [y, x0] of [[0, 0], [n / 2, n / 2]]) {
        c.fillStyle = g(150); c.fillRect(0, y, n, j); c.fillRect(x0, y, j, n / 2);
        if (kind === 'blks') for (let i = 0; i < 2; i++) { c.fillStyle = g(38); c.fillRect((x0 + n * (0.27 + 0.5 * i)) % n, y + n * 0.11, n * 0.042, n * 0.3); }
      }
    });
    t.userData = { mean: kind === 'blk' ? 0.74 : 0.66 };
  } else if (kind === 'chain' || kind === 'weld' || kind === 'weldf') {
    /* [cells across, cells up, wire in px] of a 256 px tile. Its smaller copies are drawn, not averaged: true wires
       under a pixel wide would fade to nothing, so they thicken with distance and end as an even grey veil */
    const [nx, ny, w] = kind === 'chain' ? [3, 3, 6.5] : kind === 'weld' ? [4, 1, 9] : [1, 6, 14], levels = [];
    for (let n = 256, l = 0; n >= 1; n /= 2, l++) canvasTex(n, c => {
      levels.push(c.canvas);
      if (n / Math.max(nx, ny) < 7) { c.fillStyle = 'rgba(178,184,187,' + (kind === 'weldf' ? 0.55 : 0.36) + ')'; c.fillRect(0, 0, n, n); return; }
      const v = Math.max(1, w * n / 256 * (1 + 0.35 * l));
      const line = (x0, y0, x1, y1) => { for (const [col, lw] of [['#767c7f', v], ['#f4f6f7', v * 0.55]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); } };
      if (kind === 'chain') for (let i = -nx; i <= 2 * nx; i++) { line(i * n / nx, 0, i * n / nx + n, n); line(i * n / nx, n, i * n / nx + n, 0); }
      else { for (let i = 0; i < nx; i++) line((i + 0.5) * n / nx, 0, (i + 0.5) * n / nx, n); for (let i = 0; i < ny; i++) line(0, (i + 0.5) * n / ny, n, (i + 0.5) * n / ny); }
    });
    t = canvasTex(256, c => c.drawImage(levels[0], 0, 0));
    t.mipmaps = levels; t.generateMipmaps = false;
    t.userData = { mean: 1 };
  }
  return (TEX[kind] = t);
}

/* ---- Primitives to geometry ---- */
const V3 = { sub, dot, cross, unit: norm };
const UP = () => new T.Vector3(0, 1, 0);
export function orient(g, p, a, len) {
  const q = new T.Quaternion().setFromUnitVectors(UP(), new T.Vector3(a[0], a[1], a[2]).normalize());
  g.applyQuaternion(q);
  g.translate(p[0] + a[0] * len / 2, p[1] + a[1] * len / 2, p[2] + a[2] * len / 2);
  return g;
}
function seg(r) { return r > 0.4 ? 36 : r > 0.12 ? 24 : r > 0.05 ? 16 : r > 0.02 ? 10 : 8; }
function beam(a, b, r, sides = 4) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]);
  if (L < 1e-4) return null;
  const g = new T.CylinderGeometry(r, r, L, sides, 1, false);
  return orient(g, a, d.map(v => v / L), L);
}
function insulator(q) {
  // Close up every housing has its drooping sheds, whatever outline the drawings give it
  const pts = (q.m === 'glass' || q.disc ? discProfile(q) : insProfile(q.len, q.r, q.rc, q.n, q.m, q.sh || q.tp ? q : { ...q, sh: 'slim' })).map(([z, r]) => new T.Vector2(r, z));
  // Close both end faces for CAD mesh exports.
  pts.unshift(new T.Vector2(0, 0));
  pts.push(new T.Vector2(0, q.len));
  const g = new T.LatheGeometry(pts, q.m === 'glass' || q.disc ? 14 : q.r > 0.17 ? 20 : 16);
  return orient(g, q.p, q.a, 0);   // the lathe runs 0..len along +y, so its base lands on p
}
/* The same seen from across the yard: a saw-tooth body, no more than a shed every 0.13 m, on eight
   sides. A twelfth of the triangles, and the same outline to the pixel from there. */
export function insulatorFar(q) {
  const n = Math.max(3, Math.min(q.n, Math.round(q.len / 0.13))), f = Math.min(0.06, q.len * 0.06), pitch = (q.len - 2 * f) / n, k = z => widthAt(q.tp, z / q.len);
  const pts = [[0, 0], [q.rc * k(0), 0]];
  for (let i = 0; i < n; i++) { const z = f + pitch * i; pts.push([q.rc * k(z), z], [q.rc * k(z) + (q.r - q.rc) * 0.94, z + pitch * 0.45]); }
  pts.push([q.rc * k(q.len), q.len - f], [q.rc * k(q.len), q.len], [0, q.len]);
  return orient(new T.LatheGeometry(pts.map(v => new T.Vector2(...v)), 8), q.p, q.a, 0);
}

/* An angle or a flat from a to b: the outline [x, y] drawn out along the bar, x along u and y along
   v. The ends stay open: they are always against another member. */
function bar(a, b, u, v, pg, out) {
  const n = pg.length, pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), idx = [], P = (c, q) => [0, 1, 2].map(i => c[i] + u[i] * q[0] + v[i] * q[1]);
  for (let k = 0; k < n; k++) {
    const q = pg[k], r = pg[(k + 1) % n], L = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1, m = [(r[1] - q[1]) / L, (q[0] - r[0]) / L], N = [0, 1, 2].map(i => u[i] * m[0] + v[i] * m[1]);
    [P(a, q), P(a, r), P(b, r), P(b, q)].forEach((p, j) => { pos.set(p, (k * 4 + j) * 3); nor.set(N, (k * 4 + j) * 3); });
    const o = k * 4;
    // (which way round the faces wind depends on the hand of u, v and the bar)
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const d = V3.sub(b, a), hand = V3.dot(V3.cross(u, v), d);
  if (hand < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setIndex(idx);
  out.push(g);
}
const angleOf = (w, t) => [[0, 0], [w, 0], [w, t], [t, t], [t, w], [0, w]];
/* A lattice member as it is built: an equal angle at each corner with its heel out, and on every
   face its bracing, lighter angles bolted flat to the inside of the corner angles with their free
   legs turned in. Sizes follow the member's width (L45 on a 0.3 m support leg, L150 at the foot of
   a tower). */
function lattice(q, out) {
  if (Array.isArray(q.leg)) return latticeFit(q, out);   // (one number: the width of its corner angles, below)
  const M = latMembers(q);
  if (!M) return;
  const { sub, dot, cross, unit } = V3, big = Math.max(q.w, q.w2 || 0, q.h || 0, q.h2 || 0);
  const leg = q.leg || Math.min(0.15, Math.max(0.045, 0.03 + 0.07 * big)), t = Math.max(0.005, leg * 0.1), bl = q.bar || Math.max(0.035, leg * 0.58);
  const flat = (v, d) => { const k = dot(v, d); return unit(v.map((x, i) => x - d[i] * k)); };
  const fn = M.faces.map(F => F.n);
  // The chords' corners run [-,-] [+,-] [+,+] [-,+] over the faces -w, +v, +w, -v
  const at = [[3, 0], [1, 0], [1, 2], [3, 2]];
  M.chords.forEach(([a, b], i) => {
    const d = unit(sub(b, a)), [f, h] = at[i].map(k => flat(fn[k].map(x => -x), d));
    bar(a, b, f, h, angleOf(leg, t), out);
  });
  const seen = new Set(), rl = Math.max(0.04, bl * 0.7);
  // (the redundants and the plan bracing in a lighter angle)
  for (const [a, b, fnv, w] of [...M.faces.flatMap(F => F.br.map(v => [...v, F.n, bl])), ...M.sec.map(v => [...v, rl])]) {
    // A horizontal at a corner is shared by two faces: one bar
    const key = [a, b].map(v => v.map(x => Math.round(x * 200)).join(',')).sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    const d = sub(b, a);
    if (Math.hypot(...d) < 1e-4) continue;
    const u = unit(d), n = flat(fnv.map(x => -x), u), v = cross(n, u), o = n.map((x, i) => x * t - v[i] * w / 2);
    // (trim: a bar cut short of the corner angle's heel at each leg it meets, so no end stands proud of it)
    const c = Math.abs(dot(u, M.u)), e = q.trim ? (w / 2 * c + leg * 0.1) / Math.max(0.2, Math.sqrt(1 - c * c)) : 0, eb = q.br === 'k' && c > 0.1 ? 0 : e;
    bar(a.map((x, i) => x + o[i] + u[i] * e), b.map((x, i) => x + o[i] - u[i] * eb), v, n, angleOf(w, Math.max(0.004, w * 0.1)), out);
  }
}
/* Texture coordinates for a textured material: metres over the tile, taken from the world
   position on the plane most square to each face, so a road, a slab and a wall carry one grain.
   A chain-link panel instead runs along its own length and up its height. */
function projUV(g, tile, q) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), k = 1 / tile;
  const bent = q.k === 'ext' && runs(q.m), c = bent ? q.a[0] : Math.cos(q.yaw || 0), s = bent ? q.a[1] : Math.sin(q.yaw || 0), fence = bent || runs(q.m) && q.k === 'box';
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (fence) { uv[i * 2] = (bent || q.s[0] >= q.s[1] ? x * c + y * s : y * c - x * s) * k; uv[i * 2 + 1] = z * k; continue; }
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (az >= ax && az >= ay) { uv[i * 2] = x * k; uv[i * 2 + 1] = y * k; }
    else if (ay >= ax) { uv[i * 2] = x * k; uv[i * 2 + 1] = z * k; }
    else { uv[i * 2] = y * k; uv[i * 2 + 1] = z * k; }
  }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
}
export function primGeoms(q, out) {
  const n0 = out.length, m = MAT[matOf(q)];
  primGeoms0(q, out);
  if (m && m.t && !q.plate && !q.st) for (let i = n0; i < out.length; i++) if (out[i]) projUV(out[i], m.tile || 2, q);
}
// A short bevel catches light at the folded edges of enclosures and castings.
// Keep the flat panels planar and the original overall dimensions.
function housing(size) {
  const radius = Math.min(0.024, Math.min(...size) * 0.09);
  const g = new T.BoxGeometry(...size, 3, 3, 3);
  const { position, normal } = g.attributes;
  const n = new T.Vector3(), p = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    for (let j = 0; j < 3; j++) {
      const v = p.getComponent(j), half = size[j] / 2;
      n.setComponent(j, Math.abs(v) > half * 0.8 ? Math.sign(v) : 0);
      p.setComponent(j, Math.sign(v) * (half - radius));
    }
    n.normalize();
    p.addScaledVector(n, radius);
    position.setXYZ(i, p.x, p.y, p.z);
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}
// Reuse the flat-shaded, indexed unit nut across all the bolt circles.
let nut;
function hexHead() {
  if (!nut) {
    const g = new T.CylinderGeometry(1, 1, 1, 6).toNonIndexed();
    g.computeVertexNormals();
    nut = BGU.mergeVertices(g);
  }
  return nut.clone();
}
// A thin-walled duct or fan shroud, with open ends and a return lip.
function sleeve(q) {
  const h = q.len / 2, r = q.r, b = q.bore;
  const profile = [[r, -h], [r, h], [b, h], [b, -h], [r, -h]];
  return new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), 36);
}
// Cast the concrete around the sleeves. Local section coordinates are y,z.
function ductBank(q) {
  const [length, w, h] = q.s;
  const face = new T.Shape();
  face.moveTo(-w / 2, -h / 2);
  face.lineTo(w / 2, -h / 2);
  face.lineTo(w / 2, h / 2);
  face.lineTo(-w / 2, h / 2);
  face.closePath();
  for (const [y, z, r] of q.bores) {
    const hole = new T.Path();
    hole.absarc(y, z, r, 0, Math.PI * 2, true);
    face.holes.push(hole);
  }
  const g = new T.ExtrudeGeometry(face, { depth: length, bevelEnabled: false, curveSegments: 18 });
  return g.translate(0, 0, -length / 2).rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
}
function primGeoms0(q, out) {
  if (q.planOnly || q.only2d) return;   // a plan symbol only (a door swing, a road centre line)
  if (q.plate) {
    // A sign or a plate: one face, facing the way yaw turns -y, its picture (plates.js) drawn
    // to its own proportions and filling it
    const g = new T.PlaneGeometry(q.s[0], q.s[2]);
    g.rotateX(Math.PI / 2);
    if (q.yaw) g.rotateZ(q.yaw);
    g.translate(q.c[0], q.c[1], q.c[2]);
    out.push(g);
  } else if (q.k === 'box') {
    const bevel = ['cab', 'tank', 'paint', 'alu', 'batt'].includes(q.m) && Math.min(...q.s) >= 0.075;
    const g = q.bores ? ductBank(q) : bevel ? housing(q.s) : new T.BoxGeometry(...q.s);
    if (q.yaw) g.rotateZ(q.yaw);
    g.translate(q.c[0], q.c[1], q.c[2]);
    out.push(g);
  } else if (q.k === 'cyl') {
    const r2 = q.r2 == null ? q.r : q.r2;
    const g = q.bore ? sleeve(q) : q.hex ? hexHead().scale(q.r, q.len, q.r)
      : new T.CylinderGeometry(r2, q.r, q.len, seg(Math.max(q.r, r2)), 1, false);
    out.push(orient(g, q.p, q.a, q.len));
  } else if (q.k === 'ins') {
    out.push(insulator(q));
  } else if (q.k === 'ext') {
    out.push(extrude(q));
  } else if (q.k === 'bolts') {
    out.push(boltHeads(q));
  } else if (q.k === 'rev') {
    out.push(revolve(q));
  } else if (q.k === 'rotor') {
    const g = rotorGeom(q).clone();
    g.rotateZ(q.ph || 0);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(...q.a)));
    g.translate(q.c[0], q.c[1], q.c[2]);
    out.push(g);
  } else if (q.k === 'ring') {
    const g = new T.TorusGeometry(q.R, q.r, ...(q.sg || [8, 36]));
    if (q.a) g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(...q.a)));
    g.translate(q.c[0], q.c[1], q.c[2]);
    out.push(g);
  } else if (q.k === 'sph') {
    const g = new T.SphereGeometry(q.r, 14, 10);
    g.translate(q.c[0], q.c[1], q.c[2]);
    out.push(g);
  } else if (q.k === 'lat') lattice(q, out);
  else if (q.k === 'slab') {
    // A flat slab of any outline (a road's surface through its bends and junctions), extruded up from z0
    if (!q.pg || q.pg.length < 3) return;
    const g = new T.ExtrudeGeometry(new T.Shape(q.pg.map(v => new T.Vector2(v[0], v[1]))), { depth: Math.max(q.h, 0.005), bevelEnabled: false, curveSegments: 1 });
    // (pgt: the outline of its top where that is not its foot's, point for point: a face that leans)
    if (q.pgt) {
      const P = g.attributes.position, key = (x, y) => x.toFixed(5) + ' ' + y.toFixed(5), to = new Map(q.pg.map((v, i) => [key(v[0], v[1]), q.pgt[i]]));
      for (let i = 0; i < P.count; i++) if (P.getZ(i) > q.h / 2) { const v = to.get(key(P.getX(i), P.getY(i))); if (v) P.setXY(i, v[0], v[1]); }
      g.computeVertexNormals();
    }
    g.translate(0, 0, q.z0);
    out.push(g);
  } else if (q.k === 'tube') {
    // A stranded conductor at its own size; any other no thinner than 60 mm, to be seen
    const r = q.m === 'cond' && !q.st ? Math.max(q.r, 0.03) : q.r, sides = q.r > 0.04 ? 10 : 6, pts = q.trim ? cut(q.pts, ...q.trim) : q.pts;
    if (q.bar) out.push(flatBar(q));
    else if (q.pts.length > 2 || q.st) out.push(sweep(pts, r, sides + 2, matOf(q) === 'strand' ? q.st : null));
    else out.push(beam(pts[0], pts[1], r, sides));
  }
}
/* A tube with bar: a flat bar laid along the path (geo.js tube), square edged, its faces upright and
   level whichever way the path turns. Four sides, so half a round tube's triangles. */
function flatBar({ pts: P, r, bar }) {
  const n = P.length, C = [[r, -r], [r, r], [r - bar, r], [r - bar, -r]], pos = [], nor = [], idx = [];
  const out = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / L, (a[0] - b[0]) / L]; });
  const at = (i, [o, z]) => [P[i][0] + out[i][0] * o, P[i][1] + out[i][1] * o, P[i][2] + z];
  for (let k = 0; k < 4; k++) {
    const base = pos.length / 3, s = [1, 0, -1, 0][k], z = [0, 1, 0, -1][k];
    for (let i = 0; i < n; i++) for (const c of [C[k], C[(k + 1) % 4]]) { pos.push(...at(i, c)); nor.push(out[i][0] * s, out[i][1] * s, z); }
    for (let i = 0; i < n - 1; i++) { const a = base + 2 * i; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  for (const [i, s] of [[0, -1], [n - 1, 1]]) {
    const base = pos.length / 3;
    for (const c of C) { pos.push(...at(i, c)); nor.push(-out[i][1] * s, out[i][0] * s, 0); }
    s > 0 ? idx.push(base, base + 2, base + 1, base, base + 3, base + 2) : idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
// A lattice that says its steel sizes (geo.js latFit): the same corner angles, the bracing cut to its bolts
function latticeFit(q, out) {
  const M = latFit(q);
  if (!M) return;
  const { sub, dot, unit } = V3, flat = (v, d) => { const k = dot(v, d); return unit(v.map((x, i) => x - d[i] * k)); };
  const at = [[3, 0], [1, 0], [1, 2], [3, 2]];
  M.chords.forEach(([a, b], i) => {
    const d = unit(sub(b, a)), [f, h] = at[i].map(k => flat(M.faces[k].n.map(x => -x), d));
    bar(a, b, f, h, angleOf(...q.leg), out);
  });
  for (const b of M.br) bar(b.a, b.b, b.v, b.n, angleOf(...(q.bl || q.leg)), out);
}
/* A section drawn out along its axis (geo.js ext): the outline and its holes capped at both ends,
   its sides sharing a normal round a rounded corner and keeping an edge at a square one (flat: at
   every one, a pole folded from plate). */
export function extrude(q) {
  const { unit, cross } = V3, a = q.a, u = q.u, v = cross(a, u), k = q.s2 || [1, 1];
  const area = pg => pg.reduce((s, p, i) => { const r = pg[(i + 1) % pg.length]; return s + p[0] * r[1] - r[0] * p[1]; }, 0);
  const way = (pg, ccw) => (area(pg) > 0) === ccw ? pg : pg.slice().reverse();
  const loops = [way(q.pg, true), ...(q.holes || []).map(h => way(h, false))];
  const pos = [], nor = [], idx = [];
  const at = (p, far) => { const x = far ? p[0] * k[0] : p[0], y = far ? p[1] * k[1] : p[1], z = far ? q.len : 0; return [0, 1, 2].map(i => q.p[i] + u[i] * x + v[i] * y + a[i] * z); };
  const put = (p, n) => { pos.push(...p); nor.push(...n); return pos.length / 3 - 1; };
  for (const pg of loops) {
    const n = pg.length, face = pg.map((p, i) => { const r = pg[(i + 1) % n], L = Math.hypot(r[0] - p[0], r[1] - p[1]) || 1; return [(r[1] - p[1]) / L, (p[0] - r[0]) / L]; });
    const N = (f, g) => { const m = g && !q.flat && f[0] * g[0] + f[1] * g[1] > 0.7 ? [f[0] + g[0], f[1] + g[1]] : f; return unit([0, 1, 2].map(i => u[i] * m[0] + v[i] * m[1])); };
    for (let i = 0; i < n; i++) {
      const p = pg[i], r = pg[(i + 1) % n], n0 = N(face[i], face[(i + n - 1) % n]), n1 = N(face[i], face[(i + 1) % n]);
      const A = put(at(p, false), n0), B = put(at(r, false), n1), C = put(at(r, true), n1), D = put(at(p, true), n0);
      idx.push(A, B, C, A, C, D);
    }
  }
  const tri = T.ShapeUtils.triangulateShape(loops[0].map(p => new T.Vector2(...p)), loops.slice(1).map(l => l.map(p => new T.Vector2(...p)))), all = loops.flat();
  for (const far of [false, true]) {
    const base = pos.length / 3, n = far ? a : a.map(x => -x);
    for (const p of all) put(at(p, far), n);
    for (const [x, y, z] of tri) far ? idx.push(base + x, base + y, base + z) : idx.push(base + x, base + z, base + y);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
/* Bolt heads: each a hexagon on a round washer, r half the head's width across its corners. One
   unit head, set down at every place, in one geometry. */
let head, plainHead;
function boltHeads(q) {
  if (!plainHead) plainHead = mergeAll([new T.CylinderGeometry(1, 1, 0.95, 6, 1, true).translate(0, 0.475, 0), new T.ShapeGeometry(new T.Shape([1, 3, 5, 7, 9, 11].map(i => new T.Vector2(Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6))))).rotateX(-Math.PI / 2).translate(0, 0.95, 0)]);
  if (!head) {
    const w = new T.CylinderGeometry(1.35, 1.35, 0.25, 10, 1, true).translate(0, 0.125, 0), top = new T.RingGeometry(0.7, 1.35, 10, 1).rotateX(-Math.PI / 2).translate(0, 0.25, 0);
    const h = new T.CylinderGeometry(1, 1, 0.95, 6, 1, true).toNonIndexed(), cap = new T.CircleGeometry(1, 6).rotateX(-Math.PI / 2).translate(0, 1.2, 0);
    h.computeVertexNormals(); h.translate(0, 0.725, 0);
    // (the cap's corners meet the hexagon's: a cylinder starts its corners a quarter turn round from a circle)
    cap.rotateY(Math.PI / 2);
    head = mergeAll([w, top, BGU.mergeVertices(h), cap]);
  }
  const H = q.plain ? plainHead : head, n = q.pts.length, P = H.attributes.position, N = H.attributes.normal, I = H.index, V = P.count, pos = new Float32Array(V * n * 3), nor = new Float32Array(V * n * 3), idx = new Array(I.count * n);
  const Q = new T.Quaternion().setFromUnitVectors(UP(), new T.Vector3(...q.a)), v = new T.Vector3();
  for (let i = 0; i < V; i++) {
    v.fromBufferAttribute(P, i).multiplyScalar(q.r).applyQuaternion(Q);
    for (let j = 0; j < n; j++) { const o = (j * V + i) * 3; pos[o] = v.x + q.pts[j][0]; pos[o + 1] = v.y + q.pts[j][1]; pos[o + 2] = v.z + q.pts[j][2]; }
    v.fromBufferAttribute(N, i).applyQuaternion(Q);
    for (let j = 0; j < n; j++) { const o = (j * V + i) * 3; nor[o] = v.x; nor[o + 1] = v.y; nor[o + 2] = v.z; }
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < I.count; i++) idx[j * I.count + i] = I.getX(i) + j * V;
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
/* A turned or cast shape: its profile [[z, r], ...] swept round the axis a from p. Neighbouring
   faces share a normal where the profile bends gently (a rounded shoulder) and keep an edge where
   it turns sharply (a flange), so a casting shades as one. */
const CREASE = Math.cos(0.62);
export function revolve(q) {
  const R = Math.max(...q.prof.map(v => v[1])), n = q.sg || (R > 0.3 ? 32 : R > 0.1 ? 24 : 16), P = q.prof, m = P.length - 1;
  const face = [];   // each face's normal in the (z, r) plane, out from the axis
  for (let i = 0; i < m; i++) { const dz = P[i + 1][0] - P[i][0], dr = P[i + 1][1] - P[i][1], L = Math.hypot(dz, dr) || 1; face.push([-dr / L, dz / L]); }
  const soft = (a, b) => a && b && a[0] * b[0] + a[1] * b[1] > CREASE;
  const mean = (a, b) => { const v = [a[0] + b[0], a[1] + b[1]], L = Math.hypot(...v) || 1; return [v[0] / L, v[1] / L]; };
  const pos = [], nor = [], idx = [];
  for (let i = 0; i < m; i++) {
    const na = soft(face[i - 1], face[i]) ? mean(face[i - 1], face[i]) : face[i], nb = soft(face[i], face[i + 1]) ? mean(face[i], face[i + 1]) : face[i];
    const base = pos.length / 3;
    for (let j = 0; j <= n; j++) {
      const t = 2 * Math.PI * (j % n) / n, c = Math.cos(t), s = Math.sin(t);   // (the last column is the first again, exactly)
      for (const [v, nn] of [[P[i], na], [P[i + 1], nb]]) { pos.push(v[1] * s, v[0], v[1] * c); nor.push(nn[1] * s, nn[0], nn[1] * c); }
    }
    for (let j = 0; j < n; j++) {
      const a = base + 2 * j;
      if (P[i][1] > 1e-6) idx.push(a, a + 2, a + 1);
      if (P[i + 1][1] > 1e-6) idx.push(a + 1, a + 2, a + 3);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return orient(g, q.p, q.a, 0);
}
/* A fan's hub and blades about +z, the side the air comes from: sickle blades swept forward the
   way the fan turns (anticlockwise seen from that side), each a thin cambered plate that is
   steepest at the hub, its leading edge towards the incoming air. One geometry for every fan of
   a size. */
const rotors = {};
function rotorGeom(q) {
  const key = [q.r, q.rh, q.n, q.w].map(v => v.toFixed(4)).join();
  if (rotors[key]) return rotors[key];
  const NS = 7, NC = 5, list = [], pitch = 2 * Math.PI / q.n, tk = Math.max(0.0015, q.r * 0.007);
  const at = (i, j) => {
    const f = i / NS, u = j / NC, r = q.rh * 0.96 + (q.r - q.rh * 0.96) * f;
    const chord = pitch * (0.86 - 0.2 * f), lead = 0.55 * f ** 1.7 + chord * 0.5 - 0.12 * Math.sin(Math.PI * f);
    const t = lead - chord * (1 - u), deep = q.w * (0.92 - 0.42 * f);
    return [r * Math.cos(t), r * Math.sin(t), deep * (u - 0.5) + deep * 0.14 * Math.sin(Math.PI * u)];
  };
  for (let k = 0; k < q.n; k++) {
    const pos = [], idx = [], c = Math.cos(k * pitch), s = Math.sin(k * pitch), N = (NS + 1) * (NC + 1), I = (i, j) => i * (NC + 1) + j;
    for (const side of [1, -1]) for (let i = 0; i <= NS; i++) for (let j = 0; j <= NC; j++) { const p = at(i, j); pos.push(p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2] + side * tk / 2); }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NC; j++) {
      const a = I(i, j), b = I(i + 1, j), d = I(i, j + 1), e = I(i + 1, j + 1);
      idx.push(a, b, e, a, e, d, N + a, N + e, N + b, N + a, N + d, N + e);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    list.push(g);
  }
  const h = q.w * 0.52, rh = q.rh;
  const hub = revolve({ p: [0, 0, 0], a: [0, 0, 1], sg: 20, prof: [[-h, 0], [-h, rh * 0.94], [-h * 0.9, rh], [h * 0.8, rh], [h, rh * 0.86], [h, 0]] });
  list.push(hub);
  const g = mergeAll(list);
  g.computeBoundingSphere();
  return (rotors[key] = g);
}
/* One tube swept along a route, so a sagging conductor bends smoothly: a ring of vertices at
   each point, turned with the route (parallel transport) and widened at a bend so the tube
   keeps its bore through it. */
// A path without its first a and last b metres (trim: what of a conductor is inside its end fittings)
function cut(pts, a, b) {
  const off = (P, s) => { P = P.slice(); while (s > 0 && P.length > 1) { const d = P[1].map((v, i) => v - P[0][i]), L = Math.hypot(...d); if (L > s) { P[0] = P[0].map((v, i) => v + d[i] * s / L); break; } s -= L; if (P.length < 3) break; P.shift(); } return P; };
  return off(off(pts, a).reverse(), b).reverse();
}
// st [strands, lay]: texture coordinates that wind the outside layer's strands round it, a turn every lay metres
export function sweep(pts, r, around, st) {
  const sides = st ? around + 1 : around;   // (its seam twice, so the strands meet there)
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
      const ang = 2 * Math.PI * j / around, c = Math.cos(ang), s = Math.sin(ang);
      const e = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
      const k = 1 + sharp * dot(e, bend) * dot(e, bend), o = (i * sides + j) * 3;
      for (let m = 0; m < 3; m++) { pos[o + m] = P[i][m] + e[m] * r * k; nor[o + m] = e[m]; }
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < around; j++) {
    const a = i * sides + j, b = i * sides + (j + 1) % sides, c = a + sides, d = b + sides;
    idx.push(a, b, c, b, d, c);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  if (st) {
    const uv = new Float32Array(n * sides * 2);
    for (let i = 0, s = 0; i < n; i++) { if (i) s += Math.hypot(...V(P[i - 1], P[i])); for (let j = 0; j < sides; j++) uv.set([st[0] * (j / around - s / st[1]), 0.5], (i * sides + j) * 2); }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  }
  g.setIndex(idx);
  return g;
}
// Merge, dropping uv (not every geometry has the same attributes once transformed) and keeping indexes
export function mergeAll(list) {
  const gs = list.filter(Boolean);
  if (!gs.length) return null;
  // Keep uv only if every piece has it (a textured material); drop it otherwise
  const uv = gs.every(g => g.attributes.uv);
  for (const g of gs) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(uv && k === 'uv')) g.deleteAttribute(k);
  const use = gs.every(g => g.index) ? gs : gs.map(g => (g.index ? g.toNonIndexed() : g));
  const m = BGU.mergeGeometries(use, false);
  for (const g of gs) g.dispose();
  return m;
}

// The screen meshes use the same triangle order as the primitives for picking.
// Write straight into the final buffers, indexing even a mix of slabs and boxes.
// Cached pieces view their range of the merged vertex buffers instead of keeping
// a second copy. Their local indices still work when an edit moves that range.
export function mergeKept(list, textured, cache = true) {
  if (!list.length) return null;
  let vertices = 0, count = 0;
  for (const g of list) {
    vertices += g.attributes.position.count;
    count += g.index ? g.index.count : g.attributes.position.count;
  }
  const merged = new T.BufferGeometry();
  const indices = vertices >= 65535 ? new Uint32Array(count) : new Uint16Array(count);
  let vertex = 0, offset = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    if (g.index) {
      for (const i of g.index.array) indices[offset++] = vertex + i;
    } else {
      for (let i = 0; i < n; i++) indices[offset++] = vertex + i;
    }
    vertex += n;
  }
  merged.setIndex(new T.BufferAttribute(indices, 1));
  for (const name of textured ? ['position', 'normal', 'uv'] : ['position', 'normal']) {
    const size = name === 'uv' ? 2 : 3, data = new Float32Array(vertices * size);
    let start = 0;
    for (const g of list) {
      const attr = g.attributes[name], end = start + attr.array.length;
      data.set(attr.array, start);
      if (cache) attr.array = data.subarray(start, end);
      start = end;
    }
    merged.setAttribute(name, new T.BufferAttribute(data, size));
  }
  return merged;
}

/* ---- Fans that turn ----
   A rotor prim (geo.js) is a fan's hub and blades. Rotors stay out of the merged model: those of
   one size are one instanced mesh, so turning every fan in a yard only sets a matrix for each.
   They are shown at about 75 turns a minute, a twentieth of a real 450 mm fan's speed: at its own
   speed the blades would only flicker from frame to frame. Each starts at its own angle and keeps
   a slightly different pace, as fans on separate motors do. */
const FAN_RATE = 75 * 2 * Math.PI / 60000;   // radians a millisecond
export const isRotor = q => q.k === 'rotor';
export function fanSet(prims, matFor, opts = {}) {
  const by = new Map(), grp = new T.Group(), sets = [];
  for (const q of prims) if (isRotor(q)) { const k = [matOf(q), q.r, q.rh, q.n, q.w].join(); if (!by.has(k)) by.set(k, []); by.get(k).push(q); }
  const o = opts.origin || [0, 0];
  for (const qs of by.values()) {
    const mesh = new T.InstancedMesh(rotorGeom(qs[0]), matFor(matOf(qs[0])), qs.length);
    mesh.receiveShadow = true;
    mesh.userData.cached = true;   // its geometry is every fan's of that size
    const at = qs.map((q, i) => ({
      c: new T.Vector3(q.c[0] - o[0], q.c[1] - o[1], q.c[2]), r: q.r, o: q.o, ph: q.ph || 0, pace: 1 + 0.06 * Math.sin(i * 2.4 + qs.length),
      q: new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(...q.a)),
    }));
    grp.add(mesh); sets.push({ mesh, at });
  }
  const M = new T.Matrix4(), Q = new T.Quaternion(), Z = new T.Vector3(0, 0, 1), one = new T.Vector3(1, 1, 1);
  // Every fan where it stands ms after the start
  function turn(ms) {
    for (const { mesh, at } of sets) {
      at.forEach((f, i) => mesh.setMatrixAt(i, M.compose(f.c, Q.setFromAxisAngle(Z, f.ph + ms * FAN_RATE * f.pace).premultiply(f.q), one)));
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  turn(0);
  for (const { mesh } of sets) mesh.computeBoundingSphere();
  return { group: grp, sets, turn, n: sets.reduce((s, e) => s + e.at.length, 0), dispose() { for (const { mesh } of sets) mesh.dispose(); } };
}

/* The sky the metal and glaze reflect: a blue to pale horizon gradient, a ground that bounces
   warm grey, and a bright sun patch where the sun light sits. Built once a renderer, for a scene with
   that axis up. */
export function makeEnv(renderer, sun = SUN_DIR, up = 'z', zenith = [0.22, 0.42, 0.78]) {
  const sc = new T.Scene();
  const sky = new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 d; void main(){ float h = d.' + up + '; vec3 zen = vec3(' + zenith.join(', ') + '), hor = vec3(0.82, 0.88, 0.95), gr = vec3(0.30, 0.29, 0.26);'
      + ' vec3 c = h > 0.0 ? mix(hor, zen, pow(h, 0.55)) : mix(hor * 0.55, gr, smoothstep(0.0, 0.35, -h)); gl_FragColor = vec4(c * 1.6, 1.0); }',
  }));
  sc.add(sky);
  const sd = sun.clone().multiplyScalar(40), disc = new T.Mesh(new T.SphereGeometry(5, 12, 8), new T.MeshBasicMaterial({ color: new T.Color(16, 15, 13) }));
  disc.position.copy(sd); sc.add(disc);
  const pm = new T.PMREMGenerator(renderer), rt = pm.fromScene(sc, 0.03);
  pm.dispose(); sky.geometry.dispose(); sky.material.dispose(); disc.geometry.dispose(); disc.material.dispose();
  return rt.texture;
}
