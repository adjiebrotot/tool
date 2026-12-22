/* The component pages' downloads, made in the reader's browser from the builder's own code, so a
   file is the same piece the Substation Designer draws, at any voltage class:

     outline(type, kv, P)      the plan, front and side elevation of one piece, as projected outlines
     model(type, kv, P, name)  the piece as a GLB (an ArrayBuffer): the builder's 3D model of it,
                               one colour per material, centred on its plan, in metres, y up
     rig(type, kv, P, name)    the same, split into its still parts, the parts a switch moves and the
                               fans, for the page's 3D view to swing open and shut and to turn
     dxf2d(views, title)       the three views side by side in one DXF, in metres (R12, layered)
     dxf3d(glb, title)         a GLB's triangles as 3DFACE meshes, z up, in metres, a layer per material

   model() needs three.js, which the page maps to its CDN (an importmap, as the builder has).
   _build/components-assets.mjs draws the pages' pictures and measures their tables with these. */

import { lineTypes, layerRecord, hiddenLayer } from '../builder/js/dxf-lines.js';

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
  const plate = nameplate(o.prims);
  return { defn, P: R, c, prims: plate ? o.prims.concat(plate) : o.prims };
}

/* The maker's plate every downloaded model carries, as a maker's own nameplate sits on its
   plant: a small brushed plate with the circled A and its bolt, the maker's name and the
   licence (builder/js/plates.js draws it), on the side
   of the mechanism cabinet, or on a footing where the piece has no cabinet (a building's
   cabinets are indoors, so it goes on its plinth). 3D only: the drawings never show it. */
function nameplate(prims) {
  const indoor = prims.some(q => q.m === 'bld');
  const order = indoor ? ['conc', 'wall'] : ['cab', 'tank', 'conc', 'wall', 'steel'];
  // The faces of a box, each with its outward normal, width, and the height of it above ground
  const faces = q => {
    const c = Math.cos(q.yaw || 0), s = Math.sin(q.yaw || 0), z0 = Math.max(0, q.c[2] - q.s[2] / 2), z1 = q.c[2] + q.s[2] / 2;
    return [[1, 0, q.s[0] / 2, q.s[1]], [-1, 0, q.s[0] / 2, q.s[1]], [0, 1, q.s[1] / 2, q.s[0]], [0, -1, q.s[1] / 2, q.s[0]]]
      .map(([lx, ly, off, w]) => ({ n: [lx * c - ly * s, lx * s + ly * c], off, w, z0, z1, q }));
  };
  for (const m of order) {
    const boxes = prims.filter(q => q.k === 'box' && q.m === m && !q.mv && q.c[2] + q.s[2] / 2 > 0.1).sort((a, b) => b.s[0] * b.s[1] * b.s[2] - a.s[0] * a.s[1] * a.s[2]);
    for (const q of boxes) {
      // The side the page's picture looks from (west, then south), then the others
      const F = faces(q).sort((a, b) => (a.n[0] + a.n[1] * 0.9) - (b.n[0] + b.n[1] * 0.9));
      for (const f of F) {
        const H = f.z1 - f.z0, w = Math.min(0.28, f.w * 0.62, H * 0.62 * 2);
        if (w < 0.12) continue;
        const h = w / 2, low = m !== 'cab' && m !== 'tank';
        const z = low ? f.z0 + H / 2 : Math.min(f.z1 - h, f.z0 + H * 0.62);
        const d = f.off + 0.003;
        // Not where something stands against that face (a cable box on a transformer's end)
        const at = [q.c[0] + f.n[0] * (d + 0.02), q.c[1] + f.n[1] * (d + 0.02), z];
        if (prims.some(b => b.k === 'box' && b !== q && !b.planOnly && inBox(at, b))) continue;
        return { k: 'box', plate: true, only3d: true, m: 'sign', pic: 'brand', lic: true, s: [w, 0.002, h], yaw: Math.atan2(f.n[0], -f.n[1]),
          c: [q.c[0] + f.n[0] * d, q.c[1] + f.n[1] * d, z], L: 'eq' };
      }
    }
  }
  return null;
}

