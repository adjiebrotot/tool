/* Arrangement checks in site coordinates, metres. Keep the bodies, their
   foundations and the live leads distinct. An outgoing span can cross the
   boundary, its terminal structure and the in-yard jumper cannot. */
import { sdist, clipSeg } from './plot.js';
import { fencedOff } from './fencing.js';

export function corners(p) {
  const c = Math.cos(p.yaw || 0), s = Math.sin(p.yaw || 0);
  const x = p.s[0] / 2, y = p.s[1] / 2;
  return [[x,y], [-x,y], [-x,-y], [x,-y]].map(([u,v]) =>
    [p.c[0] + c*u - s*v, p.c[1] + s*u + c*v]);
}

function pointDist(p, a, b) {
  const x = b[0] - a[0], y = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0]-a[0])*x + (p[1]-a[1])*y) / (x*x + y*y || 1)));
  return Math.hypot(p[0]-a[0]-x*t, p[1]-a[1]-y*t);
}
const side = (a,b,p) => (b[0]-a[0])*(p[1]-a[1]) - (p[0]-a[0])*(b[1]-a[1]);

// Minimum inset of a segment, including re-entrant corners between its ends.
// A negative result denotes an excursion, not its penetration depth.
export function edgeRoom(a, b, pg) {
  let room = Math.min(sdist(a, pg), sdist(b, pg));
  if (room < 0) return room;
  for (let i = 0; i < pg.length; i++) {
    const p = pg[i], q = pg[(i+1) % pg.length];
    if (side(a,b,p)*side(a,b,q) < 0 && side(p,q,a)*side(p,q,b) < 0) return -Infinity;
    room = Math.min(room, pointDist(p, a, b));
  }
  // A segment can leave and re-enter exactly through polygon vertices.
  if (room < 1e-7 && Math.hypot(b[0]-a[0],b[1]-a[1]) > 1e-6 &&
      clipSeg(a,b,pg).length !== 1) return -Infinity;
  return room;
}

// Plan axes plus a bounding radius, or the actual rotated outline.
function outline(p) {
  if (p.k === 'box') return [corners(p), 0, true];
  if (p.pg) return [p.pg, 0, true];
  if (p.pts) return [p.pts, p.r];
  if (p.c) return [[p.c], (p.R || 0) + p.r];
  if (p.q) return [[p.p, p.q], Math.hypot(p.w, p.h || p.w) / 2];
  if (p.a) return [[p.p, p.p.map((v,i) => v + p.len * p.a[i])], Math.max(p.r, p.r2 || 0)];
  return [[], 0];
}

