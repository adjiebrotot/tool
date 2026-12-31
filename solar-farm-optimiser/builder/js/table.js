/* One table of panels in 3D, in its own axes: x across, y up, z along, its tube or ridge on the z axis; a fixed table
   is turned to lie along x. Its glass is one face a leaf at any distance, cut between the modules by its picture.
   What holds it comes at two levels: all of it near the eye, only what still shows across a few rows.
     table(k, posts)    k: { mount, tilt, side, W, L, rows }, posts: { n, gap, usual } -> { glass, near, far }
     glassOf(most)      the material of every glass face */
import { T, BGU } from '../../../substation-designer/builder/js/mesh.js';
import { painted } from '../../../farm-kit/plant.js';

const D2R = Math.PI / 180, MODULE = 1.14;
// Linear colour, roughness, metal
const GALV = [[0.46, 0.49, 0.51], 0.45, 0.75], ALU = [[0.74, 0.76, 0.78], 0.34, 0.85], DARK = [[0.03, 0.034, 0.04], 0.55, 0], GREY = [[0.55, 0.57, 0.58], 0.5, 0.1], BLUE = [[0.02, 0.05, 0.13], 0.2, 0];
const block = (w, h, l, x = 0, y = 0, z = 0) => new T.BoxGeometry(w, h, l).translate(x, y, z);
const pipe = (r, l, n, x = 0, y = 0, z = 0) => new T.CylinderGeometry(r, r, l, n).rotateX(Math.PI / 2).translate(x, y, z);
// An I section standing on the ground, its web along x
const post = (h, x, z, top) => [block(0.15, h, 0.007, x, top - h / 2, z), block(0.008, h, 0.1, x - 0.075, top - h / 2, z), block(0.008, h, 0.1, x + 0.075, top - h / 2, z)];
const strut = (a, b, w, d) => { const v = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = v.length(), g = new T.BoxGeometry(w, l, d); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize())); return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };

export function table(k, posts) {
  const glass = [], near = [], far = [], fixed = k.mount === 'fixed', ew = k.mount === 'ew', width = k.W * k.rows, n = Math.max(1, Math.round(k.L / MODULE)), pitch = k.L / n, at = Array.from({ length: posts.n }, (_, i) => (i - (posts.n - 1) / 2) * posts.gap);
  function leaf(tilt, offset = 0, drop = 0) {
    const place = g => g.rotateZ(tilt).translate(offset, drop, 0), put = (list, g, [c, r, m]) => list.push([place(g), c, r, m]);
    const face = new T.PlaneGeometry(width, k.L).rotateX(-Math.PI / 2), uv = face.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k.rows, uv.getY(i) * n);
    glass.push(place(face));
    for (const s of [-1, 1]) { put(far, block(0.035, 0.05, k.L, s * (width - 0.035) / 2, -0.027), ALU); put(far, block(width, 0.05, 0.035, 0, -0.027, s * (k.L - 0.035) / 2), ALU); }
    for (let r = 0; r < k.rows; r++) {
      const x = (r - (k.rows - 1) / 2) * k.W, w = k.W - 0.02, l = pitch - 0.02;
      for (let i = 0; i < n; i++) {
        const z = (i - (n - 1) / 2) * pitch;
        // The module's frame stands a few millimetres over its glass; its junction boxes hang under it
        for (const s of [-1, 1]) { put(near, block(w, 0.038, 0.011, x, -0.016, z + s * (l - 0.011) / 2), ALU); put(near, block(0.011, 0.038, l - 0.022, x + s * (w - 0.011) / 2, -0.016, z), ALU); }
        for (const f of [-0.3, 0, 0.3]) put(near, block(0.05, 0.018, 0.09, x + 0.03, -0.012, z + f * l), DARK);
        // Clamps between one module and the next
        if (i) for (const f of [-0.21, 0.21]) put(near, block(0.05, 0.012, 0.036, x + f * w, 0.007, z - pitch / 2), ALU);
      }
    }
    if (fixed || ew) {
      // Purlins along the table, on a rafter over every post
      for (let r = 0; r < k.rows; r++) for (const f of [-0.27, 0.27]) for (const list of [near, far]) put(list, block(0.045, 0.07, k.L - 0.1, (r - (k.rows - 1) / 2 + f) * k.W, -0.072), GALV);
      for (const z of at) for (const list of [near, far]) put(list, block(width * 0.92, 0.09, 0.06, 0, -0.152, z), GALV);
    } else for (let i = 0; i <= n; i++) put(near, block(Math.min(width * 0.5, 1.1), 0.055, 0.05, 0, -0.063, (i - n / 2) * pitch * (1 - 0.06 / k.L)), GALV);
  }
  if (ew) { const tilt = k.tilt * D2R; for (const s of [-1, 1]) leaf(-s * tilt, s * (width * Math.cos(tilt) / 2 + 0.05), -width * Math.sin(tilt) / 2); }
  else leaf(fixed ? -k.side * k.tilt * D2R : 32 * D2R);
  const put = (list, g, [c, r, m]) => list.push([g, c, r, m]), h = posts.usual + 1.4, tube = -0.17;
  if (fixed || ew) {
    const tilt = fixed ? -k.side * k.tilt * D2R : 0, c = Math.cos(tilt), s = Math.sin(tilt), drop = ew ? 0.02 : 0;
    for (const z of at) {
      for (const g of post(h, 0, z, -0.2 - drop)) put(near, g, GALV); put(far, block(0.13, h, 0.09, 0, -0.2 - h / 2, z), GALV);
      // Braces from low on the post out to the rafter
      const reach = Math.min(width * 0.3, 1.15), low = Math.min(0.95, posts.usual * 0.6); for (const q of fixed ? [-1, 1] : []) for (const list of [near, far]) put(list, strut([0, -0.2 - low, z + 0.055], [q * reach * c, q * reach * s - 0.17, z + 0.055], 0.05, 0.03), GALV);
      if (ew) for (const list of [near, far]) put(list, block(0.36, 0.12, 0.1, 0, -0.15, z), GALV);
    }
    // String cables tied along the back
    put(near, block(0.05, 0.03, k.L * 0.96, 0.1, -0.24), DARK);
  } else {
    put(near, new T.CylinderGeometry(0.075, 0.075, k.L, 8, 1).rotateY(Math.PI / 8).rotateX(Math.PI / 2).translate(0, tube, 0), GALV); put(far, block(0.13, 0.13, k.L, 0, tube), GALV);
    put(near, block(0.045, 0.04, k.L * 0.97, 0.1, tube - 0.05), DARK);
    const drive = at.reduce((b, z, i) => (Math.abs(z) < Math.abs(at[b]) ? i : b), 0);
    at.forEach((z, i) => {
      for (const g of post(h, 0, z, tube - 0.14)) put(near, g, GALV); put(far, block(0.13, h, 0.09, 0, tube - 0.12 - h / 2, z), GALV);
      if (i === drive) {
        // The slew drive with its motor, and the box that steers it under a panel of its own
        put(near, pipe(0.138, 0.17, 16, 0, tube, z), GREY); put(near, pipe(0.105, 0.28, 12, 0, tube, z), GALV); put(near, new T.CylinderGeometry(0.055, 0.055, 0.42, 10).rotateZ(Math.PI / 2).translate(0.2, tube - 0.19, z), GREY);
        put(near, block(0.34, 0.03, 0.2, 0, tube - 0.2, z), GALV); put(near, block(0.14, 0.42, 0.32, 0.17, tube - 0.62, z), GREY); put(near, block(0.2, 0.015, 0.4, 0.2, tube - 0.36, z), BLUE);
        put(far, block(0.24, 0.26, 0.2, 0.08, tube - 0.2, z), GREY);
      } else {
        // A bearing in its saddle
        put(near, pipe(0.125, 0.06, 14, 0, tube, z), DARK); put(near, block(0.3, 0.02, 0.12, 0, tube - 0.13, z), GALV); for (const s of [-1, 1]) put(near, block(0.025, 0.16, 0.08, s * 0.135, tube - 0.05, z), GALV);
      }
    });
    // The damper at each end, and the pile's earth strap
    for (const s of [-1, 1]) if (at.length > 1) put(near, strut([0.06, tube - 0.75, s * (posts.n - 1) / 2 * posts.gap + 0.09], [0.42, tube + 0.2, s * (posts.n - 1) / 2 * posts.gap + 0.09], 0.045, 0.045), DARK);
  }
  if (fixed) for (const list of [glass, near.map(q => q[0]), far.map(q => q[0])]) for (const g of list) g.rotateY(Math.PI / 2);
  const face = BGU.mergeGeometries(glass); glass.forEach(g => g.dispose());
  return { glass: face, near: painted(near).geometry, far: painted(far).geometry };
}

