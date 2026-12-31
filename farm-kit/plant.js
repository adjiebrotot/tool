/* The plant that stands on a wind or solar farm, meshed the way the Substation Designer meshes it (its own
   mesh.js and materials, and its own transformers, switchgear and fences, baked into plant/pieces.js), and
   drawn so that a hundred stations still turn smoothly.

   A piece is cut into cells of 14 m, and each cell is meshed at four levels of detail: every bolt near the eye,
   no small fittings across a yard, plain shapes from across the farm, and only its bulk from further. A level is
   one mesh for everything untextured (its colour, roughness and metal are written in its vertices) and one a
   texture, instanced over every place the piece stands. A level is meshed the first time it is needed, a few
   milliseconds of them a frame, with a coarser one standing in until then.

     const P = createPlant({ wake })                 P.group, z up
     P.add(name, x, y, z, turn, o)                   turn anticlockwise in degrees; o: { k, slope, tint }
     P.update(eye, tall, now)                        after the camera moves; now: mesh what is missing at once
     P.define(name, make)                            a piece of the caller's own, one for each name: prims, or { cells }
     P.clear()                                       takes everything off, keeping the meshes made */
import { T, MAT, NO_SHADOW, isNet, matOf, fineOf, texture, primGeoms, insulatorFar } from '../substation-designer/builder/js/mesh.js';
import { latMembers } from '../substation-designer/builder/js/geo.js';
import { PIECES, SIGNS } from './plant/pieces.js';
import { SKIDS } from './skids.js';

export const CELL = 14, NEAR = 45, REACH = [NEAR, 150, 900];

/* ── Surfaces ── */
/* One material for everything plain and one a texture. Colour, roughness and metal come with each vertex, so
   a transformer in nine materials is one draw. */
const SURFACE = new Map();
export function surface(kind) {
  if (SURFACE.has(kind)) return SURFACE.get(kind);
  const net = kind === 'mesh' || kind === 'chain', o = { vertexColors: true, roughness: 1, metalness: 1 };
  if (kind === 'signs') o.map = signSheet(); else if (kind !== 'plain') o.map = texture(kind);
  if (net) Object.assign(o, { transparent: true, alphaTest: 0.02, side: T.DoubleSide, depthWrite: false });
  const m = new T.MeshStandardMaterial(o);
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 rm;\nvarying vec2 vRM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;');
  };
  m.customProgramCacheKey = () => 'plant';
  m.userData.shared = true;
  SURFACE.set(kind, m);
  return m;
}
let sheet = null;
const waiting = new Set();
function signSheet() {
  if (sheet) return sheet;
  sheet = new T.TextureLoader().load(new URL('plant/signs.webp', import.meta.url).href, () => waiting.forEach(f => f()));
  sheet.colorSpace = T.SRGBColorSpace; sheet.anisotropy = 8;
  return sheet;
}

