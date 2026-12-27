/* The cable of the editor in 3D: cut flat at one end, which is its cross-section, and with each layer cut
   back a step at the other so that the next one shows. Built from the layers the solver meshes, to scale
   but for the length of a step. cable-editor.js imports this file, and three.js with it, once the page is
   idle; until then, or without WebGL, the flat cross-section stands in its place (section.js, sheet).

   It draws a frame only when something moved. Every surface shares one shader, a layer is one mesh, and
   the cable is scaled to a diameter of 1, so the eye stays where the reader put it while they edit.
   The Cable Study Report takes its isometric pictures of the same model (createCamera, report/drawn.js). */

import { WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, Group, Mesh, BufferGeometry, BufferAttribute, MeshPhongMaterial, Color, DirectionalLight, HemisphereLight, Vector3, Quaternion } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { samples } from './engine/cable.js';
import { tone, strands, segments, named } from './section.js';

const TAU = 2 * Math.PI, N = 96, LEN = 2.4;   // points round a circle; length of the cable in diameters
const HOME = new Vector3(0.62, 0.36, 0.78).normalize(), SEL = new Color(0xf47230);
// How much of the length each layer shows, against the others
const share = q => ({ con: 1.5, ins: 1.35, sh: 1.25, arm: 1.3, jk: 1.7, ms: 1.1, fill: 0.55 })[q.key] || 0.72;

/* ---- Geometry, in mm: x and y across the cable as in its cross-section, z along it to the stripped end ---- */
/* Triangles from rows of points [x, y, z, nx, ny, nz], each row closed on itself. A row runs anticlockwise
   about the way its surface faces, and the next one lies to its left. */
class Shape {
  p = []; n = []; i = [];
  rows(R) {
    const m = R[0].length, at = this.p.length / 3; for (const r of R) for (const q of r) { this.p.push(q[0], q[1], q[2]); this.n.push(q[3], q[4], q[5]); }
    for (let a = 0; a < R.length - 1; a++) for (let j = 0; j < m; j++) { const b = at + a * m, k = (j + 1) % m; this.i.push(b + j, b + k, b + m + j, b + m + j, b + k, b + m + k); }
  }
  /* A flat face between two outlines, up: towards the stripped end. */
  face(out, inn, z, up = true) { const s = up ? 1 : -1, f = l => l.map(q => [q[0], q[1], z, 0, 0, s]); this.rows(up ? [f(out), f(inn)] : [f(inn), f(out)]); }
  wall(out, z0, z1) { this.rows([z0, z1].map(z => out.map(q => [q[0], q[1], z, q[2], q[3], 0]))); }
  get geometry() { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3)); g.setIndex(this.i); return g; }
}
/* A wire about the middle (cx, cy), at radius R and angle a, turning t radians a mm. sec: its section, points
   [out, along the ring, and the normal the same way]. Its cut face shows at the stripped end, z1. */
function wire(s, cx, cy, R, a, sec, z0, z1, t = 0) {
  const m = Math.max(1, Math.ceil(Math.abs(t * (z1 - z0)) / 0.12)), at = z => { const w = a + t * (z - z1), c = Math.cos(w), d = Math.sin(w); return sec.map(q => [cx + (R + q[0]) * c - q[1] * d, cy + (R + q[0]) * d + q[1] * c, z, q[2] * c - q[3] * d, q[2] * d + q[3] * c, 0]); };
  s.rows(Array.from({ length: m + 1 }, (_, i) => at(z0 + (z1 - z0) * i / m))); cap(s, at(z1), z1);
}
const cap = (s, out, z, up = true) => { const x = out.reduce((a, q) => a + q[0], 0) / out.length, y = out.reduce((a, q) => a + q[1], 0) / out.length; s.face(out, out.map(() => [x, y]), z, up); };
const round = (r, k = 14) => Array.from({ length: k }, (_, i) => { const c = Math.cos(TAU * i / k), s = Math.sin(TAU * i / k); return [r * c, r * s, c, s]; });
const flat = (d, w) => { const h = d / 2, b = w / 2; return [[h, -b, 1, 0], [h, b, 1, 0], [h, b, 0, 1], [-h, b, 0, 1], [-h, b, -1, 0], [-h, -b, -1, 0], [-h, -b, 0, -1], [h, -b, 0, -1]]; };

