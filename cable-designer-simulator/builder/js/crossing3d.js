/* The crossing in 3D: a block of ground, cut where the graph under it begins and ends, with the cables, what
   holds them and what crosses them inside, all to scale. What lies where and how it is seen come from
   crossing-scene.js; this file only makes it solid. crossing-view.js imports it, and three.js with it, when
   the view is first opened; until then, or without WebGL, the flat drawing stands in its place.

   A frame is drawn only when something moved. Every round thing is one cylinder, stretched, so a new view
   moves what is there and makes nothing. The walls of the block that face the eye are left off and the ones
   behind are drawn from the inside. The Cable Study Report takes its picture from here too (take). */

import { WebGLRenderer, Scene, OrthographicCamera, Group, Mesh, LineSegments, CylinderGeometry, BoxGeometry, EdgesGeometry, ExtrudeGeometry, Shape, PlaneGeometry, BufferGeometry, Float32BufferAttribute, MeshLambertMaterial, MeshBasicMaterial, LineBasicMaterial, Color, DirectionalLight, HemisphereLight, Vector3, BackSide, FrontSide, DoubleSide } from 'three';
import { run, HUE } from './crossing-scene.js';
import { tone } from './section.js';

const METAL = { steel: '#7b888e', ss: '#a3adb5', al: '#b9c2cc', cu: '#c4702f' }, UP = new Vector3(0, 1, 0);
const LOOK = {
  day: { wall: ['#d9cdb4', '#e3d9c4', '#cdbfa3'], water: '#5fa3d6', land: '#7d9455', tint: '#8a7a58', shade: '#3d3019', edge: '#5d5340', fill: '#d1b468', bank: '#9aa1ac', room: '#f7faff', duct: '#7e8794', ins: '#e2b77c', cable: HUE.cable, air: 0.1 },
  night: { wall: ['#3a342a', '#453e32', '#302b22'], water: '#3f86bd', land: '#6f8a4c', tint: '#c9b98f', shade: '#000000', edge: '#a89c80', fill: '#7a6530', bank: '#69717f', room: '#182338', duct: '#8b95a4', ins: '#b98a50', cable: '#8894a8', air: 0.05 }
};
export function createScene3d() {
  const ren = new WebGLRenderer({ antialias: true, alpha: true }), scene = new Scene(), cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100), body = new Group(), v = new Vector3(), tube = new CylinderGeometry(1, 1, 1, 40), cube = new BoxGeometry(1, 1, 1), flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), rim = new BufferGeometry(), mats = new Map();
  // (every edge of the block but the one at the back of its floor, which would pass for a cable)
  rim.setAttribute('position', new Float32BufferAttribute([[-1, 1, 1, 1, 1, 1], [-1, -1, 1, 1, -1, 1], [-1, 1, -1, 1, 1, -1], [-1, -1, 1, -1, 1, 1], [1, -1, 1, 1, 1, 1], [-1, 1, 1, -1, 1, -1], [1, 1, 1, 1, 1, -1]].flat().map(n => n / 2), 3));
  ren.setClearColor(0, 0); scene.add(body, cam, new HemisphereLight(0xffffff, 0x8d95a3, 1.9)); for (const [x, y, z, i] of [[-0.5, 1, 0.9, 1.5], [1, 0.3, 0.6, 0.7]]) { const l = new DirectionalLight(0xffffff, i); l.position.set(x, y, z); cam.add(l, l.target); }   // (the light goes with the eye)
  /* A material for each look, kept: with none left, three.js would compile its shader at every change. */
  const mat = (kind, col, op = 1, side = FrontSide) => { const k = [kind, col, op, side].join(); let m = mats.get(k); if (!m) mats.set(k, m = new ({ lit: MeshLambertMaterial, flat: MeshBasicMaterial, line: LineBasicMaterial })[kind]({ color: new Color(col), transparent: op < 1, opacity: op, depthWrite: op === 1, ...(kind === 'line' ? {} : { side }) })); return m; };
  let key = '', q = null, moves = [], own = [];
  const put = (o, order) => { if (order) o.renderOrder = order; body.add(o); return o; };
  /* A round thing from one point to another, r m round, with its ends closed. */
  const lay = (m, a, b, r) => { v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = v.length(); m.quaternion.setFromUnitVectors(UP, v.normalize()); m.scale.set(r, l, r); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
  const P3 = (z, x, d) => [z, -d, -x];
  function build(o) {
    for (const g of own) g.dispose(); own = []; body.clear(); moves = []; const C = LOOK[o.night ? 'night' : 'day'], W = C.wall;
    // The ground: its far walls and its floor from the inside, a breath of it in front, its surface (the water, over a seabed), and its edges
    const H = q.deep, wide = q.hi - q.lo, mid = (q.lo + q.hi) / 2, whole = m => moves.push(p => { m.scale.set(p.z1 - p.z0, H, wide); m.position.set(p.v.zm, -H / 2, -mid); });
    whole(put(new Mesh(cube, [W[2], W[2], W[1], W[1], W[0], W[0]].map(c => mat('flat', c, 1, BackSide))))); whole(put(new Mesh(cube, [0, 1, 2, 3, 4, 5].map(i => i === 2 ? mat('flat', q.sea ? C.water : C.land, 0.34) : mat('flat', C.tint, C.air))), 9)); whole(put(new LineSegments(rim, mat('line', C.edge, 0.55)), 10));
    // Shadows on the floor, straight down, so that each falls on its own metre of the route and shows how high a thing lies
    const dark = () => put(new Mesh(flat, mat('flat', C.shade, 0.13)), 1), down = (m, a, b, r) => { m.scale.set(Math.hypot(b[0] - a[0], b[1] - a[1]), 1, 2 * r); m.rotation.y = Math.atan2(b[1] - a[1], b[0] - a[0]); m.position.set((a[0] + b[0]) / 2, -H + 0.002, -(a[1] + b[1]) / 2); };
    for (const k of q.cabs) { const m = dark(); moves.push(p => down(m, [p.z0, k.x], [p.z1, k.x], Math.max(k.r, 1.5 / p.s))); }
    for (const x of q.over) for (const l of x.lines) { const m = dark(); moves.push(p => { const r = run(q, p, x, l, 0); m.visible = !!r; if (r) down(m, r.point(r.a), r.point(r.b), Math.max(l.r + l.ins, 1.5 / p.s)); }); }
    // What holds the cables, and what lies beside them
    for (const h of q.holds) { const s = new Shape(); h.pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); const g = new ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }), e = new EdgesGeometry(g, 30), c = C[h.look] || METAL[h.look], solid = !C[h.look]; own.push(g, e); for (const m of [put(new Mesh(g, mat('lit', c, solid ? 0.85 : h.hole ? 0.16 : 0.3, DoubleSide)), 3), put(new LineSegments(e, mat('line', c, 0.9)), 4)]) { m.rotation.y = Math.PI / 2; moves.push(p => { m.scale.z = p.z1 - p.z0; m.position.x = p.z0; }); } }
    for (const t of q.tubes) { const see = t.look === 'duct' || t.look === 'ins', m = put(new Mesh(tube, mat('lit', t.look === 'hot' ? HUE.hot : C[t.look] || METAL[t.look] || C.duct, see ? 0.34 : 1)), see ? 5 : 0); moves.push(p => lay(m, P3(p.z0, t.x, t.d), P3(p.z1, t.x, t.d), Math.max(t.r, 1 / p.s))); }
    // The cables. Their layers show where the block is cut, each a hair longer than the one round it
    for (const k of q.cabs) {
      const op = k.on ? 1 : 0.4, out = k.r * 1000, j = put(new Mesh(tube, mat('lit', o.cols.get(k.i) || C.cable, op))); moves.push(p => lay(j, P3(p.z0, k.x, k.d), P3(p.z1, k.x, k.d), Math.max(k.r, 1.5 / p.s)));
      const rings = k.L.S ? [] : [...k.L.outer.filter(l => l.metal).map(l => [l, 0, 0]), ...k.L.cores.flatMap(n => k.L.core.filter(l => l.key === 'ins' || l.key === 'con' || l.metal && l.key !== 'duct').map(l => [l, n.x / 1000, n.y / 1000]))].sort((a, b) => b[0].r1 - a[0].r1);
      rings.forEach(([l, x, y], i) => { const m = put(new Mesh(tube, mat('lit', tone(k.c, l)[0], op))), e = (i + 1) * 0.00025; moves.push(p => { m.visible = out * p.s > 6000; if (m.visible) lay(m, P3(p.z0 - e, k.x + x, k.d - y), P3(p.z1 + e, k.x + x, k.d - y), l.r1 / 1000); }); });
    }
    // What crosses: its insulation is seen through and stops short of the pipe
    for (const x of q.over) for (const l of x.lines) {
      const op = x.on ? 1 : 0.35, pick = o.sel === x.id, m = put(new Mesh(tube, mat('lit', pick ? '#f47230' : x.kind === 'circuit' ? (o.night ? '#c97a3e' : HUE.circuit) : HUE.hot, op))), n = l.ins > 0 && put(new Mesh(tube, mat('lit', C.ins, 0.42 * op)), 6);
      moves.push(p => { const r = run(q, p, x, l); m.visible = !!r; if (n) n.visible = !!r; if (!r) return; const at = (t, r1) => lay(r1[0], P3(...r.point(r.a + t)), P3(...r.point(r.b - t)), r1[1]); at(0, [m, Math.max(l.r, 1.5 / p.s)]); if (n) at(Math.min(0.06, 20 / p.s), [n, l.r + l.ins]); });
    }
  }
  /* The view p (project) of the scene s. o: { night, sel, cols: cable -> colour }. */
  function frame(s, p, o, ratio) {
    const k = JSON.stringify([s.cabs.map(c => [c.x, c.d, c.r, c.on, c.c.id]), s.holds, s.tubes, s.over, s.lo, s.hi, s.deep, s.sea, o.night, o.sel, [...o.cols]]); q = s; if (k !== key) { key = k; build(o); } for (const f of moves) f(p);
    ren.setPixelRatio(ratio); ren.setSize(p.W, p.H); const t = new Vector3(p.v.zm, p.ym, -p.xm), far = 2 * (s.deep + (s.hi - s.lo) + p.z1 - p.z0) + 5; cam.position.set(0, p.se, p.ce).multiplyScalar(far).add(t); cam.up.set(0, p.ce, -p.se); cam.lookAt(t); cam.near = 0.01; cam.far = 2 * far;
    Object.assign(cam, { left: -p.cx / p.s, right: (p.W - p.cx) / p.s, top: p.cy / p.s, bottom: -(p.H - p.cy) / p.s }); cam.updateProjectionMatrix(); ren.render(scene, cam);
  }
  const canvas = ren.domElement; canvas.className = 'cds-cross-3d'; canvas.setAttribute('aria-hidden', 'true');
  return {
    canvas, draw: (s, p, o) => frame(s, p, o, Math.min(2, window.devicePixelRatio || 1)),
    /* The same as a picture, n pixels to each. */
    take(s, p, o, n) { frame(s, p, o, n); return canvas.toDataURL('image/png'); },
    close() { for (const g of own) g.dispose(); for (const m of mats.values()) m.dispose(); tube.dispose(); cube.dispose(); flat.dispose(); rim.dispose(); ren.dispose(); ren.forceContextLoss(); }
  };
}