/* ── One level of a cell ── */
const LOOK = new Map();
function lookOf(m) {
  if (LOOK.has(m)) return LOOK.get(m);
  const s = MAT[m] || MAT.alu, c = new T.Color(s.c);
  if (s.t) c.multiplyScalar(1 / ((texture(s.t).userData || {}).mean || 1));
  const b = v => Math.max(0, Math.min(255, Math.round(v * 255))), v = { kind: s.t || 'plain', c: [b(c.r), b(c.g), b(c.b), 255], rm: [b(s.r ?? 0.6), b(s.m || 0)], shade: !NO_SHADOW.has(m) };
  LOOK.set(m, v);
  return v;
}
// The three spans of a primitive, longest first
function spans(q) {
  const r = 2 * Math.max(q.r || 0, q.r2 || 0);
  if (q.k === 'box') return q.s.slice().sort((a, b) => b - a);
  if (q.k === 'ext') { const w = Math.max(...q.pg.map(p => p[0])) - Math.min(...q.pg.map(p => p[0])), h = Math.max(...q.pg.map(p => p[1])) - Math.min(...q.pg.map(p => p[1])); return [q.len, w, h].sort((a, b) => b - a); }
  if (q.k === 'slab') return [9, 9, q.h];
  if (q.k === 'rev') { const d = 2 * Math.max(...q.prof.map(p => p[1])), l = Math.abs(q.prof[q.prof.length - 1][0] - q.prof[0][0]); return [Math.max(d, l), Math.min(d, l), d]; }
  if (q.k === 'ring') return [2 * q.R, r, r];
  if (q.k === 'sph') return [r, r, r];
  if (q.k === 'rotor') return [r, r, q.w];
  if (q.k === 'lat') return [Math.hypot(...q.q.map((v, i) => v - q.p[i])), q.w, q.w];
  if (q.k === 'tube') { let l = 0; for (let i = 1; i < q.pts.length; i++) l += Math.hypot(...q.pts[i].map((v, j) => v - q.pts[i - 1][j])); return [l, r, r]; }
  if (q.k === 'bolts') return [0.03, 0.03, 0.03];
  return [Math.max(q.len, r), Math.min(q.len, r), r];
}
/* The same primitive in as few faces as its size on the screen needs: level 2 from 150 m, level 3 from 900 m */
function plainly(q, level, out) {
  const sides = level > 2 ? 5 : 8, stand = (g, p, a, l) => { g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...a))); g.translate(...p.map((v, i) => v + a[i] * l / 2)); return g; };
  if (q.k === 'box' && !q.plate) { const g = new T.BoxGeometry(...q.s); if (q.yaw) g.rotateZ(q.yaw); out.push(g.translate(...q.c)); return; }
  if (q.k === 'ins') { out.push(stand(new T.CylinderGeometry(q.r * 0.82, q.r * 0.9, q.len, 6), q.p, q.a, q.len)); return; }
  if (q.k === 'cyl') { out.push(stand(new T.CylinderGeometry(q.r2 ?? q.r, q.r, q.len, sides), q.p, q.a, q.len)); return; }
  if (q.k === 'rev') { primGeoms({ ...q, sg: sides, prof: q.prof.length > 9 ? q.prof.filter((v, i, l) => !i || i === l.length - 1 || Math.abs(v[1] - l[i - 1][1]) > 0.02) : q.prof }, out); return; }
  if (q.k === 'ring') { primGeoms({ ...q, sg: [4, 10] }, out); return; }
  if (q.k === 'sph') { out.push(new T.IcosahedronGeometry(q.r, 1).translate(...q.c)); return; }
  if (q.k === 'rotor') { out.push(stand(new T.CylinderGeometry(q.r, q.r, 0.05, 10), q.c, q.a, 0)); return; }
  if (q.k === 'lat' && level > 2) {
    // Its four corner angles, thick enough to be seen
    const M = latMembers(q); if (!M) return;
    for (const [a, b] of M.chords) { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d); if (l > 0.01) out.push(stand(new T.CylinderGeometry(0.09, 0.09, l, 3), a, d.map(v => v / l), l)); }
    return;
  }
  if (q.k === 'ext') {
    const xs = q.pg.map(p => p[0]), ys = q.pg.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const plate = q.len < 0.6 && q.pg.length > 4;   // (a wall with its doorways keeps its outline)
    primGeoms(plate ? q : { ...q, pg: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], holes: undefined }, out); return;
  }
  primGeoms(q, out);
}
const wanted = (q, level) => {
  if (level === 0) return true;
  if (level === 1) return !fineOf(q);
  if (q.fine || q.k === 'bolts') return false;
  const [a, b] = spans(q);
  if (q.pic) return level === 2 && a > 0.5;
  if (isNet(q.m)) return true;
  return level === 2 ? a > 0.32 && b > 0.045 : a > 1.1 && b > 0.28;
};
function compileLevel(list, level) {
  const by = new Map(), sphere = new T.Sphere(), box = new T.Box3(), p = new T.Vector3();
  for (const [q, ...places] of list) {
    if (!wanted(q, level)) continue;
    const L = q.plate ? { kind: 'signs', c: [255, 255, 255, 255], rm: [150, 0], shade: false } : lookOf(matOf(q)), out = [];
    if (level === 0) primGeoms(q, out); else if (level === 1) { if (q.k === 'ins') out.push(insulatorFar(q)); else primGeoms(q, out); } else plainly(q, level, out);
    const key = L.kind + (L.shade ? '' : '~');
    if (!by.has(key)) by.set(key, { kind: L.kind, shade: L.shade, parts: [], nv: 0, ni: 0 });
    const b = by.get(key);
    for (const g of out) {
      if (!g) continue;
      if (level > 1 && L.kind !== 'plain' && !g.attributes.uv) flatUV(g, (MAT[q.m] || {}).tile || 2);
      if (q.plate) signUV(g, q.pic);
      b.parts.push([g, places, L]);
      b.nv += g.attributes.position.count * places.length; b.ni += (g.index ? g.index.count : g.attributes.position.count) * places.length;
    }
  }
  const meshes = [];
  for (const b of by.values()) {
    const pos = new Float32Array(b.nv * 3), nor = new Int8Array(b.nv * 4), col = new Uint8Array(b.nv * 4), rm = new Uint8Array(b.nv * 4), uv = b.kind === 'plain' ? null : new Float32Array(b.nv * 2), idx = b.nv > 65535 ? new Uint32Array(b.ni) : new Uint16Array(b.ni);
    let v = 0, n = 0;
    for (const [g, places, L] of b.parts) {
      const P = g.attributes.position.array, N = g.attributes.normal.array, U = uv && g.attributes.uv && g.attributes.uv.array, I = g.index && g.index.array, count = P.length / 3;
      for (const o of places) {
        for (let i = 0; i < count; i++) {
          const a = v + i;
          p.set(P[3 * i] + o[0], P[3 * i + 1] + o[1], P[3 * i + 2] + o[2]); box.expandByPoint(p);
          pos[3 * a] = p.x; pos[3 * a + 1] = p.y; pos[3 * a + 2] = p.z;
          nor[4 * a] = Math.round(N[3 * i] * 127); nor[4 * a + 1] = Math.round(N[3 * i + 1] * 127); nor[4 * a + 2] = Math.round(N[3 * i + 2] * 127);
          col.set(L.c, 4 * a); rm[4 * a] = L.rm[0]; rm[4 * a + 1] = L.rm[1];
          if (U) { uv[2 * a] = U[2 * i]; uv[2 * a + 1] = U[2 * i + 1]; }
        }
        if (I) for (let i = 0; i < I.length; i++) idx[n++] = v + I[i]; else for (let i = 0; i < count; i++) idx[n++] = v + i;
        v += count;
      }
      g.dispose();
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 4, true));
    g.setAttribute('color', new T.BufferAttribute(col, 4, true)); g.setAttribute('rm', new T.BufferAttribute(rm, 4, true));
    if (uv) g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(new T.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    meshes.push({ geometry: g, kind: b.kind, shade: b.shade });
  }
  if (!box.isEmpty()) box.getBoundingSphere(sphere);
  return { meshes, sphere, tris: meshes.reduce((s, m) => s + m.geometry.index.count / 3, 0) };
}
function flatUV(g, tile) {
  const P = g.attributes.position, N = g.attributes.normal, uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) { const z = Math.abs(N.getZ(i)) > 0.7; uv[2 * i] = (z || Math.abs(N.getY(i)) > 0.7 ? P.getX(i) : P.getY(i)) / tile; uv[2 * i + 1] = (z ? P.getY(i) : P.getZ(i)) / tile; }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
}
function signUV(g, pic) {
  const [x, y, w, h] = SIGNS.at[(typeof pic === 'string' ? SIGNS.kinds[pic] : pic) - 1], uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / SIGNS.w, 1 - (y + (1 - uv.getY(i)) * h) / SIGNS.h);
}

