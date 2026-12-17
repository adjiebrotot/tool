/* Lightning shielding by the rolling sphere (IEEE 998, AS 1768 and the TNSP standards that follow
   them). A sphere of radius Rs rolls over the ground, the masts, the earthwires and the steel
   structures; a live conductor is shielded when the sphere cannot touch it without first touching
   an earthed object or the ground.

   A point P is exposed when some centre C = P + Rs·u, with u pointing up, keeps the sphere off
   the ground (C at least Rs up) and off every earthed object (each at least Rs from C). The test
   tries a fan of directions over the upper half, so it is a sampled check, close but not exact:
   a study in a shielding program (CDEGS SESShield-3D or the like) replaces it at detailed design.

   Earthed objects: lightning masts (a segment from the ground to the finial tip), the earthwires
   (tube prims in 'steelw') and the members of lattice structures. Live points: the busbar phases
   and the bays' overhead conductors, every couple of metres. */

const DIRS = (() => {
  // About 260 directions over the upper half, denser towards the zenith
  const out = [];
  for (let i = 0; i <= 14; i++) {
    const el = (Math.PI / 2) * (i / 14), n = i === 14 ? 1 : Math.max(6, Math.round(40 * Math.cos(el)));
    for (let k = 0; k < n; k++) {
      const az = 2 * Math.PI * (k + (i % 2) * 0.5) / n;
      out.push([Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)]);
    }
  }
  return out;
})();

function segDist2(c, a, b) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const L = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  let t = L > 0 ? (ab[0] * ac[0] + ab[1] * ac[1] + ab[2] * ac[2]) / L : 0;
  t = Math.max(0, Math.min(1, t));
  const d = [ac[0] - ab[0] * t, ac[1] - ab[1] * t, ac[2] - ab[2] * t];
  return d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
}

/* The earthed objects of a laid-out design, as segments [a, b]. */
export function earthed(S) {
  const segs = [];
  for (const R of Object.values(S.items || {})) {
    if (R.item.type !== 'mast') continue;
    segs.push([[R.item.x, R.item.y, 0], [R.item.x, R.item.y, R.P.h]]);
  }
  for (const p of S.prims || []) {
    if (p.L === 'tl') continue;   // the line's towers outside the fence (lines.js) shield the line, not the yard
    if (p.k === 'tube' && p.m === 'steelw' && p.pts) for (let i = 0; i < p.pts.length - 1; i++) segs.push([p.pts[i], p.pts[i + 1]]);
    else if (p.k === 'lat' && p.p && p.q && Math.max(p.p[2], p.q[2]) > 4) segs.push([p.p, p.q]);
  }
  return segs;
}

/* The live points to test: busbar phases and overhead conductors, every `step` metres. */
export function livePoints(S, step = 2) {
  const pts = [];
  const along = line => {
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.ceil(L / step));
      for (let j = 0; j < n; j++) { const t = j / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
    }
    if (line.length) pts.push(line[line.length - 1]);
  };
  for (const yi of S.yards || []) for (const bus of yi.buses || []) for (const ph of bus.phases || []) along(ph);
  for (const b of S.bays || []) for (const cnd of b.conds || []) if (cnd.kind !== 'cable' && cnd.pts && cnd.pts.some(p => p[2] > 2)) along(cnd.pts);
  return pts;
}

/* The segments flattened for the inner loop: start, direction and 1/length², six numbers and one
   to a segment, so a distance is arithmetic with no arrays made. */
export function packSegs(segs) {
  const F = new Float64Array(segs.length * 7);
  segs.forEach((sg, i) => {
    const a = sg[0], b = sg[1], o = i * 7, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = dx * dx + dy * dy + dz * dz;
    F[o] = a[0]; F[o + 1] = a[1]; F[o + 2] = a[2]; F[o + 3] = dx; F[o + 4] = dy; F[o + 5] = dz; F[o + 6] = L > 0 ? 1 / L : 0;
  });
  return F;
}
function d2(F, o, x, y, z) {
  const ax = x - F[o], ay = y - F[o + 1], az = z - F[o + 2], dx = F[o + 3], dy = F[o + 4], dz = F[o + 5];
  let t = (dx * ax + dy * ay + dz * az) * F[o + 6];
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = ax - dx * t, ey = ay - dy * t, ez = az - dz * t;
  return ex * ex + ey * ey + ez * ez;
}

/* Can the sphere touch P? Gives back the centre it rests on, or null when P is shielded. segs is
   the list from earthed(), or the same packed once by packSegs() when many points are tested. */
export function exposedAt(P, Rs, segs) {
  const F = segs instanceof Float64Array ? segs : packSegs(segs), n = F.length / 7;
  const R2 = Rs * Rs * 0.995, zMin = Rs - P[2], R4 = 4 * Rs * Rs;
  // Only objects within 2 Rs can touch a sphere that touches P; the last one that blocked a
  // direction is tried first on the next, as neighbouring directions are mostly blocked by it
  const near = [];
  for (let i = 0; i < n; i++) if (d2(F, i * 7, P[0], P[1], P[2]) < R4) near.push(i * 7);
  let last = -1;
  for (const u of DIRS) {
    if (u[2] * Rs < zMin - 1e-6) continue;
    const cx = P[0] + u[0] * Rs, cy = P[1] + u[1] * Rs, cz = P[2] + u[2] * Rs;
    if (last >= 0 && d2(F, last, cx, cy, cz) < R2) continue;
    let hit = -1;
    for (let i = 0; i < near.length; i++) if (d2(F, near[i], cx, cy, cz) < R2) { hit = near[i]; break; }
    if (hit < 0) return [cx, cy, cz];
    last = hit;
  }
  return null;
}

/* The whole check: { n points tested, exposed [points], Rs }. */
export function rollingSphere(S, Rs, step = 2) {
  const segs = packSegs(earthed(S)), pts = livePoints(S, step), exposed = [];
  for (const P of pts) if (exposedAt(P, Rs, segs)) exposed.push(P);
  return { n: pts.length, exposed, Rs };
}