/* One layer of one core, or of the whole cable: it shows from a to b along the length. s: its own colour,
   e: the dark of its edges and gaps. */
function layer(c, L, q, core, a, b, s, e) {
  const S = L.S && L.core.includes(q) ? L.S : [[0, 0]], { x, y, rot } = core, eps = L.De * 0.002, wound = q.wires && q.wires.lay > 0 ? TAU / q.wires.lay : 0;
  const ring = r => samples(S, r, N, rot, x, y).map(([px, py, nx, ny]) => [px + nx * r, py + ny * r, nx, ny]);
  const mid = [x, y]; if (S.length > 1) { const o = ring(0); mid[0] = o.reduce((v, p) => v + p[0], 0) / N; mid[1] = o.reduce((v, p) => v + p[1], 0) / N; }
  const out = ring(q.r1), inn = q.r0 ? ring(q.r0) : out.map(() => mid), gap = () => { e.face(out, inn, a); e.face(out, inn, 0, false); };
  const l = q.key === 'con' && c.con.shape !== 'solid' ? strands(c, L, q) : [];   // (none fit in the smallest sectors)
  if (l.length) {   // strands: the outer layer wound, the others by their ends
    const r = l[l.length - 1][2], co = Math.cos(rot), si = Math.sin(rot), turn = L.S ? 0 : TAU / (22 * q.r1); gap(); e.wall(ring(q.r1 - r), a, b); e.face(ring(q.r1 - r), inn, b);
    const edge = L.S ? samples(S, q.r1 - r, Math.floor(ring(q.r1 - r).reduce((v, p, i, o) => v + Math.hypot(p[0] - o[(i + 1) % N][0], p[1] - o[(i + 1) % N][1]), 0) / (2 * r)), 0).map(p => [p[0] + p[2] * (q.r1 - r), p[1] + p[3] * (q.r1 - r)]) : l.filter(p => Math.hypot(p[0], p[1]) > q.r1 - 1.5 * r);
    for (const p of edge) wire(s, x, y, Math.hypot(p[0], p[1]), Math.atan2(p[1], p[0]) + rot, round(r), a, b + eps, turn);
    for (const [u, v, w] of l) { const o = round(w).map(p => [x + u * co - v * si + p[0], y + u * si + v * co + p[1]]); cap(s, o, -eps, false); if (L.S || !edge.some(p => p[0] === u && p[1] === v)) cap(s, o, b + eps); }
    for (const t of segments(c)) for (const [z, up] of [[b + 2 * eps, true], [-2 * eps, false]]) { const g = 0.35 + q.r1 * 0.01, n = [-Math.sin(t) * g, Math.cos(t) * g], p = [Math.cos(t) * q.r1, Math.sin(t) * q.r1]; cap(e, [[-n[0], -n[1]], [p[0] - n[0], p[1] - n[1]], [p[0] + n[0], p[1] + n[1]], [n[0], n[1]]], z, up); }
  } else if (q.wires) {   // screen or armour wires, a second layer wound the other way
    gap(); e.wall(inn, a, b); const { n, d, w, two } = q.wires, sec = w ? flat(d * 0.94, w) : round(d / 2, n > 70 ? 10 : 14);
    for (let j = 0; j < (two ? 2 : 1); j++) { const R = q.r0 + d * (j + 0.5), z = two && !j ? b : two ? (a + b) / 2 : b; if (two && !j) e.face(ring(q.r0 + d), inn, a); for (let i = 0; i < n; i++) { const t = TAU * i / n + j * Math.PI / n, C = Math.cos(t), D = Math.sin(t); wire(s, x, y, R, t, sec, a, z, j ? -wound : wound); cap(s, sec.map(p => [x + (R + p[0]) * C - p[1] * D, y + (R + p[0]) * D + p[1] * C]), -eps, false); } }
  } else if (q.cor) {   // corrugated: a crest at each cut
    const p = c.sh.pitch || 25, m = Math.max(2, Math.ceil((b - a) / p * 14)), w = TAU / p, h = q.cor / 2, wall = ring(q.r1 - q.t); gap(); e.face(wall, inn, b); s.face(out, wall, b); s.face(out, wall, -eps, false);
    s.rows(Array.from({ length: m + 1 }, (_, i) => { const z = a + (b - a) * i / m, f = w * (z - b), r = q.r1 - h * (1 - Math.cos(f)), k = h * w * Math.sin(f), l = Math.hypot(1, k); return ring(r).map(o => [o[0], o[1], z, o[2] / l, o[3] / l, k / l]); }));
  } else {
    const back = q.key === 'fill' ? eps : 0; s.wall(out, a, b); s.face(out, inn, b); s.face(out, inn, back, false);
    if (q.key === 'arm' || (q.key === 'ms' && c.ms.type === 'tape')) for (let i = 0; i < 2; i++) wire(e, x, y, q.r1, i * Math.PI, round(L.De * 0.003, 5), a, b, TAU / (2.2 * q.r1));   // the edge of a tape
  }
}
/* Where each layer shows along the length, [from, to] in mm, and one Shape pair for each. */
function model(c, L) {
  const seq = [...L.core.filter(q => q.key !== 'duct'), ...L.outer].reverse(), u = LEN * L.De / seq.reduce((a, q) => a + share(q), 0), at = new Map(), parts = []; let z = 0;
  for (const q of seq) at.set(q, [z, z += share(q) * u]);
  const duct = L.core.find(q => q.key === 'duct'); if (duct) at.set(duct, [z - L.De * 0.004, z - L.De * 0.004]);
  for (const [q, [a, b]] of at) { const s = new Shape(), e = new Shape(); for (const k of L.core.includes(q) ? L.cores : [{ x: 0, y: 0, rot: 0 }]) layer(c, L, q, k, a, b, s, e); parts.push({ q, s, e }); }
  return { at, parts };
}