const inBox = (p, b) => {
  const dx = p[0] - b.c[0], dy = p[1] - b.c[1], co = Math.cos(b.yaw || 0), si = Math.sin(b.yaw || 0);
  return Math.abs(dx * co + dy * si) < b.s[0] / 2 && Math.abs(dy * co - dx * si) < b.s[1] / 2 && Math.abs(p[2] - b.c[2]) < b.s[2] / 2;
};

export async function outline(type, kv, P) {
  const [{ defn, P: R, prims }, { project, bboxOf, below }] = await Promise.all([piece(type, kv, P), import(B + 'project.js')]);
  const views = [
    { name: 'PLAN', sh: project(prims, { mode: 'plan' }) },
    { name: 'FRONT ELEVATION', sh: project(prims, { mode: 'elev', o: [0, 0], h: [1, 0], dmin: -1e9, dmax: 1e9 }) },
    { name: 'SIDE ELEVATION', sh: project(prims, { mode: 'elev', o: [0, 0], h: [0, -1], dmin: -1e9, dmax: 1e9 }) },
  ].map(v => ({ name: v.name, bb: bboxOf(v.sh), sh: v.sh.map(s => ({ t: s.t, pts: s.pts, c: s.c, r: s.r, r0: s.r0, cls: s.cls || 'eq', open: !!s.open, hid: !!s.hid || (v.name !== 'PLAN' && below(s)), sub: !!s.sub, d: s.d || 0 })) }));
  return { views, P: R, name: defn.name };
}

// What every file says of itself: whose it is and the licence it comes under
export const LICENCE = 'Adjie Brotosukmono (adjiebrotot), tool.adjiebrotots.com. CC BY-NC 4.0: free for non-commercial use with credit; for a free commercial licence, write to hi@adjiebrotots.com';

// A GLB with asset.copyright set: the JSON chunk rewritten, padded to four bytes with spaces
function stamp(glb) {
  const dv = new DataView(glb), len = dv.getUint32(12, true);
  const J = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, len)));
  J.asset = Object.assign({}, J.asset, { copyright: LICENCE });
  let js = new TextEncoder().encode(JSON.stringify(J));
  const pad = (4 - js.length % 4) % 4, n = js.length + pad, rest = new Uint8Array(glb, 20 + len);
  const out = new Uint8Array(12 + 8 + n + rest.length), o = new DataView(out.buffer);
  o.setUint32(0, 0x46546C67, true); o.setUint32(4, 2, true); o.setUint32(8, out.length, true);
  o.setUint32(12, n, true); o.setUint32(16, 0x4E4F534A, true);
  out.set(js, 20); out.fill(0x20, 20 + js.length, 20 + n); out.set(rest, 20 + n);
  return out.buffer;
}