export function arrangementChecks(S, add, polyDist) {
  const { fence, poly } = S.site;
  const [lo,,hi] = fence;
  const bays = new Map(S.bays.map(b => [b.id,b]));
  const yards = new Map(S.yards.map(y => [y.id,y]));
  const names = id => {
    const R = S.els[id];
    return R ? R.bay.name + ' ' + R.el.desig : bays.get(id)?.bay.name || S.buses[id]?.bus.name || S.items[id]?.item.desig || S.wires[id]?.item.desig || id;
  };
  wireChecks(S, bays, yards, names, add);
  // (a line crosses the fence: its towers and poles, checked by their legs in checks.js, and what is run to them)
  const off = new Set(Object.values(S.items).filter(R => R.item.type === 'tower').map(R => R.item.id));
  for (const R of Object.values(S.wires || {})) if (R.ends.some(p => p && p.ext === 'off')) off.add(R.item.id);
  const bases = [], failures = new Map();
  for (const p of S.prims) {
    if (p.only3d || p.planOnly || p.stub || !['bus','eq','cond','item','bld'].includes(p.L)) continue;
    const [pts, r, closed] = outline(p);
    const live = p.m === 'cond' || (p.L === 'cond' && p.m === 'alu') ||
      (p.L === 'bus' && p.k === 'tube' && p.m === 'alu');
    const sf = bays.get(p.o)?.sf || S.els[p.o]?.sf || yards.get(p.yardId || S.buses[p.o]?.yardId)?.sf;
    const E = live && sf ? sf.E / 1000 : 0;
    const margin = E + r;
    if (!off.has(p.o)) for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[i+1] || (closed ? pts[0] : a);
      const room = poly ? edgeRoom(a, b, fence) :
        Math.min(a[0]-lo[0], a[1]-lo[1], hi[0]-a[0], hi[1]-a[1]);
      if (room + 1e-6 < margin) {
        const outside = room < r;
        if (outside || !failures.has(p.o)) failures.set(p.o, { outside, E });
        break;
      }
    }
    if ((p.L === 'eq' || p.L === 'bus') && p.k === 'box' && p.m === 'conc' && p.c[2] - p.s[2]/2 < 0.4) {
      bases.push({ id: p.o, pts, x: p.c[0], y: p.c[1], r: Math.hypot(p.s[0], p.s[1])/2 });
    }
  }
  for (const [id,{outside,E}] of failures) {
    add('boundary', 'error', id, names(id) + (outside ? ' outside the fence' : ' too close to the fence'),
      outside ? 'Keep the complete equipment, supports and in-yard conductors inside the fence.' :
        'Keep the live conductor surface at least ' + E + ' m inside the fence.', 'Substation practice');
  }

  // Check separate foundations even when the bay origins differ. Shared
  // gantry legs are built once. The 200 mm gap is a layout allowance.
  bases.sort((a,b) => a.x - b.x);
  const maxR = bases.reduce((r,a) => Math.max(r,a.r), 0);
  const seen = new Set();
  for (let i = 0; i < bases.length; i++) {
    const a = bases[i];
    for (let j = i+1; j < bases.length; j++) {
      const b = bases[j];
      if (b.x-a.x > a.r+maxR+0.2) break;
      if (a.id === b.id || Math.abs(a.y-b.y) > a.r+b.r+0.2) continue;
      const key = [a.id,b.id].sort().join('/');
      if (seen.has(key) || polyDist(a.pts,b.pts) >= 0.2 - 1e-6) continue;
      seen.add(key);
      add('foundation', 'error', [a.id, b.id], names(a.id) + ' and ' + names(b.id) + ' foundations clash',
        'Separate the foundations by at least 200 mm. Check the phase positions and bay width.', 'Substation practice');
    }
  }
}