/* Geometry a caller made itself, each piece with its own colour or a colour a vertex, as one mesh on the plain
   surface: parts [[geometry, colour (linear, [r, g, b] or three a vertex), roughness, metal]] */
export function painted(parts, rough = 0.6) {
  let n = 0; for (const [g] of parts) n += (g.index || g.attributes.position).count;
  const pos = new Float32Array(3 * n), nor = new Int8Array(4 * n), col = new Uint8Array(4 * n), rm = new Uint8Array(4 * n), N = new T.Vector3(); let o = 0;
  for (const [g, c, r = rough, metal = 0] of parts) {
    const each = c.length > 3;
    const P = g.attributes.position, Q = g.attributes.normal, I = g.index;
    for (let i = 0; i < (I ? I.count : P.count); i++, o++) { const k = I ? I.getX(i) : i; pos.set([P.getX(k), P.getY(k), P.getZ(k)], 3 * o); N.fromBufferAttribute(Q, k).normalize(); nor.set([N.x * 127, N.y * 127, N.z * 127], 4 * o); const q = each ? 3 * k : 0; col.set([c[q] * 255, c[q + 1] * 255, c[q + 2] * 255, 255].map(v => Math.min(255, v)), 4 * o); rm[4 * o] = r * 255; rm[4 * o + 1] = metal * 255; }
    g.dispose();
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 4, true)); g.setAttribute('color', new T.BufferAttribute(col, 4, true)); g.setAttribute('rm', new T.BufferAttribute(rm, 4, true)); g.computeBoundingSphere();
  return { geometry: g, kind: 'plain', shade: true };
}
// Primitives meshed for a caller that places them itself: [{ geometry, kind, shade }], drawn with surface(kind)
export const meshed = (prims, i = 0) => compileLevel(prims.map(q => [q, [0, 0, 0]]), i).meshes;

