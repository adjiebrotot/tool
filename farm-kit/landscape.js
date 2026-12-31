import { T, MAT, rng } from '../substation-designer/builder/js/mesh.js';
import { Geo } from '../substation-designer/builder/js/geo.js';
import { Detail } from '../substation-designer/builder/js/parts/detail.js';
import { createPlant, painted } from './plant.js';
import { sealed, stone } from './daylight.js';

/* Map metres, east and north. Paint broad features on the terrain itself so they
   follow the relief without extra meshes or depth fighting. No tile downloads. */
export function paintLandscape(ctx, features, [x0, y0, x1, y1]) {
  const { width, height } = ctx.canvas;
  const sx = width / (x1 - x0), sy = height / (y1 - y0);
  ctx.save();
  ctx.setTransform(sx, 0, 0, -sy, -x0 * sx, y1 * sy);
  ctx.lineCap = ctx.lineJoin = 'round';
  const areas = { trees: '#63794b', water: '#6097aa', built: '#ada18f', building: '#938779' };
  const paths = { road: '#756e64', rail: '#524942', water: areas.water };
  for (const { k, r, line, half } of features) {
    const color = (line ? paths : areas)[k];
    if (!color) continue;
    ctx.beginPath();
    for (const ring of r) {
      ring.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      if (!line) ctx.closePath();
    }
    if (line) {
      const w = Math.max(1.4 / sx, 2 * (half || 3));
      if (k !== 'water') {
        ctx.strokeStyle = '#c6b697';
        ctx.lineWidth = w + 2;
        ctx.stroke();
      }
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.stroke();
      if (k === 'rail') {
        ctx.lineWidth = w * 0.54;
        ctx.strokeStyle = '#aa9f92';
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = color;
      ctx.fill('evenodd');
    }
  }
  ctx.restore();
}

/* Illustrative heights and spacing, only within mapped woodland, building
   footprints and line routes. The caller supplies local, z-up coordinates.
   Trees, houses and pylons are pieces of their own (plant.js), so they lose
   their leaves and bolts with distance: group.userData.look(eye, tall, now) after the
   camera moves, eye in the group's own metres. */
export function surroundings(features, bounds, at, { homes = [], wake, up = 'z' } = {}) {
  const [x0, y0, x1, y1] = bounds;
  const group = new T.Group(), P = createPlant({ wake }), wires = [], towers = [], pos = [], colors = [];
  const color = new T.Color();
  let trees = 0, line = null, ways = null;
  P.define('gum', () => tree(7)); P.define('oak', () => tree(23, true)); P.define('house', house);
  function face(a, b, c, tint) {
    pos.push(...a, ...b, ...c);
    color.set(tint);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  }
  const quad = (a, b, c, d, tint) => { face(a, b, c, tint); face(c, d, a, tint); };
  // A mapped footprint: rendered walls with windows, under a flat roof with its edge standing out
  function building(r) {
    if (r.length < 3 || r.length > 256 || r.some(([x, y]) => x < x0 || x > x1 || y < y0 || y > y1)) return;
    let turn = 0;
    for (let i = 0; i < r.length; i++) { const [a, b] = [r[i], r[(i + 1) % r.length]]; turn += a[0] * b[1] - b[0] * a[1]; }
    if (turn < 0) r = r.slice().reverse();
    const base = r.map(([x, y]) => at(x, y)), foot = Math.max(...base.map(p => p[2])), h = foot + 3.5, n = r.length;
    const step = i => { const [a, b] = [base[i % n], base[(i + 1) % n]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; };
    const eave = base.map(([x, y], i) => { const [a, b] = step(i + n - 1), [c, d] = step(i); return [x + (b + d) * 0.3, y - (a + c) * 0.3]; }), top = (q, z) => [q[0], q[1], z];
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(eave.map(q => new T.Vector2(...q)), [])) face(top(eave[a], h + 0.22), top(eave[b], h + 0.22), top(eave[c], h + 0.22), 0x8d6a58);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = base[i], b = base[j], [u, v, l] = step(i), low = Math.min(a[2], b[2]) - 0.6;
      quad(top(a, low), top(b, low), top(b, h), top(a, h), 0xe4dac6);
      quad(top(eave[i], h), top(eave[j], h), top(eave[j], h + 0.22), top(eave[i], h + 0.22), 0xf0ece2);
      quad(top(b, h), top(eave[j], h), top(eave[i], h), top(a, h), 0xbdb5a4);
      if (l > 3 && l < 90) for (let k = 0, m = Math.floor(l / 3.4); k < m; k++) {
        const s = (k + 0.5) * l / m, w = (q, z, o = 0.03) => [a[0] + u * (s + q) + v * o, a[1] + v * (s + q) - u * o, z];
        quad(w(-0.72, foot + 0.92), w(0.72, foot + 0.92), w(0.72, foot + 2.36), w(-0.72, foot + 2.36), 0xf2f0ea); quad(w(-0.62, foot + 1, 0.05), w(0.62, foot + 1, 0.05), w(0.62, foot + 2.28, 0.05), w(-0.62, foot + 2.28, 0.05), 0x34424d);
      }
    }
  }
  // Scan across the polygons in rows. Even-odd intersections leave clearings open.
  function grove(rings) {
    let seed = 13;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const rows = new Map();
    for (const r of rings) for (let i = 0; i < r.length; i++) {
      const [x, y] = r[i], [u, v] = r[(i + 1) % r.length];
      const low = Math.max(y0, Math.min(y, v)), high = Math.min(y1, Math.max(y, v));
      for (let b = Math.ceil(low / 17) * 17; b < high; b += 17) {
        if (!rows.has(b)) rows.set(b, []);
        rows.get(b).push(x + (b - y) / (v - y) * (u - x));
      }
    }
    for (const [y, xs] of rows) {
      xs.sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i += 2) {
        for (let x = Math.max(xs[i - 1], x0) + 8 * random(); x < Math.min(x1, xs[i]); x += 8 + random() * 15) {
          if (trees >= 1800) return;
          const f = random(), h = 4.5 + random() * 7, [u, v, z] = at(x, y + (random() - 0.5) * 9);
          P.add(f < 0.55 ? 'gum' : 'oak', u, v, z - 0.1, random() * 360, { k: h / 10, tint: new T.Color().setHSL(0.19 + f * 0.05, 0.3 + random() * 0.14, 0.42 + random() * 0.17, T.SRGBColorSpace) });
          trees++;
        }
      }
    }
  }
  // Two circuits on lattice towers, as near to a tower every 280 m as the way's own bends allow
  function power(r) {
    for (let i = 1; i < r.length; i++) {
      const [x, y] = r[i - 1], dx = r[i][0] - x, dy = r[i][1] - y, len = Math.hypot(dx, dy);
      if (!len) continue;
      // Clip long spans before subdivision. A map way can extend far past the site.
      let a = 0, b = 1;
      for (const [p, d, lo, hi] of [[x, dx, x0, x1], [y, dy, y0, y1]]) {
        if (!d) { if (p < lo || p > hi) b = -1; continue; }
        const u = (lo - p) / d, v = (hi - p) / d;
        a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v));
      }
      if (b <= a) continue;
      const n = Math.ceil((b - a) * len / 280), nx = -dy / len, ny = dx / len, turn = Math.atan2(dy, dx) * 180 / Math.PI;
      let last;
      for (let j = 0; j <= n; j++) {
        const t = a + (b - a) * j / n, [u, v, z] = at(x + dx * t, y + dy * t);
        // (the next stretch of the way brings the tower at its bend)
        if (j < n || i === r.length - 1 || b < 1) { P.add('pylon', u, v, z, turn); towers.push([u, v, z]); }
        const head = ([s, h]) => [u + nx * s, v + ny * s, z + h];
        if (last) for (const wire of [[4, 18.15], [4.6, 22.15], [5.2, 26.15], [-4, 18.15], [-4.6, 22.15], [-5.2, 26.15], [0, 34.48]]) {
          const p = last(wire), q = head(wire), sag = wire[0] ? 7 : 5;
          let prev = p;
          for (let k = 1; k <= 12; k++) {
            const f = k / 12, end = p.map((c, m) => c + f * (q[m] - c));
            end[2] -= 4 * sag * f * (1 - f);
            wires.push(...prev, ...end);
            prev = end;
          }
        }
        last = head;
      }
    }
  }
  for (const { k, r } of features) {
    if (k === 'trees' && trees < 1800) grove(r);
    if (k === 'building') r.forEach(building);
    if (k === 'power') r.forEach(power);
  }
  homes.forEach(([x, y], i) => { const [u, v, z] = at(x, y); P.add('house', u, v, z, i * 51.6 % 180); });
  if (pos.length) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }));
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  const mapped = features.filter(q => q.line && (q.k === 'road' || q.k === 'rail')).flatMap(q => q.r.map(line => ({ line, w: Math.max(3.2, 2 * (q.half || 3)), rail: q.k === 'rail' })));
  const laid = mapped.length && sealed(mapped, at, (x, y) => x > x0 + 4 && x < x1 - 4 && y > y0 + 4 && y < y1 - 4);
  if (laid) { ways = new T.Mesh(laid, stone(0xffffff, { up, tile: 1.4, grain: 0.35 })); ways.receiveShadow = true; group.add(ways); }
  if (wires.length) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(wires, 3));
    line = new T.LineBasicMaterial({ color: 0x5d646a, transparent: true, opacity: 0.75, toneMapped: false });
    group.add(new T.LineSegments(g, line));
  }
  if (P.count) group.add(P.group);
  group.userData.plant = P;
  group.userData.look = (eye, tall, now) => {
    P.update(eye, tall, now);
    // From high up the roads painted on the land are the sharper picture
    if (ways) ways.visible = eye.z < 900;
    // A line is never thinner than a pixel, so far off seven of them side by side would be a black band
    if (line) line.opacity = 0.75 * Math.max(0.09, Math.min(1, 350 / Math.min(...towers.map(([x, y, z]) => Math.hypot(x - eye.x, y - eye.y, z - eye.z)))));
  };
  return group;
}