/* ---- What the editor's view and the report's camera share ---- */
// The light goes with the eye, so no side of the cable is ever in the dark
function light(scene, cam) { const sun = (x, y, z, i) => { const l = new DirectionalLight(0xffffff, i); l.position.set(x, y, z); cam.add(l, l.target); }; sun(-0.5, 1, 0.9, 2); sun(1, 0.1, 0.7, 1.1); sun(0, 0.9, -0.8, 0.9); scene.add(new HemisphereLight(0xffffff, 0x9aa3b0, 1.15), cam); }
// The materials are kept and coloured again: with none left, three.js would compile the shader for every edit
function painter() { const kept = []; return (i, col, metal) => { const m = kept[i] ||= new MeshPhongMaterial(); m.specular.set(metal ? col : 0x26282c); if (metal) m.specular.lerp(new Color(0xffffff), 0.35).multiplyScalar(0.5); m.shininess = metal ? 34 : 22; return m; }; }
/* The cable c in the group body, in place of the one before. Gives where each layer shows along it. */
function fill(body, paint, c, L) {
  for (const m of body.children) m.geometry.dispose(); body.clear(); const M = model(c, L);
  for (const { q, s, e } of M.parts) { const [f, g] = tone(c, q); for (const [sh, col] of [[s, f], [e, g]]) if (sh.i.length) { const m = new Mesh(sh.geometry, paint(body.children.length, col, !!q.metal && sh === s)); m.userData = { key: q.key, col }; m.material.color.set(col); body.add(m); } }
  body.rotation.y = Math.PI / 2; body.scale.setScalar(1 / L.De); body.position.x = -LEN / 2; return M.at;
}
/* Points round the edge of every step, which hold the whole cable between them: f(x, y, z), in diameters. */
function edges(L, at, f) {
  const reach = (r, z) => { for (let i = 0; i < 24; i++) f(z / L.De - LEN / 2, r / L.De * Math.sin(TAU * i / 24), r / L.De * Math.cos(TAU * i / 24)); };
  reach(L.De / 2, 0); for (const [l, [, z]] of at) reach(l.r1 + (!L.core.includes(l) ? 0 : L.S ? L.Rf - L.rCore : Math.hypot(L.cores[0].x, L.cores[0].y)), z);
}
/* The point of each layer that a label leads to, seen by cam (-1 to 1 each way): on the part of it that faces
   the eye, which is the band it shows, its cut face when seen end on, or the cross-section when seen from behind. */
