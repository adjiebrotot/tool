/* What stands behind an internal barrier fence (parts/barrier.js). Live parts there need no height
   over the ground: they need the barrier's own stand-off instead (IEC 61936-1 clause 7.2.3), B:

     solid panels       N
     wire mesh          N + 80 mm up to Um 52 kV, N + 100 mm above
     a chain or rail    N + 300 mm, at least 600 mm

   and the barrier at least 1.8 m high (a rail 1.2 m). */

const R2 = v => Math.round(v * 100) / 100;
export function standOff(kind, N, Um) {
  if (kind === 'solid') return N;
  if (kind === 'rail') return Math.max(0.6, N + 0.3);
  return N + (Um > 52 ? 0.1 : 0.08);
}
export const minHeight = kind => kind === 'rail' ? 1.2 : 1.8;

const inv = (it, p) => {
  const r = -(it.rot || 0) * Math.PI / 180, x = p[0] - it.x, y = p[1] - it.y;
  return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
};
export const barriers = S => Object.values(S.items || {}).filter(R => R.item.type === 'barrier');

/* The barrier that has every one of these points (site coordinates; each [x, y, reach], reach the
   live part's own half width) inside it, or null: { R, room } with room the least distance from the
   live parts to the barrier, metres. */
export function behind(S, pts) {
  let best = null;
  for (const R of barriers(S)) {
    const hx = R.P.L / 2, hy = R.P.W / 2;
    let room = Infinity, out = false;
    for (const p of pts) {
      const [x, y] = inv(R.item, p), d = Math.min(hx - Math.abs(x), hy - Math.abs(y));
      if (d < 0) { out = true; break; }
      room = Math.min(room, d - (p[2] || 0));
    }
    if (!out && pts.length && (!best || room > best.room)) best = { R, room };
  }
  return best;
}

/* Is what lies at these points fenced off, for a yard's clearances? { ok, R, room, need, low }: ok
   with the stand-off and the height kept; else what falls short; null with no barrier round it. */
export function fencedOff(S, pts, N, Um) {
  const b = behind(S, pts);
  if (!b) return null;
  const need = standOff(b.R.P.kind, N, Um), low = b.R.P.H < minHeight(b.R.P.kind) - 0.005;
  return { ok: !low && b.room >= need - 0.005, R: b.R, room: R2(b.room), need: R2(need), low };
}

/* The plan extent of an owner's low live parts, for a barrier to go round: { x, y, L, W, rot } in
   the frame turned rot degrees, room metres clear of every one of them. */
export function roundThem(pts, rot, room) {
  const r = rot * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const p of pts) {
    const u = p[0] * c + p[1] * s, v = -p[0] * s + p[1] * c, w = (p[2] || 0) + room;
    u0 = Math.min(u0, u - w); u1 = Math.max(u1, u + w); v0 = Math.min(v0, v - w); v1 = Math.max(v1, v + w);
  }
  const L = Math.ceil((u1 - u0) * 10) / 10, W = Math.ceil((v1 - v0) * 10) / 10, u = (u0 + u1) / 2, v = (v0 + v1) / 2;
  return { x: R2(u * c - v * s), y: R2(u * s + v * c), L, W, rot };
}
/* The low live points of a piece of equipment in a bay: every phase's terminals, with the live
   body's half width. */
export function livePts(R) {
  const out = [];
  R.term.forEach((t, k) => {
    const L = R.live[k] || {}, w = Math.max(L.halfW || 0, L.reach || 0);
    // (its half width lies across the bay; along it the terminals are its ends)
    for (const v of Object.values(t)) for (const s of [-w, w]) out.push([...R.toWorld([v[0], v[1] + s, v[2]]).slice(0, 2), 0.05]);
  });
  return out;
}
