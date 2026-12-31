/* One draw for the visible ground. Each tile keeps two sets of triangles
   over the same vertices. Change the GPU index only when a tile enters or
   leaves view or changes detail. Both levels visit every boundary vertex,
   so the seam stays closed on uneven ground. */
export function terrain(T, geometry, nx, ny, patches = null, size = 48) {
  const tiles = [], stride = 3, pos = geometry.attributes.position;
  let count = 0;
  for (let y0 = 0; y0 < ny - 1; y0 += size) for (let x0 = 0; x0 < nx - 1; x0 += size) {
    const x1 = Math.min(nx - 1, x0 + size), y1 = Math.min(ny - 1, y0 + size);
    const fine = [], coarse = [], bounds = new T.Box3(), p = new T.Vector3();
    function square(out, a, w, h) {
      const b = a + w, c = a + nx * h;
      out.push(a, b, c + w, a, c + w, c);
    }
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const a = y * nx + x, patch = patches && patches.get(a);
      if (patch) {
        for (const index of patch) fine.push(index);
      } else square(fine, a, 1, 1);
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      bounds.expandByPoint(p.fromBufferAttribute(pos, y * nx + x));
    }
    if (patches) for (const index of fine) {
      if (index >= nx * ny) bounds.expandByPoint(p.fromBufferAttribute(pos, index));
    }
    for (let y = y0; y < y1; y += stride) for (let x = x0; x < x1; x += stride) {
      const a = y * nx + x, w = Math.min(stride, x1 - x), h = Math.min(stride, y1 - y);
      if (x === x0 || y === y0 || x + w === x1 || y + h === y1 || x + w === x1 - 1 || y + h === y1 - 1) {
        // Fan out to the edge. The inward sides still share a single long edge.
        if (w === 1 || h === 1) {
          for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) square(coarse, a + nx * j + i, 1, 1);
          continue;
        }
        const mid = a + nx + 1;
        function side(start, step, length, split) {
          const n = split ? 1 : length;
          for (let i = 0; i < length; i += n) coarse.push(mid, start + step * i, start + step * (i + n));
        }
        side(a, 1, w, y === y0);
        side(a + w, nx, h, x + w >= x1 - 1);
        side(a + w + h * nx, -1, w, y + h >= y1 - 1);
        side(a + h * nx, -nx, h, x === x0);
      } else square(coarse, a, w, h);
    }
    tiles.push({ bounds, fine: new Uint32Array(fine), coarse: new Uint32Array(coarse) });
    count += fine.length;
  }
  const index = new T.BufferAttribute(new Uint32Array(count), 1).setUsage(T.DynamicDrawUsage);
  geometry.setIndex(index);
  let n = 0;
  for (const tile of tiles) { index.array.set(tile.fine, n); n += tile.fine.length; }
  const frustum = new T.Frustum(), matrix = new T.Matrix4();
  return (camera, range) => {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let changed = false;
    for (const tile of tiles) {
      const next = !frustum.intersectsBox(tile.bounds) ? null :
        tile.bounds.distanceToPoint(camera.position) < range ? tile.fine : tile.coarse;
      if (next !== tile.active) { tile.active = next; changed = true; }
    }
    if (!changed) return;
    let offset = 0;
    for (const tile of tiles) if (tile.active) {
      index.array.set(tile.active, offset);
      offset += tile.active.length;
    }
    geometry.setDrawRange(0, offset);
    if (offset) {
      index.clearUpdateRanges();
      index.addUpdateRange(0, offset);
      index.needsUpdate = true;
    }
  };
}