function pointer(cam, L, at) {
  const eye = cam.getWorldDirection(new Vector3()).negate(), up = new Vector3(0, 1, 0).applyQuaternion(cam.quaternion), right = new Vector3(1, 0, 0).applyQuaternion(cam.quaternion), along = eye.x, p = new Vector3();
  // across the cable, in its own x and y: towards the eye, and the edge seen highest or nearest the labels
  let fx = -eye.z, fy = eye.y, l = Math.hypot(fx, fy); if (l < 0.02) { fx = -up.z; fy = up.y; l = Math.hypot(fx, fy); } fx /= l; fy /= l; let sx = -fy, sy = fx; if (sy * (up.y + right.y * 0.5) - sx * (up.z + right.z * 0.5) < 0) { sx = -sx; sy = -sy; }
  const dx = fx * 0.5 + sx * 0.866, dy = fy * 0.5 + sy * 0.866, back = along < -0.6, t = back ? 1 : Math.max(0, Math.min(1, (along - 0.72) / 0.2));
  return q => {
    const [a, b] = at.get(q), own = L.core.includes(q), r = q.r1 + (((q.r0 + q.r1) / 2) - q.r1) * t, z = back ? 0 : (a + b) / 2 + (b - a) / 2 * t; let x = 0, y = 0;
    if (own) { const k = L.cores.reduce((m, n) => { const f = n => L.S ? Math.cos(n.rot) * dx + Math.sin(n.rot) * dy : n.x * dx + n.y * dy; return f(n) > f(m) + 1e-6 ? n : m; }), C = Math.cos(k.rot), D = Math.sin(k.rot); x = k.x; y = k.y; if (L.S) { const s = L.S.reduce((m, n) => { const f = n => (n[0] * C - n[1] * D) * dx + (n[0] * D + n[1] * C) * dy; return f(n) > f(m) ? n : m; }); x += s[0] * C - s[1] * D; y += s[0] * D + s[1] * C; } }
    if (q.key === 'fill' && t > 0.5) { const n = L.cores.length, w = Array.from({ length: n }, (_, i) => Math.PI / 2 + TAU * (i + 0.5) / n).reduce((m, v) => Math.cos(v) * dx + Math.sin(v) * dy > Math.cos(m) * dx + Math.sin(m) * dy ? v : m); x = 0.93 * q.r1 * Math.cos(w) - r * dx; y = 0.93 * q.r1 * Math.sin(w) - r * dy; }   // between two cores
    return p.set(z / L.De - LEN / 2, (y + r * dy) / L.De, -(x + r * dx) / L.De).project(cam);
  };
}