/* ── Pieces ── */
/* What a piece is made of, cut into cells: each { list, c, r, levels }. Meshes are kept for as long as the page
   is open, whichever design or picture asks for them. */
const MADE = new Map();
function cellsOf(prims) {
  const by = new Map();
  for (const e of prims) {
    const [q, ...at] = Array.isArray(e) ? e : [e, [0, 0, 0]], a = q.c || q.p || (q.pts && q.pts[0]) || (q.pg ? [...q.pg[0], q.z0] : [0, 0, 0]);
    for (const o of at) {
      const k = Math.round((a[0] + o[0]) / CELL) + ',' + Math.round((a[1] + o[1]) / CELL);
      if (!by.has(k)) by.set(k, new Map());
      const m = by.get(k); if (!m.has(q)) m.set(q, [q]); m.get(q).push(o);
    }
  }
  return [...by.values()].map(m => ({ list: [...m.values()], levels: [] }));
}
export function piece(name) {
  if (MADE.has(name)) return MADE.get(name);
  const make = PIECES[name] ? () => PIECES[name].prims : SKIDS[name] || OWN.get(name);
  if (!make) return null;
  MADE.set(name, bound(name, make()));
  return MADE.get(name);
}
const OWN = new Map();
// Its cells with the sphere round each, measured on the coarsest level that draws anything
function bound(name, made) {
  const cells = made.cells || cellsOf(made);
  for (const c of cells) { c.levels = c.levels || []; for (let i = 3; i >= 0 && !(c.sphere && c.sphere.radius > 0); i--) c.sphere = level(c, i).sphere; }
  return { name, cells, reach: made.reach };
}
const level = (cell, i) => cell.levels[i] || (cell.levels[i] = cell.make ? drawn(cell.make(i)) : compileLevel(cell.list, i));
const drawn = l => { l.sphere = new T.Sphere().makeEmpty(); for (const m of l.meshes) { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); l.sphere.union(m.geometry.boundingSphere); } return l; };
export const sizeOf = name => (PIECES[name] ? PIECES[name].box : null);
// Free what a renderer that is going away holds of them; another one sends its own again
export function release() {
  for (const p of MADE.values()) for (const c of p.cells) for (const l of c.levels) if (l) for (const m of l.meshes) m.geometry.dispose();
  for (const m of SURFACE.values()) { if (m.map) m.map.dispose(); m.dispose(); }
}