/* A tree 10 m tall: a leaning trunk and its limbs, and clumps of leaves lit as round masses, darker inside and
   below. wide: a broad crown close to the ground, else a tall open one. Its leaves take the tint they are placed with. */
function tree(seed, wide = false) {
  const r = rng(seed), clumps = [], n = wide ? 9 : 7;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r(), up = i / (n - 1), out = (wide ? 2.5 : 1.75) * Math.sin(Math.PI * (0.22 + 0.62 * up)) * (0.75 + 0.4 * r());
    clumps.push([Math.cos(a) * out, Math.sin(a) * out, (wide ? 3.6 : 4.8) + up * (wide ? 4.2 : 3.6), (wide ? 1.75 : 1.4) * (0.82 + 0.4 * r())]);
  }
  const make = level => {
    const parts = [], bark = lin(0x6d5f50);
    const list = level < 2 ? clumps : level === 2 ? clumps.filter((q, i) => i % 2 === 0).map(q => [q[0], q[1], q[2], q[3] * 1.35]) : [[0, 0, wide ? 5.6 : 6.6, wide ? 3.3 : 2.5]];
    for (const [x, y, z, q] of list) {
      const g = new T.IcosahedronGeometry(q, level === 0 ? 2 : level === 1 ? 1 : level === 2 ? 1 : 0), p = g.attributes.position, nor = g.attributes.normal, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) / q, v = p.getY(i) / q, w = p.getZ(i) / q, f = 1 + (level < 3 ? 0.17 * Math.sin(u * 7 + x * 3) * Math.sin(v * 6 + y * 5) + 0.12 * Math.sin(w * 11 + u * 9 + z) + 0.05 * Math.sin(u * 31 + v * 27 + w * 23) : 0);
        const P = [u * q * f + x, v * q * f + y, w * q * 0.82 * f + z], out = [P[0], P[1], (P[2] - (wide ? 4.2 : 5.4)) * 0.9], l = Math.hypot(...out) || 1;
        p.setXYZ(i, ...P); nor.setXYZ(i, u * 0.6 + out[0] / l * 0.6, v * 0.6 + out[1] / l * 0.6, w * 0.6 + out[2] / l * 0.5 + 0.12);
        const k = Math.max(0.42, Math.min(1.12, 0.62 + 0.4 * w * f + 0.35 * (f - 1) * 3 + 0.05 * (P[2] - 6)));
        c.set([k, k, k * 0.9], 3 * i);
      }
      parts.push([g, c]);
    }
    const stem = (a, b, r0, r1) => { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), g = new T.CylinderGeometry(r1, r0, l, level ? 5 : 8, 1, true); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...d.map(v => v / l)))); g.translate(...a.map((v, i) => (v + b[i]) / 2)); const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) c.set(bark, i); wood.push([g, c]); }, wood = [];
    if (level < 3) stem([0, 0, -0.5], [0.12, 0.05, wide ? 4 : 5.4], wide ? 0.3 : 0.22, 0.12);
    if (level < 2) for (const q of clumps.slice(0, level ? 3 : 6)) stem([0.08, 0.03, (wide ? 2 : 3.4) + q[2] * 0.12], [q[0] * 0.75, q[1] * 0.75, q[2] - 0.2], 0.1, 0.05);
    const out = [{ ...painted(parts, 0.95), tint: true }]; if (wood.length) out.push(painted(wood, 1));
    return { meshes: out };
  };
  return { cells: [{ make }], reach: [38, 120, 520] };
}
const lin = h => { const c = new T.Color(h); return [c.r, c.g, c.b]; };
/* A farmhouse, 14 by 9 m under a gable roof with its eaves out, a verandah along one side */
function house() {
  const g = new Geo(), d = new Detail(g), L = 14, W = 9, H = 3, R = 2.5, e = 0.55, k = R / (W / 2);
  g.box(0, 0, -1, L + 0.2, W + 0.2, 1.25, 'conc'); g.box(0, 0, 0.25, L, W, H - 0.25, 'render');
  for (const s of [-1, 1]) {
    g.ext([s * L / 2 - (s > 0 ? 0.2 : 0), 0, H], [1, 0, 0], 0.2, [[-W / 2, 0], [W / 2, 0], [0, R]], 'render', { u: [0, 1, 0] });
    const y = s * (W / 4 + e / 2), len = Math.hypot(W / 2 + e, (W / 2 + e) * k), t = Math.atan(k);
    g.ext([-L / 2 - 0.5, y, H + R / 2 - e * k / 2 + 0.06], [1, 0, 0], L + 1, [[-len / 2, -0.06], [len / 2, -0.06], [len / 2, 0.06], [-len / 2, 0.06]], 'roofing', { u: [0, Math.cos(t), -s * Math.sin(t)] });
    d.box(0, s * (W / 2 + e), H - e * k - 0.05, L + 1, 0.13, 0.13, 'paint'); for (const x of [-L / 2 + 0.1, L / 2 - 0.1]) d.cyl(x, s * (W / 2 + 0.07), 0.1, 0.045, H - 0.3, 'paint');
    for (const x of s > 0 ? [-4.8, -1.6, 1.6, 4.8] : [-4.9, -2.4, 2.4, 4.9]) { d.box(x, s * (W / 2 + 0.02), 1.02, 1.5, 0.1, 1.3, 'paint'); d.box(x, s * (W / 2 + 0.05), 1.1, 1.34, 0.08, 1.14, 'pane'); d.box(x, s * (W / 2 + 0.08), 1.1, 0.05, 0.06, 1.14, 'paint'); d.box(x, s * (W / 2 + 0.09), 0.95, 1.66, 0.18, 0.07, 'paint'); }
  }
  for (const s of [-1, 1]) { d.box(s * (L / 2 + 0.02), 0.8, 1.02, 0.1, 1.5, 1.3, 'paint'); d.box(s * (L / 2 + 0.05), 0.8, 1.1, 0.08, 1.34, 1.14, 'pane'); }
  d.box(0, -W / 2 - 0.03, 0.25, 1.05, 0.08, 2.15, 'paint'); d.box(0, -W / 2 - 0.06, 0.27, 0.9, 0.06, 2.05, 'door');
  // The verandah
  g.box(0, -W / 2 - 1.3, 0, 9, 2.4, 0.25, 'timber'); g.ext([-4.7, -W / 2 - 1.25, 2.58], [1, 0, 0], 9.4, [[-1.4, -0.04], [1.4, -0.04], [1.4, 0.04], [-1.4, 0.04]], 'roofing', { u: [0, 0.985, 0.17] });
  for (let i = 0; i < 5; i++) g.box(-4.4 + i * 2.2, -W / 2 - 2.4, 0.25, 0.11, 0.11, 2.12, 'paint'); d.box(0, -W / 2 - 2.4, 2.3, 9, 0.09, 0.12, 'paint');
  g.box(3.6, 1.1, H + 0.8, 0.8, 0.8, 2.5, 'brick'); d.box(3.6, 1.1, H + 3.3, 0.95, 0.95, 0.12, 'conc');
  g.cyl(L / 2 + 2, 2.4, -0.4, 1.35, 2.7, 'cab'); g.cyl(L / 2 + 2, 2.4, 2.3, 1.42, 0.3, 'cab', 0.2);
  return g.p;
}
// (materials the Substation Designer has no use for)
Object.assign(MAT, { render: { c: 0xe9e3d6, r: 0.9 }, roofing: { c: 0x8b5746, r: 0.72 }, pane: { c: 0x33424e, r: 0.12, m: 0.1 }, brick: { c: 0x8f5f4c, r: 0.92 } });
