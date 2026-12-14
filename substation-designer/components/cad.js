/* The component pages' downloads, made in the reader's browser from the builder's own code, so a
   file is the same piece the Substation Designer draws, at any voltage class:

     outline(type, kv, P)      the plan, front and side elevation of one piece, as projected outlines
     model(type, kv, P, name)  the piece as a GLB (an ArrayBuffer): the builder's 3D model of it,
                               one colour per material, centred on its plan, in metres, y up
     rig(type, kv, P, name)    the same, split into its still parts and the parts a switch moves,
                               for the page's 3D view to swing open and shut
     dxf2d(views, title)       the three views side by side in one DXF, in metres (R12, layered)
     dxf3d(glb, title)         a GLB's triangles as 3DFACE meshes, z up, in metres, a layer per material

   model() needs three.js, which the page maps to its CDN (an importmap, as the builder has).
   _build/components-assets.mjs draws the pages' pictures and measures their tables with these. */

const B = new URL('../builder/js/', import.meta.url).href;

// One piece in its own frame: x along the bay, y across it (phases at -p, 0, p), z up
async function piece(type, kv, P) {
  const [{ DEFS, resolveParams }, { classOf }] = await Promise.all([import(B + 'library.js'), import(B + 'classes.js')]);
  const defn = DEFS[type];
  let c;
  if (defn.kind === 'bay') { c = Object.assign({}, classOf(kv)); c.dsType = 'cb'; c.busType = 'strung'; }
  else c = Object.assign({ kv: 132, Um: 145, spanZ: 11.5 }, classOf(132));
  const R = resolveParams(defn, P, c);
  const o = defn.build(R, defn.kind === 'bay' ? { c, ph: [-c.p, 0, c.p], W: c.W, live: [], link: null } : { c });
  return { defn, P: R, prims: o.prims };
}

export async function outline(type, kv, P) {
  const [{ defn, P: R, prims }, { project, bboxOf }] = await Promise.all([piece(type, kv, P), import(B + 'project.js')]);
  const views = [
    { name: 'PLAN', sh: project(prims, { mode: 'plan' }) },
    { name: 'FRONT ELEVATION', sh: project(prims, { mode: 'elev', o: [0, 0], h: [1, 0], dmin: -1e9, dmax: 1e9 }) },
    { name: 'SIDE ELEVATION', sh: project(prims, { mode: 'elev', o: [0, 0], h: [0, -1], dmin: -1e9, dmax: 1e9 }) },
  ].map(v => ({ name: v.name, bb: bboxOf(v.sh), sh: v.sh.map(s => ({ t: s.t, pts: s.pts, c: s.c, r: s.r, r0: s.r0, cls: s.cls || 'eq', open: !!s.open, hid: !!s.hid, sub: !!s.sub, d: s.d || 0 })) }));
  return { views, P: R, name: defn.name };
}

export async function model(type, kv, P, name) {
  const [{ defn, prims }, { project, bboxOf }, { createView3d }] = await Promise.all([piece(type, kv, P), import(B + 'project.js'), import(B + 'view3d.js')]);
  const bb = bboxOf(project(prims, { mode: 'plan' }));
  for (const q of prims) q.o = 'piece';
  // The builder's 3D model, given just this piece (exportGLB reads only these three)
  const title = name || defn.name;
  const app = { S: { prims }, d: { meta: { title } }, nameOf: () => title };
  const blob = await createView3d(app, null, null).exportGLB({ plain: true, origin: [(bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2], name: title });
  return blob.arrayBuffer();
}

/* The piece for the page's 3D view, which swings a switch open and shut: still, the GLB of the
   parts that do not move (the same file as model() less its blades), and moving, the prims that
   do; pose(f) gives them in pose f (0 closed, 1 open) as a three.js group in the file's frame,
   and at is the pose they stand in (the switch's normal state). moving is empty for a piece
   with nothing that operates, and still is then the whole model. */
export async function rig(type, kv, P, name) {
  const [{ defn, prims }, { project, bboxOf }, { createView3d, posedGroup }] = await Promise.all([piece(type, kv, P), import(B + 'project.js'), import(B + 'view3d.js')]);
  const bb = bboxOf(project(prims, { mode: 'plan' })), origin = [(bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2];
  for (const q of prims) q.o = 'piece';
  const title = name || defn.name, moving = prims.filter(q => q.mv);
  const app = { S: { prims: prims.filter(q => !q.mv) }, d: { meta: { title } }, nameOf: () => title };
  const blob = await createView3d(app, null, null).exportGLB({ plain: true, origin, name: title });
  return { still: await blob.arrayBuffer(), moving, at: moving.length ? moving[0].mv.at : 0, pose: f => posedGroup(moving, f, { origin }) };
}

/* ---- DXF ---------------------------------------------------------------------------------- */
// Layers named as the builder's DXF names them (discipline-type: E electrical, S structural ...)
const LAYER = { eq: ['E-EQPT', 7], ins: ['E-EQPT-INSL', 30], st: ['S-STRC', 8], conc: ['S-FDN', 9], cond: ['E-COND', 5],
  cable: ['E-CABL', 34], thin: ['E-DETL', 252], sym: ['E-DETL', 252], bld: ['A-BLDG', 2], wall: ['S-WALL', 1], stone: ['C-GRVL', 254] };
const num = v => (Math.round(v * 10000) / 10000).toString();

function head(g, layers) {
  g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$INSUNITS'); g(70, 6); g(9, '$MEASUREMENT'); g(70, 1); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 1); g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, 0); g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, layers.size);
  for (const [L, c] of layers) { g(0, 'LAYER'); g(2, L); g(70, 0); g(62, c); g(6, 'CONTINUOUS'); }
  g(0, 'ENDTAB'); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'ENTITIES');
}

export function dxf2d(views, title) {
  const out = [], g = (c, v) => out.push(String(c), String(v));
  const layers = new Map([['G-ANNO-TEXT', 7], ['C-SITE', 6]]);
  const lay = s => s.hid && s.cls === 'conc' ? ['S-FDN-HIDD', 9] : LAYER[s.cls] || LAYER.eq;
  for (const v of views) for (const s of v.sh) { const [L, c] = lay(s); layers.set(L, c); }
  head(g, layers);
  const text = (x, y, h, s) => { g(0, 'TEXT'); g(8, 'G-ANNO-TEXT'); g(10, num(x)); g(20, num(y)); g(30, 0); g(40, num(h)); g(1, s); };
  let ox = 0;
  for (const v of views) {
    const { bb } = v, w = bb.x1 - bb.x0, dx = ox - bb.x0;
    for (const s of v.sh) {
      const L = lay(s)[0];
      if (s.t === 'circle' || s.t === 'ring') {
        for (const r of s.t === 'ring' ? [s.r, s.r0] : [Math.max(s.r, 0.005)]) { g(0, 'CIRCLE'); g(8, L); g(10, num(s.c[0] + dx)); g(20, num(s.c[1])); g(30, 0); g(40, num(r)); }
      } else if (s.pts && s.pts.length > 1) {
        g(0, 'POLYLINE'); g(8, L); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, s.t === 'poly' && !s.open ? 1 : 0);
        for (const p of s.pts) { g(0, 'VERTEX'); g(8, L); g(10, num(p[0] + dx)); g(20, num(p[1])); g(30, 0); }
        g(0, 'SEQEND'); g(8, L);
      }
    }
    // Elevations stand on the finished ground level, drawn as a line under them
    if (v.name !== 'PLAN') { g(0, 'LINE'); g(8, 'C-SITE'); g(10, num(ox - 1)); g(20, 0); g(30, 0); g(11, num(ox + w + 1)); g(21, 0); g(31, 0); }
    text(ox, bb.y0 - 1.2, 0.35, v.name);
    text(ox, bb.y0 - 1.75, 0.25, `${w.toFixed(2)} x ${(bb.y1 - bb.y0).toFixed(2)} m`);
    ox += w + Math.max(3, w * 0.25);
  }
  text(0, Math.max(...views.map(v => v.bb.y1)) + 1.5, 0.5, title.toUpperCase());
  g(0, 'ENDSEC'); g(0, 'EOF');
  return out.join('\r\n') + '\r\n';
}

