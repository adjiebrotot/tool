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

// A repeatable mix of fine grain and broader variations in the soil.
export function grain(ctx) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 128;
  const q = tile.getContext('2d'), d = q.createImageData(128, 128);
  let seed = 7;
  for (let i = 0; i < d.data.length; i += 4) {
    seed = seed * 16807 % 2147483647;
    const v = seed / 2147483647;
    d.data.set(v > 0.5 ? [255, 250, 220, (v - 0.5) * 46] : [32, 48, 19, (0.5 - v) * 46], i);
  }
  q.putImageData(d, 0, 0);
  ctx.fillStyle = ctx.createPattern(tile, 'repeat');
  for (const scale of [1, 7, 36]) {
    ctx.save();
    ctx.scale(scale, scale);
    ctx.fillRect(0, 0, ctx.canvas.width / scale, ctx.canvas.height / scale);
    ctx.restore();
  }
}

/* Illustrative heights and spacing, only within mapped woodland, building
   footprints and line routes. The caller supplies local, z-up coordinates. */
export function surroundings(T, features, bounds, at) {
  const [x0, y0, x1, y1] = bounds;
  const group = new T.Group(), wires = [], trees = [], pos = [], colors = [];
  const color = new T.Color();
  function face(a, b, c, tint) {
    pos.push(...a, ...b, ...c);
    color.set(tint);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  }
  function building(r) {
    if (r.length < 3 || r.length > 256 || r.some(([x, y]) => x < x0 || x > x1 || y < y0 || y > y1)) return;
    const base = r.map(([x, y]) => at(x, y)), h = Math.max(...base.map(p => p[2])) + 3.6;
    const top = base.map(([x, y]) => [x, y, h]);
    const outline = top.map(([x, y]) => new T.Vector2(x, y));
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(outline, [])) face(top[a], top[b], top[c], 0x97604a);
    for (const p of base) p[2] -= 0.6;
    for (let i = 0; i < r.length; i++) {
      const j = (i + 1) % r.length;
      face(base[i], base[j], top[j], 0xe4d7be);
      face(top[j], top[i], base[i], 0xe4d7be);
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
          if (trees.length >= 1800) return;
          trees.push([...at(x, y), 3 + random() * 6, random()]);
        }
      }
    }
  }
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
      const n = Math.ceil((b - a) * len / 175), nx = -dy / len, ny = dx / len;
      let last;
      for (let j = 0; j <= n; j++) {
        const t = a + (b - a) * j / n, [u, v, z] = at(x + dx * t, y + dy * t);
        const head = s => [u + nx * s, v + ny * s, z + 17];
        wires.push(u, v, z, u, v, z + 18, ...head(-3), ...head(3));
        if (last) for (const side of [-2.8, 2.8]) {
          const p = last(side), q = head(side);
          let prev = p;
          for (let k = 1; k <= 4; k++) {
            const f = k / 4, end = p.map((c, m) => c + f * (q[m] - c));
            end[2] -= 8 * f * (1 - f);
            wires.push(...prev, ...end);
            prev = end;
          }
        }
        last = head;
      }
    }
  }
  for (const { k, r } of features) {
    if (k === 'trees' && trees.length < 1800) grove(r);
    if (k === 'building') r.forEach(building);
    if (k === 'power') r.forEach(power);
  }
  if (trees.length) {
    const mesh = new T.InstancedMesh(new T.IcosahedronGeometry(1), new T.MeshLambertMaterial(), trees.length);
    const matrix = new T.Matrix4();
    trees.forEach(([x, y, z, h, f], i) => {
      matrix.makeScale(h * 0.73, h * 0.67, h).setPosition(x, y, z + h * 0.58);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.setHSL(0.21 + f * 0.04, 0.26, 0.23 + f * 0.16, T.SRGBColorSpace));
    });
    group.add(mesh);
  }
  if (pos.length) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    group.add(new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })));
  }
  if (wires.length) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(wires, 3));
    group.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: 0x444841, transparent: true, opacity: 0.65 })));
  }
  return group;
}


// A small repeating texture keeps soil and crushed stone legible down at
// ground level without increasing the resolution of the whole site's map.
export function grit(T, width, height, metres = 24) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#eeeeee';
  ctx.fillRect(0, 0, 256, 256);
  grain(ctx);
  const texture = new T.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(width / metres, height / metres);
  return texture;
}