// Shortest distance between two 3D segments.
function segDist(p1, q1, p2, q2) {
  const d1 = [q1[0] - p1[0], q1[1] - p1[1], q1[2] - p1[2]], d2 = [q2[0] - p2[0], q2[1] - p2[1], q2[2] - p2[2]], r = [p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  let s, t;
  if (a < 1e-9 && e < 1e-9) return Math.sqrt(dot(r, r));
  if (a < 1e-9) { s = 0; t = Math.min(1, Math.max(0, f / e)); }
  else {
    const c = dot(d1, r);
    if (e < 1e-9) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
    else {
      const b = dot(d1, d2), den = a * e - b * b;
      s = den > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
      else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  const x = [p1[0] + d1[0] * s - p2[0] - d2[0] * t, p1[1] + d1[1] * s - p2[1] - d2[1] * t, p1[2] + d1[2] * s - p2[2] - d2[2] * t];
  return Math.sqrt(dot(x, x));
}

/* A blade that opens upward (a vertical break's, a knee type's), against the conductors of the other
   phases: along the way its tip or its knee goes, which the drawings show, with the head it carries
   there. A conductor crossing low over it leaves room for the one that opens lower.
   The clearance holds with the blade in any position, partly open too (National Grid TS 3.02.02,
   2.1.1). From 300 kV it is IEC 61936-1's between a rod and a conductor, 4.2 m at 420 kV, since the
   blade ends in a tip; its 3.6 m is for two conductors side by side. How high the blade stands is the
   maker's: over the terminals the tool draws 4.4 m at 420 kV and 5.5 m at 550 kV, where Hapam's
   VSSBIII has 3.8 and 4.5 m and GE's CGVB-05 6.1 m at 550 kV, so a vertical break's finding is for
   the drawn blade and a shorter one can clear. */
function bladeChecks(S, segments, names, add) {
  for (const w of S.prims) {
    const R = w.k === 'tube' && w.m === 'sym' && w.only2d && S.els[w.o];
    if (!R || R.el.type !== 'ds' || !['vb', 'kn'].includes(R.P.variant)) continue;
    const { F } = R, off = l => { const o = F.toWorld([0, F.ph[l.k], 0]); return Math.abs((w.pts[0][1] - o[1]) * Math.cos(F.yaw) - (w.pts[0][0] - o[0]) * Math.sin(F.yaw)); };
    const l = R.live.reduce((a, b) => (off(b) < off(a) ? b : a)), zs = w.pts.map(p => p[2]), z1 = Math.max(...zs);
    if (z1 < l.lowZ + 0.6 * (l.top - l.lowZ)) continue;            // (a jaw's or an earthing blade's way, lower down)
    const head = Math.max(0.03, Math.min(0.4, l.top - z1));
    let near = null;
    for (const s of segments) {
      if (!s.sf || s.term || s.yard === R.yard.id && s.p.phase === l.k) continue;
      const need = Math.max(s.sf.Npp, S.yards.find(y => y.id === R.yard.id).sf.Npp) / 1000, m = need + head;
      if ([0, 1, 2].some(i => s.lo[i] - m > Math.max(...w.pts.map(p => p[i])) || s.hi[i] + m < Math.min(...w.pts.map(p => p[i])))) continue;
      for (let i = 1; i < w.pts.length; i++) { const gap = segDist(w.pts[i - 1], w.pts[i], s.a, s.b) - s.r - head; if (gap < need - 0.001 && gap < (near?.gap ?? Infinity)) near = { gap, need, o: s.p.o }; }
    }
    // (a vertical break's is a warning: yards saved before this check were laid out without it)
    if (near) add('blade-up', R.P.variant === 'vb' ? 'warn' : 'error', [R.el.id, near.o], names(R.el.id) + ': open blade too close to ' + names(near.o),
      'It comes within ' + Math.round(Math.max(0, near.gap) * 1000) + ' mm of another phase, under ' + Math.round(near.need * 1000) + ' mm. Raise the conductor' + (R.P.variant === 'vb' && R.c.Um >= 72.5 ? ', or use a knee type, which opens lower.' : ' or move it aside.'),
      S.yards.find(y => y.id === R.yard.id).sf.ref, [Math.max(0, near.gap), near.need, 'mm', 'N']);
  }
}

// Sweep the rendered wire segments (including each subconductor), not
// phase centrelines. Keep the worst infringement per pair of owners.
function wireChecks(S, bays, yards, names, add) {
  const segments = [], worst = new Map(), lows = new Map(), towers = new Set(Object.values(S.items).filter(R => R.item.type === 'tower').map(R => R.item.id));
  let reach = 0;
  const segment = (p, a, b, r, sf, yard) => {
    const lo = a.map((v,i) => Math.min(v,b[i])-r), hi = a.map((v,i) => Math.max(v,b[i])+r);
    segments.push({ p, a, b, lo, hi, r, sf, yard });
    if (!sf) return;
    reach = Math.max(reach, sf.N/1000, sf.Npp/1000);
    if (lo[2] < sf.H/1000 - 0.001 && lo[2] < (lows.get(p.o)?.z ?? Infinity) && !fencedOff(S, [[a[0], a[1], r], [b[0], b[1], r]], sf.N/1000, sf.Um || 0)?.ok)
      lows.set(p.o, { z: lo[2], sf });
  };
  for (const p of S.prims) {
    if (p.stub || p.only3d || p.planOnly) continue;
    if (p.k === 'tube' && p.phase != null) {
      const yard = p.yardId || bays.get(p.o)?.yardId || S.els[p.o]?.yard.id || S.buses[p.o]?.yardId;
      const sf = yards.get(yard)?.sf;
      if (sf) for (let i = 1; i < p.pts.length; i++) segment(p, p.pts[i-1], p.pts[i], p.r, sf, yard);
    } else if (p.L === 'item' && towers.has(p.o)) steelOf(p).forEach(q => segment(q, q.p, q.q, q.r));
    else if ((p.L === 'eq' || p.L === 'bus') && p.m === 'steel') {
      // Use the diagonal for the sweep, then the rotated column faces
      // for the actual measurement. Include the wider base of a taper.
      if (p.k === 'lat' && p.q[2]-p.p[2] > 2) segment(p,p.p,p.q,Math.hypot(p.w,p.h || p.w)/2);
      // A rolled section's column is a box that says it is one
      if (p.k === 'box' && p.column) segment({ ...p, k: 'lat', w: p.s[0], h: p.s[1] }, [p.c[0], p.c[1], p.c[2]-p.s[2]/2], [p.c[0], p.c[1], p.c[2]+p.s[2]/2], Math.hypot(p.s[0], p.s[1])/2);
      if (p.k === 'cyl' && p.a[2] > 0.99 && p.len > 2)
        segment(p,p.p,[p.p[0],p.p[1],p.p[2]+p.len],Math.max(p.r,p.r2));
    }
  }
  // (equipment on its own has no column to keep it from its neighbours: its terminals, to the others')
  if (S.bays.some(b => b.bay.free)) for (const b of S.bays) for (const R of b.placed) R.term.forEach((t, i) => {
    for (const v of Object.values(t)) if (v && v[2] > 0) {
      const p = R.toWorld(v), sf = b.sf;
      segments.push({ p: { o: R.el.id, phase: i }, a: p, b: p, lo: p.map(q => q-0.05), hi: p.map(q => q+0.05), r: 0.05, sf, yard: b.yardId, term: b.bay.free ? 1 : 2 });
      reach = Math.max(reach, sf.N/1000, sf.Npp/1000);
    }
  });
  bladeChecks(S, segments, names, add);
  segments.sort((a,b) => a.lo[0]-b.lo[0]);
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    for (let j = i+1; j < segments.length; j++) {
      const t = segments[j];
      if (t.lo[0]-s.hi[0] >= reach) break;
      if (!s.sf && !t.sf) continue;
      if ((s.term === 2 || t.term === 2) && s.term !== 1 && t.term !== 1) continue;
      if (s.term && t.term && S.els[s.p.o].bay === S.els[t.p.o].bay) continue;
      const a = s.sf ? s : t, b = s.sf ? t : s;
      if (b.sf && a.yard === b.yard && a.p.phase === b.p.phase) continue;
      const need = (b.sf ? Math.max(a.sf.Npp,b.sf.Npp) : a.sf.N)/1000;
      if (a.lo[1]-b.hi[1] >= need || b.lo[1]-a.hi[1] >= need ||
          a.lo[2]-b.hi[2] >= need || b.lo[2]-a.hi[2] >= need) continue;
      const gap = b.sf ? segDist(a.a,a.b,b.a,b.b) - a.r - b.r : b.p.dir ? steelGap(a,b.p) : columnGap(a,b);
      if (gap >= need-0.001) continue;
      const key = [a.p.o,b.p.o].sort().join('/') + (b.sf ? '/pp' : '/pe');
      if (gap < (worst.get(key)?.gap ?? Infinity)) worst.set(key,{ a,b,gap,need });
    }
  }
  for (const [id,{z,sf}] of lows) add('height', 'error', id, names(id) + ' conductor too low',
    'The underside is ' + z.toFixed(2) + ' m above grade. Raise it to at least ' + sf.H/1000 + ' m.', sf.ref, [z, sf.H / 1000, 'm', 'H']);
  for (const { a,b,gap,need } of worst.values()) {
    const pair = names(a.p.o) + (a.p.o === b.p.o ? '' : ' and ' + names(b.p.o));
    add(b.sf ? 'wire' : 'wire-steel', 'error', [a.p.o, b.p.o], pair + (b.sf ? ' phase clearance' : ' clearance to supporting steel'),
      'L' + (a.p.phase+1) + ' to ' + (b.sf ? 'L' + (b.p.phase+1) : 'steel') +
      ' has ' + Math.max(0,Math.round(gap*1000)) + ' mm clearance. Allow ' + Math.round(need*1000) +
      ' mm. Increase the separation or change the support arrangement.', a.sf.ref, [Math.max(0, gap), need, 'mm', 'N']);
  }
}

// A tower's steel in pieces short enough to take each at one width: its body, its arms and its shaft
function steelOf(p) {
  if (p.k === 'cyl' && p.a[2] < 0.99 || !['lat', 'cyl'].includes(p.k) || !['galv', 'steel', 'conc'].includes(p.m)) return [];
  const round = p.k === 'cyl', q = round ? [p.p[0], p.p[1], p.p[2] + p.len] : p.q, w = round ? p.r * 2 : p.w, h = round ? w : p.h || w, w2 = round ? (p.r2 ?? p.r) * 2 : p.w2 ?? w, h2 = round ? w2 : p.h2 ?? p.w2 ?? h;
  const d = q.map((v, i) => v - p.p[i]), L = Math.hypot(...d), n = Math.max(1, w === w2 && h === h2 ? 1 : Math.ceil(L)), at = t => p.p.map((v, i) => v + d[i] * t);
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n, a = w + (w2 - w) * t, b = h + (h2 - h) * t;
    return { o: p.o, p: at(i / n), q: at((i + 1) / n), dir: d.map(v => v / (L || 1)), yaw: p.yaw || 0, round, w: a, h: b, r: round ? a / 2 : Math.hypot(a, b) / 2 };
  });
}
// How far a wire passes from one of them
function steelGap(w, s) {
  const { dir: u, p, q } = s, L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), up = Math.abs(u[2]) > 0.99;
  const e = up ? [Math.cos(s.yaw), Math.sin(s.yaw), 0] : [-u[1], u[0], 0].map(v => v / Math.hypot(u[0], u[1])), f = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]];
  return nearest(t => {
    const v = w.a.map((c, i) => c + (w.b[i] - c) * t - p[i]), dot = n => v[0] * n[0] + v[1] * n[1] + v[2] * n[2], x = dot(e), y = dot(f), z = dot(u);
    const side = s.round ? Math.max(0, Math.hypot(x, y) - s.r) : Math.hypot(Math.max(0, Math.abs(x) - s.w / 2), Math.max(0, Math.abs(y) - s.h / 2));
    return Math.hypot(side, Math.max(0, -z, z - L)) - w.r;
  });
}