// glb: an ArrayBuffer. Positions are stored z up (the turn to glTF's y up is the root node's).
export function dxf3d(glb, title) {
  const dv = new DataView(glb), len = dv.getUint32(12, true);
  const J = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, len)));
  const binAt = 20 + len + 8;
  const acc = i => {
    const a = J.accessors[i], bv = J.bufferViews[a.bufferView];
    const off = binAt + (bv.byteOffset || 0) + (a.byteOffset || 0);
    const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const size = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType];
    const stride = bv.byteStride || comps * size, out = [];
    const rd = at => a.componentType === 5126 ? dv.getFloat32(at, true) : a.componentType === 5125 ? dv.getUint32(at, true) : a.componentType === 5123 ? dv.getUint16(at, true) : dv.getUint8(at);
    for (let k = 0; k < a.count; k++) {
      if (comps === 1) { out.push(rd(off + k * stride)); continue; }
      const v = [];
      for (let j = 0; j < comps; j++) v.push(rd(off + k * stride + j * size));
      out.push(v);
    }
    return out;
  };
  const COL = { conc: 9, steel: 8, galv: 8, alu: 254, porc: 30, porcg: 252, poly: 251, cond: 254, cab: 253, tank: 8, rad: 8, coil: 250, cu: 32, glass: 3 };
  const layers = new Map([['G-ANNO-TEXT', 7]]), faces = [];
  // A mesh's material is the last word of its name, which glTF keeps on the node that holds it
  const named = {};
  for (const nd of J.nodes || []) if (nd.mesh != null && nd.name) named[nd.mesh] = nd.name;
  for (const [mi, mesh] of (J.meshes || []).entries()) {
    const m = (named[mi] || mesh.name || '').split(' ').pop() || 'model';
    const L = 'M-' + m.toUpperCase().replace(/[^A-Z0-9]/g, '');
    layers.set(L, COL[m] || 7);
    for (const prim of mesh.primitives) {
      const pos = acc(prim.attributes.POSITION);
      const idx = prim.indices != null ? acc(prim.indices) : pos.map((_, i) => i);
      for (let i = 0; i + 2 < idx.length; i += 3) faces.push([L, pos[idx[i]], pos[idx[i + 1]], pos[idx[i + 2]]]);
    }
  }
  const out = [], g = (c, v) => out.push(String(c), String(v));
  head(g, layers);
  const m = v => (Math.round(v * 1000) / 1000).toString();
  for (const [L, a, b, c] of faces) {
    g(0, '3DFACE'); g(8, L);
    g(10, m(a[0])); g(20, m(a[1])); g(30, m(a[2]));
    g(11, m(b[0])); g(21, m(b[1])); g(31, m(b[2]));
    g(12, m(c[0])); g(22, m(c[1])); g(32, m(c[2]));
    g(13, m(c[0])); g(23, m(c[1])); g(33, m(c[2]));
  }
  g(0, 'TEXT'); g(8, 'G-ANNO-TEXT'); g(10, 0); g(20, 0); g(30, -0.5); g(40, 0.3); g(1, title.toUpperCase());
  g(0, 'ENDSEC'); g(0, 'EOF');
  return out.join('\r\n') + '\r\n';
}