export function createPlant({ wake = () => {} } = {}) {
  const group = new T.Group(), kinds = new Map(), M = new T.Matrix4(), V = new T.Vector3(), E = new T.Vector3(), up = new T.Vector3(0, 0, 1), Q = new T.Quaternion(), S = new T.Vector3();
  let idle = 0;
  waiting.add(wake);
  const self = { group, shadows: true, most: 0,
    define(name, make) { OWN.set(name, make); },
    /* k: its size; along: its length alone, drawn so many times longer; slope: how much it climbs a metre along its
       own x (a fence bay on a hill); tint: a colour its own colours are multiplied by */
    add(name, x, y, z, turn = 0, o = {}) {
      let K = kinds.get(name);
      if (!K) { const p = piece(name); if (!p) return false; kinds.set(name, K = { p, at: [], tint: [], cells: p.cells.map(c => ({ c, want: [], sets: [] })) }); }
      const k = o.k || 1; M.compose(V.set(x, y, z), Q.setFromAxisAngle(up, turn * Math.PI / 180), S.set(k * (o.along || 1), k, k));
      if (o.slope) { const e = M.elements; e[2] += o.slope * k; }
      K.at.push(M.clone()); if (o.tint) K.tint[K.at.length - 1] = o.tint;
      K.dirty = true;
      return true;
    },
    // Which level each place is drawn at, seen from eye (in the group's own metres) on a picture tall pixels high
    update(eye, tall = 900, now = false) {
      const zoom = Math.max(1, Math.min(2, tall / 1000)), reach = REACH.map(d => d * zoom); const until = performance.now() + 7; let due = false;
      for (const K of kinds.values()) for (const C of K.cells) {
        let changed = K.dirty;
        for (let i = 0; i < K.at.length; i++) {
          const m = K.at[i], k = Math.hypot(m.elements[0], m.elements[1]), d = E.copy(C.c.sphere.center).applyMatrix4(m).distanceTo(eye) - C.c.sphere.radius * k, most = K.p.reach || reach;
          let l = d < most[0] * k ? 0 : d < most[1] * k ? 1 : d < most[2] * k ? 2 : 3;
          if (l < self.most) l = self.most;
          if (!C.c.levels[l]) {
            // A few milliseconds of new meshes a frame; until its turn comes, the next coarser one there is
            if (now || performance.now() < until) level(C.c, l);
            else { due = true; while (l < 3 && !C.c.levels[l]) l++; }
          }
          if (C.want[i] !== l) { C.want[i] = l; changed = true; }
        }
        if (changed) this.fill(K, C);
      }
      for (const K of kinds.values()) K.dirty = false;
      if (due) wake(); else if (!now) this.warm(reach);
      return due;
    },
    fill(K, C) {
      for (let l = 0; l < 4; l++) {
        const ids = []; for (let i = 0; i < K.at.length; i++) if (C.want[i] === l) ids.push(i);
        let set = C.sets[l];
        if (!ids.length) { if (set) for (const m of set) m.visible = false; continue; }
        if (!set || (set[0] && set[0].userData.room < ids.length)) {
          if (set) for (const m of set) { group.remove(m); m.dispose(); }
          set = C.sets[l] = level(C.c, l).meshes.map(b => {
            const m = new T.InstancedMesh(b.geometry, b.material || surface(b.kind), K.at.length);
            Object.assign(m.userData, { shared: true, room: K.at.length, tint: b.tint }); m.castShadow = b.shade && l < 3; m.receiveShadow = l < 2; group.add(m); return m;
          });
        }
        for (const m of set) {
          ids.forEach((id, i) => { m.setMatrixAt(i, K.at[id]); if (K.tint.length && m.userData.tint) m.setColorAt(i, K.tint[id] || WHITE()); });
          m.count = ids.length; m.visible = true; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere();
        }
      }
      self.changed = true;
    },
    // Mesh the next level in while nothing else is happening, so coming closer does not wait for it
    warm() {
      clearTimeout(idle);
      idle = setTimeout(() => {
        for (const K of kinds.values()) for (const C of K.cells) for (const l of new Set(C.want)) if (l && l - 1 >= self.most && !C.c.levels[l - 1]) { level(C.c, l - 1); self.warm(); return; }
      }, 90);
    },
    rest() { clearTimeout(idle); },
    clear() {
      clearTimeout(idle);
      for (const K of kinds.values()) for (const C of K.cells) for (const set of C.sets) if (set) for (const m of set) { group.remove(m); m.dispose(); }
      kinds.clear();
    },
    dispose() { self.clear(); waiting.delete(wake); },
    get count() { let n = 0; for (const K of kinds.values()) n += K.at.length; return n; },
  };
  return self;
}
let white = null; const WHITE = () => white || (white = new T.Color(1, 1, 1));

/* ── A yard ── */
/* A fence round a line of places [x, y, z], a bay every 3 m, each leaning with the ground; gate: the index of the
   side a 6 m gate opens in. Works on level pads and across hills alike. */