/* ---- The view of the cable editor ---- */
export function createView() {
  const ren = new WebGLRenderer({ antialias: true, alpha: true }), canvas = ren.domElement, scene = new Scene(), cam = new PerspectiveCamera(26, 1, 0.05, 60), body = new Group(), ctl = new OrbitControls(cam, canvas);
  canvas.className = 'cds-ed-3d'; canvas.setAttribute('aria-hidden', 'true'); ren.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); scene.add(body); light(scene, cam);
  ctl.enableDamping = true; ctl.dampingFactor = 0.14; ctl.rotateSpeed = 0.5; ctl.zoomToCursor = true; ctl.minDistance = 0.75;
  let c = null, L = null, at = null, key = '', W = 0, H = 0, raf = 0, far = 6, moved = false, rows = [];
  const draw = () => { raf ||= requestAnimationFrame(frame); };
  ctl.addEventListener('change', draw); ctl.addEventListener('start', () => { moved = true; }); canvas.addEventListener('webglcontextrestored', draw);
  function frame() { raf = 0; ctl.maxTargetRadius = Math.max(0, Math.min(1.3, 1.8 * (1 - cam.position.distanceTo(ctl.target) / far))); ctl.update(); ren.render(scene, cam); leaders(); }   // zoomed out, the cable is back in the middle
  const paint = painter();
  /* As near as the whole cable can be seen from where the view starts, and its cross-section end on. */
  function home() {
    const q = new Quaternion(), v = new Vector3(), ty = Math.tan(cam.fov * Math.PI / 360) * 0.93, tx = ty * W / H; let d = LEN / 2 + 0.5 / ty; cam.position.copy(HOME); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0); q.copy(cam.quaternion).invert();
    edges(L, at, (x, y, z) => { v.set(x, y, z).applyQuaternion(q); d = Math.max(d, v.z + Math.abs(v.x) / tx, v.z + Math.abs(v.y) / ty); });
    far = d; ctl.maxDistance = d * 1.7; ctl.target.set(0, 0, 0); cam.position.copy(HOME).multiplyScalar(d); ctl.update();
  }
  /* The leader of each label, to its layer. */
  function leaders() {
    const to = pointer(cam, L, at);
    rows.forEach(({ el, q }) => {
      const p = to(q), X = (p.x + 1) / 2 * W, Y = (1 - p.y) / 2 * H, on = X > 0 && X < W && Y > 0 && Y < H, lx = +el.dataset.x, ly = +el.dataset.y, line = el.children[0], dot = el.children[1];
      line.setAttribute('d', on ? `M${X.toFixed(1)} ${Y.toFixed(1)}L${lx - 6} ${ly}H${lx}` : ''); dot.setAttribute('cx', X.toFixed(1)); dot.setAttribute('cy', Y.toFixed(1)); dot.setAttribute('visibility', on ? 'visible' : 'hidden');
    });
  }
  return {
    canvas,
    /* The cable c on w by h px. hi: the parts to light, labels: the svg of section.js's sheet. */
    show(cable, layers, w, h, hi, labels) {
      const k = JSON.stringify(cable), size = w !== W || h !== H, made = k !== key; if (made) { c = cable; L = layers; key = k; } if (size) { W = w; H = h; ren.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
      if (made) at = fill(body, paint, c, L); if (!moved && (made || size)) home(); for (const m of body.children) { const on = hi && hi.includes(m.userData.key); m.material.color.set(m.userData.col).lerp(SEL, on ? 0.7 : 0); m.material.emissive.copy(SEL).multiplyScalar(on ? 0.18 : 0); }
      const list = named(L); rows = [...labels.querySelectorAll('.cds-lbl')].map((el, i) => ({ el, q: list[i] })); cancelAnimationFrame(raf); frame();
    },
    /* Back to where the view starts, the next time a cable is shown. */
    reset() { moved = false; key = ''; }
  };
}

/* ---- The report's camera ---- */
/* Off the screen, looking along (1, 1, 1): the isometric view, with the cable running down to the right and its
   stripped end in front. take(c, L, w, h, q): the cable as large as it goes in w by h, q pixels to each, with
   nothing behind it, and where the label of a layer leads, in the same w by h. close() gives the graphics memory back. */
export function createCamera() {
  const ren = new WebGLRenderer({ antialias: true, alpha: true }), scene = new Scene(), cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 20), body = new Group(), paint = painter(), v = new Vector3();
  ren.setPixelRatio(1); ren.setClearColor(0, 0); scene.add(body); light(scene, cam); cam.position.set(6, 6, 6); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  return {
    take(c, L, w, h, q) {
      const at = fill(body, paint, c, L); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      edges(L, at, (x, y, z) => { v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); });
      const u = Math.max((x1 - x0) / w, (y1 - y0) / h) * 1.01, mx = (x0 + x1) / 2, my = (y0 + y1) / 2; Object.assign(cam, { left: mx - u * w / 2, right: mx + u * w / 2, bottom: my - u * h / 2, top: my + u * h / 2 }); cam.updateProjectionMatrix();
      ren.setSize(w * q, h * q, false); ren.render(scene, cam); const src = ren.domElement.toDataURL('image/png'), to = pointer(cam, L, at);
      return { src, w, h, to: l => { const p = to(l); return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h]; } };
    },
    close() { for (const m of body.children) m.geometry.dispose(); ren.dispose(); ren.forceContextLoss(); }
  };
}