export async function model(type, kv, P, name) {
  const [{ defn, P: R, c, prims }, { project, bboxOf }, { createView3d }] = await Promise.all([piece(type, kv, P), import(B + 'project.js'), import(B + 'view3d.js')]);
  const bb = bboxOf(project(prims, { mode: 'plan' }));
  for (const q of prims) q.o = 'piece';
  // The builder's 3D model, given just this piece (exportGLB reads only these, and its rating
  // plates read the piece's own figures from S.own)
  const title = name || defn.name;
  const app = { S: { prims, own: { piece: { type, P: R, c } } }, d: { meta: { title } }, nameOf: () => title };
  const blob = await createView3d(app, null, null).exportGLB({ plain: true, origin: [(bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2], name: title });
  return stamp(await blob.arrayBuffer());
}

/* The piece for the page's 3D view, which swings a switch open and shut: still, the GLB of the
   parts that do not move (the same file as model() less its blades), and moving, the prims that
   do; pose(f) gives them in pose f (0 closed, 1 open) as a three.js group in the file's frame,
   and at is the pose they stand in (the switch's normal state). moving is empty for a piece
   with nothing that operates. fans is null, or the piece's fans as a group with turn(ms), which
   sets them as they stand that long after the start. */
export async function rig(type, kv, P, name) {
  const [{ defn, P: R, c, prims }, { project, bboxOf }, { createView3d, posedGroup, fanGroup }] = await Promise.all([piece(type, kv, P), import(B + 'project.js'), import(B + 'view3d.js')]);
  const bb = bboxOf(project(prims, { mode: 'plan' })), origin = [(bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2];
  for (const q of prims) q.o = 'piece';
  const title = name || defn.name, moving = prims.filter(q => q.mv), rotors = prims.filter(q => q.k === 'rotor');
  const app = { S: { prims: prims.filter(q => !q.mv && q.k !== 'rotor'), own: { piece: { type, P: R, c } } }, d: { meta: { title } }, nameOf: () => title };
  const blob = await createView3d(app, null, null).exportGLB({ plain: true, origin, name: title });
  return { still: await blob.arrayBuffer(), moving, at: moving.length ? moving[0].mv.at : 0, pose: f => posedGroup(moving, f, { origin }),
    fans: rotors.length ? fanGroup(rotors, { origin }) : null };
}

// Overall drawing envelope including alternate positions. Measure height
// from finished ground so a buried foundation never increases plant height.
// Reuse the same extension lines and values for CAD and the on-screen sheet.
function dimensions(v, scale, line, label) {
  const { x0, x1, y0, y1 } = v.bb, plan = v.name === 'PLAN';
  function span(lo, hi, edge, vertical) {
    if (hi <= lo) return;
    const offset = 0.55 * scale, a = Math.min(0.14 * scale, (hi - lo) * 0.24);
    const xy = (u, d) => vertical ? [edge - d, u] : [u, edge + d];
    line(xy(lo, offset), xy(hi, offset));
    for (const [u, s] of [[lo, 1], [hi, -1]]) {
      line(xy(u, scale * 0.06), xy(u, offset + scale * 0.10));
      for (const sign of [-1, 1]) line(xy(u, offset), xy(u + s * a, offset + sign * a * 0.24));
    }
    label(xy((lo + hi) / 2, offset + 0.10 * scale), Math.round((hi - lo) * 1000) + ' mm', vertical);
  }
  if (plan) span(x0, x1, y1, false);
  span(plan ? y0 : 0, y1, x0, true);
}

/* ---- The outline drawing as the page shows it ------------------------------------------------ */
// The three views of outline() side by side at 1:50, on white, as SVG markup: the page's
// picture of the drawing, redrawn here for whatever type and size the reader picks
export function sheetSvg(views) {
  const k = 20; // paper mm per metre at 1:50
  const scale = Math.max(1, ...views.map(({ bb }) => Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) / 10));
  const pad = 24 * scale, gap = 34 * scale;
  let x = pad, H = 0;
  const parts = [];
  const f = v => v.toFixed(1);
  for (const v of views) {
    const { bb } = v, w = (bb.x1 - bb.x0) * k, h = (bb.y1 - bb.y0) * k;
    H = Math.max(H, h);
    const slot = Math.max(w, 50 * scale);
    parts.push({ v, x: x + (slot - w) / 2, w, h });
    x += slot + gap;
  }
  const SW = x - gap + pad, SH = H + pad * 2;
  let g = '';
  for (const { v, x, w, h } of parts) {
    const { bb } = v, top = pad + (H - h);
    const X = u => x + (u - bb.x0) * k, Y = u => top + (bb.y1 - u) * k, P2 = p => f(X(p[0])) + ',' + f(Y(p[1]));
    for (const s of v.sh.slice().sort((a, b) => b.d - a.d)) {
      const cls = s.cls === 'cond' ? 'c' : s.cls === 'conc' ? 'f' : s.cls === 'ins' ? 'i' : s.sub || s.cls === 'thin' || s.cls === 'sym' ? 't' : 'e';
      const dash = s.hid ? ' stroke-dasharray="3 1.6"' : '';
      if (s.t === 'circle') g += `<circle class="${cls}" cx="${f(X(s.c[0]))}" cy="${f(Y(s.c[1]))}" r="${f(Math.max(0.1, s.r * k))}"${dash}/>`;
      else if (s.t === 'ring') g += `<circle class="${cls} o" cx="${f(X(s.c[0]))}" cy="${f(Y(s.c[1]))}" r="${f(s.r * k)}"/><circle class="${cls} o" cx="${f(X(s.c[0]))}" cy="${f(Y(s.c[1]))}" r="${f(s.r0 * k)}"/>`;
      else if (s.pts && s.pts.length > 1) g += `<${s.t === 'line' || s.open ? 'polyline' : 'polygon'} class="${cls}${s.t === 'line' || s.open ? ' o' : ''}" points="${s.pts.map(P2).join(' ')}"${dash}/>`;
    }
    if (v.name !== 'PLAN') g += `<line class="gl" x1="${f(x - 4)}" y1="${f(Y(0))}" x2="${f(x + w + 4)}" y2="${f(Y(0))}"/>`;
    dimensions(v, scale, (a, b) => {
      g += `<path class="dim" d="M${P2(a)} L${P2(b)}"/>`;
    }, (p, value, vertical) => {
      g += `<text class="value" transform="translate(${P2(p)}) rotate(${vertical ? -90 : 0})">${value}</text>`;
    });
    g += `<text x="${f(x + w / 2)}" y="${f(pad + H + 13 * scale)}">${v.name}</text>`;
  }
  // The SVG is both a standalone asset and inline on the component page.
  const css = `
    .cmp-outline polygon,.cmp-outline circle{fill:#fff;stroke:#1d2430;stroke-width:.45;stroke-linejoin:round}
    .cmp-outline polyline,.cmp-outline .o,.cmp-outline [stroke-dasharray]{fill:none;stroke:#1d2430;stroke-width:.45}
    .cmp-outline .c{stroke:#1f4fa3}.cmp-outline .f{stroke:#7a7f87}.cmp-outline .i{stroke:#8a3b20}
    .cmp-outline .t{stroke-width:.2}.cmp-outline .gl{stroke:#1d2430;stroke-width:.7}
    .cmp-outline text{font:600 ${f(5 * scale)}px Arial,sans-serif;fill:#1d2430;text-anchor:middle;letter-spacing:.04em}
    .cmp-outline .dim{stroke:#40556d;stroke-width:${f(.28 * scale)}}
    .cmp-outline .value{font-size:${f(4.6 * scale)}px;letter-spacing:0;fill:#40556d}
  `.replace(/\s+/g, ' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" class="cmp-outline" viewBox="0 0 ${f(SW)} ${f(SH)}" width="${Math.round(SW * 3)}" height="${Math.round(SH * 3)}"><style>${css}</style><rect width="100%" height="100%" fill="#fff"/>${g}</svg>`;
}

/* ---- DXF ---------------------------------------------------------------------------------- */
// Layers named as the builder's DXF names them (discipline-type: E electrical, S structural ...)
const LAYER = { eq: ['E-EQPT', 7], ins: ['E-EQPT-INSL', 30], st: ['S-STRC', 8], conc: ['S-FDN', 9], cond: ['E-COND', 5],
  cable: ['E-CABL', 34], thin: ['E-DETL', 252], sym: ['E-DETL', 252], bld: ['A-BLDG', 2], wall: ['S-WALL', 1], stone: ['C-GRVL', 254] };
const num = v => (Math.round(v * 10000) / 10000).toString();

function head(g, layers) {
  g(999, LICENCE);
  g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$INSUNITS'); g(70, 6); g(9, '$MEASUREMENT'); g(70, 1); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'TABLES');
  lineTypes(g);
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, layers.size);
  for (const [L, c] of layers) layerRecord(g, L, c);
  g(0, 'ENDTAB'); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'ENTITIES');
}

export function dxf2d(views, title) {
  const out = [], g = (c, v) => out.push(String(c), String(v));
  const layers = new Map([['G-ANNO-TEXT', 7], ['C-SITE', 6], ['G-ANNO-DIMS', 7]]);
  const lay = s => hiddenLayer(s) || LAYER[s.cls] || LAYER.eq;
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
    dimensions(v, 1, (a, b) => {
      g(0, 'LINE'); g(8, 'G-ANNO-DIMS');
      g(10, num(a[0] + dx)); g(20, num(a[1])); g(30, 0);
      g(11, num(b[0] + dx)); g(21, num(b[1])); g(31, 0);
    }, ([x, y], value, vertical) => {
      g(0, 'TEXT'); g(8, 'G-ANNO-DIMS'); g(10, num(x + dx)); g(20, num(y)); g(30, 0);
      g(40, 0.20); g(1, value); g(50, vertical ? 90 : 0); g(72, 1);
      g(11, num(x + dx)); g(21, num(y)); g(31, 0);
    });
    text(ox, bb.y0 - 1.2, 0.35, v.name);
    ox += Math.max(w, 3) + Math.max(3, w * 0.25);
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