// The cap is flat. Subtracting the column radius from the vertical
// separation would incorrectly shorten every post insulator. Distance
// to the closed column is convex along a straight wire segment.
function columnGap(w, col) {
  const p = col.p, c = Math.cos(p.yaw || 0), s = Math.sin(p.yaw || 0);
  return nearest(t => {
    const x = w.a[0] + (w.b[0]-w.a[0])*t - col.a[0];
    const y = w.a[1] + (w.b[1]-w.a[1])*t - col.a[1];
    const z = w.a[2] + (w.b[2]-w.a[2])*t;
    const horizontal = p.k === 'lat'
      ? Math.hypot(Math.max(0, Math.abs(x*c+y*s)-p.w/2), Math.max(0, Math.abs(y*c-x*s)-(p.h || p.w)/2))
      : Math.max(0, Math.hypot(x,y)-col.r);
    return Math.hypot(horizontal, Math.max(0, col.a[2]-z, z-col.b[2])) - w.r;
  });
}
// The least of a distance along a wire segment, t from 0 to 1
function nearest(gap) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) {
    const a = (2*lo+hi)/3, b = (lo+2*hi)/3;
    if (gap(a) < gap(b)) hi = b; else lo = a;
  }
  return Math.min(gap(0), gap(1), gap((lo+hi)/2));
}