export function fence(P, pts, { kind = 'fence', shut = true, gate = -1 } = {}) {
  const l = shut ? [...pts, pts[0]] : pts;
  for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1], l[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.05) continue;
    const at = f => a.map((v, j) => v + (b[j] - v) * f), turn = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, slope = (b[2] - a[2]) / len;
    const runs = i - 1 === gate && len > 9 ? [[0, len / 2 - 3.05], [len / 2 + 3.05, len]] : [[0, len]];
    for (const [s, e] of runs) { const n = Math.max(1, Math.round((e - s) / 3)), k = (e - s) / n / 3; for (let j = 0; j < n; j++) { const c = at((s + (j + 0.5) * (e - s) / n) / len); P.add(kind, c[0], c[1], c[2], turn, { slope, along: k }); } }
    if (runs.length > 1) { const c = at(0.5); P.add('gate', c[0], c[1], c[2], turn); }
  }
}

/* ── What stands in a yard ── */
/* Places pieces in a yard's own metres: at its middle [x, y, z], turned a degrees. A yard deeper than it is wide is
   laid out lying down and turned. */
export function yard(P, [x, y, z], a = 0) {
  const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180), at = (u, v, h = 0) => [x + u * c - v * s, y + u * s + v * c, z + h];
  const put = (name, u, v, turn = 0, o) => P.add(name, ...at(u, v), a + turn, o);
  put.at = at; put.turned = () => { const q = yard(P, [x, y, z], a + 90); return q; };
  return put;
}
// The fence round a yard l by w with its gate in the south side, and a light in each corner
function enclose(P, put, l, w, { kind = 'fence', lights = true, gate = true } = {}) {
  const X = l / 2 - 0.9, Y = w / 2 - 0.9;
  fence(P, [[-X, -Y], [X, -Y], [X, Y], [-X, Y]].map(q => put.at(...q)), { kind, gate: gate && l > 12 ? 0 : -1 });
  if (lights) for (const [u, v, t] of [[-1, -1, 45], [1, -1, 135], [1, 1, 225], [-1, 1, 315]]) put('light', u * (X - 1.1), v * (Y - 1.1), t);
}
/* The connection to the grid in a yard l by w: a transformer and the bay of the line it feeds, drawn for the class
   of voltage that fits, and the building with the switchgear and controls. Up to 52 kV there is no yard, only that. */
export function connection(P, put, l, w, kv) {
  if (w > l) { put = put.turned(); [l, w] = [w, l]; }
  enclose(P, put, l, w);
  const fits = ['feeder-220', 'feeder-132', 'feeder-66'].slice(kv > 170 ? 0 : kv > 90 ? 1 : 2).find(n => { const b = sizeOf(n); return kv > 52 && b[2] - b[0] + 9.5 < l - 3 && b[3] - b[1] < w - 3; });
  let x0 = -l / 2 + 2.4;
  if (fits) {
    const b = sizeOf(fits), long = b[2] - b[0], x = l / 2 - 2.6 - long / 2, room = x - long / 2 - x0, big = room > 14 && w > 32;
    put(fits, x, 0); put(big ? 'building' : 'switchroom', x0 + (big ? 6.6 : 5), 0, 90);
    x0 += big ? 14 : 10;
    if (room > 18) { put('tx2', x0 + 2, w / 2 - 5, 90); put('kiosk', x0 + 1, -w / 2 + 6); }
  } else {
    const big = l > 34 && w > 18; put(big ? 'building' : 'switchroom', x0 + (big ? 13.5 : 9.5), w > 24 ? w * 0.1 : 0);
    if (l > 44 && w > 18) { put('tx5', l / 2 - 9, w / 4 - 1); put('rmu', l / 2 - 9, -w / 4 + 1); put('kiosk', l / 2 - 15, -w / 4 + 1); }
  }
}
// A switch room on a pad of its own, with its station transformer where there is space
export function switching(P, put, l, w) {
  if (w > l) { put = put.turned(); [l, w] = [w, l]; }
  enclose(P, put, l, w, { lights: l > 24 });
  const big = l > 32 && w > 16; put(big ? 'building' : 'switchroom', big ? -l * 0.16 : 0, 0);
  if (l > 40) { put('tx2', l / 2 - 8, w / 5); put('kiosk', l / 2 - 8, -w / 5); }
}
export { enclose };