/* One half cut module: black cells in two halves, hair-thin busbars, an aluminium rim and the gap to its neighbour.
   Its mipmaps melt the lines away with distance, so no mesh a module is ever needed. */
function picture() {
  const W = 1024, H = 512, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d'), gap = 4, rim = 7;
  x.fillStyle = '#c3ccd2'; x.fillRect(gap, gap, W - 2 * gap, H - 2 * gap);
  x.fillStyle = '#16233a'; x.fillRect(gap + rim, gap + rim, W - 2 * (gap + rim), H - 2 * (gap + rim));
  const x0 = gap + rim + 8, y0 = gap + rim + 7, cw = (W - 2 * x0 - 14) / 24, ch = (H - 2 * y0) / 6;
  for (let j = 0; j < 6; j++) for (let i = 0; i < 24; i++) {
    const a = x0 + i * cw + (i > 11 ? 14 : 0), b = y0 + j * ch, tone = x.createLinearGradient(a, b, a + cw, b + ch), v = (i * 7 + j * 13) % 5;
    tone.addColorStop(0, ['#27416b', '#253e67', '#29446f', '#243c63', '#28426c'][v]); tone.addColorStop(1, ['#1b3054', '#1a2e51', '#1d3358', '#192c4d', '#1c3156'][v]);
    x.fillStyle = tone; x.beginPath(); x.roundRect(a + 0.8, b + 0.8, cw - 1.6, ch - 1.6, 5); x.fill();
    x.fillStyle = 'rgba(170,190,214,0.5)'; for (let q = 0; q < 9; q++) x.fillRect(a, b + 5 + q * (ch - 10) / 8, cw, 0.8);
  }
  x.fillStyle = 'rgba(190,205,222,0.55)'; x.fillRect(x0 + 12 * cw + 5, y0, 1.2, H - 2 * y0); x.fillRect(x0 + 12 * cw + 8.5, y0, 1.2, H - 2 * y0);
  return c;
}
export function glassOf(anisotropy = 8) {
  const map = new T.CanvasTexture(picture()); map.colorSpace = T.SRGBColorSpace; map.wrapS = map.wrapT = T.RepeatWrapping; map.anisotropy = Math.min(8, anisotropy);
  const m = new T.MeshStandardMaterial({ map, roughness: 0.14, metalness: 0, side: T.DoubleSide, alphaTest: 0.5 });
  // From behind it is the pale back glass, with the cells showing through
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = mix(vec3(0.5, 0.52, 0.54), diffuseColor.rgb, 0.35);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (!gl_FrontFacing) roughnessFactor = 0.6;');
  };
  return m;
}
