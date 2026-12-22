/* Editing the land and the fence as outlines, on the plan and in 3D.

   Either outline is a list of corners, anticlockwise (plot.js). A rectangular site becomes an
   outline the first time a corner of it is moved: the land as the rectangle W by D, the fence as
   the rectangle set f inside it, its four sides in their order s, e, n, w, so the gate keeps its
   side. A corner moves to the pointer on a 0.5 m grid, lining up with the corners either side of
   it when it comes within a metre of their x or y (Alt: free). A new corner comes from the middle
   of a side; a corner is taken out with a double-click, down to three. An outline whose sides
   would cross is not taken.

   The land that moves under the design is settled again at 0, 0 (settleLand), and the gate
   stays where it was on the ground: on the fence's side nearest it after the change. */

import { enText } from './model.js';
import { isPoly, landOf, fenceOf, selfCross, area, perimeter, settleLand, rectOf, gateEdgeOf, GATE_SIDES, centroid, cleanPg, llToXY, xyToLL, moveGeo } from './plot.js';
import { fenceEdges, gateAt } from './grips.js';

const R2 = v => Math.round(v * 100) / 100;

// The outline as it stands: 'land' or 'fence'
export function outlineOf(site, which) {
  return which === 'land' ? landOf(site) : fenceOf(site).pg;
}

// Where a corner lands: snapped to 0.5 m, then square to the corners either side within a metre
function snapCorner(pg, i, m, free, inserting) {
  if (free) return [R2(m[0]), R2(m[1])];
  let x = Math.round(m[0] * 2) / 2, y = Math.round(m[1] * 2) / 2;
  const n = pg.length, prev = pg[(i + n - 1) % n], next = pg[inserting ? i % n : (i + 1) % n];
  for (const q of [prev, next]) {
    if (Math.abs(m[0] - q[0]) < 1) x = q[0];
    if (Math.abs(m[1] - q[1]) < 1) y = q[1];
  }
  return [R2(x), R2(y)];
}
function describe(pg, i, what, at) {
  const n = pg.length, p = pg[i], a = pg[(i + n - 1) % n], b = pg[(i + 1) % n];
  const la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  return what + ' corner ' + (i + 1) + ' at ' + enText(at, p) + ': sides ' + la.toFixed(1) + ' and ' + lb.toFixed(1) + ' m';
}
function judge(pg, which) {
  if (selfCross(pg)) return 'Its sides would cross';
  if (Math.abs(area(pg)) < 25) return 'Too small';
  return '';
}

/* Corner i moved to m (model metres): { pg, label, bad } */
export function cornerMove(site, which, i, m, free) {
  const pg = outlineOf(site, which);
  if (!pg[i]) return null;
  pg[i] = snapCorner(pg, i, m, free, false);
  const bad = judge(pg, which);
  return { pg, i, label: bad || describe(pg, i, which === 'land' ? 'Land' : 'Fence', { site }), bad };
}
/* A new corner in the middle of side i (from corner i to corner i + 1), dragged to m */
export function cornerInsert(site, which, i, m, free) {
  const pg = outlineOf(site, which);
  if (!pg[i]) return null;
  const q = snapCorner(pg, i + 1, m, free, true);
  pg.splice(i + 1, 0, q);
  const bad = judge(pg, which);
  return { pg, i: i + 1, label: bad || describe(pg, i + 1, which === 'land' ? 'Land' : 'Fence', { site }), bad };
}
/* Corner i taken out (an outline keeps three at least) */
export function cornerDelete(site, which, i) {
  const pg = outlineOf(site, which);
  if (pg.length <= 3 || !pg[i]) return null;
  pg.splice(i, 1);
  const bad = judge(pg, which);
  return bad ? null : { pg, label: (which === 'land' ? 'Land' : 'Fence') + ' corner ' + (i + 1) + ' taken out' };
}

// Where the middle of the gate stands now, on the ground
function gateMiddle(site) {
  const E = fenceEdges(site), e = E[gateEdgeOf(site, E.length)];
  if (!e) return null;
  const L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
  if (!(L > 0)) return null;
  const gw = Math.max(0, Math.min(site.gateW, L - 1)), t = Math.max(gw / 2 + 0.5, Math.min(L - gw / 2 - 0.5, site.gatePos * L));
  return [e.a[0] + (e.b[0] - e.a[0]) * t / L, e.a[1] + (e.b[1] - e.a[1]) * t / L];
}
// The gate put back at m on the site's fence as it is now
function regate(site, m) {
  if (!m) return;
  const g = gateAt(site, m);
  if (!g) return;
  if (g.side) { site.gateSide = g.side; delete site.gateEdge; } else site.gateEdge = g.edge;
  site.gatePos = g.pos;
}

/* The design with outline `which` made pg: a rectangle turned into outlines first, the gate kept
   in its place, and the land settled at 0, 0 (which moves the whole design with it). */
export function setOutline(d, which, pg) {
  const s = d.site, gm = gateMiddle(s);
  if (!isPoly(s)) {
    // The rectangle's gate side is the same side of the outline
    s.gateEdge = Math.max(0, GATE_SIDES.indexOf(s.gateSide));
  }
  if (which === 'land') {
    s.land = pg.map(p => [R2(p[0]), R2(p[1])]);
  } else {
    if (!s.land && !isPoly(s)) s.land = rectOf(s.W, s.D);
    s.fenceLine = pg.map(p => [R2(p[0]), R2(p[1])]);
  }
  if (s.land && area(s.land) < 0) s.land.reverse();
  if (s.fenceLine && area(s.fenceLine) < 0) s.fenceLine.reverse();
  // Moving the land moves the design with it: so does the gate's place, by the same shift
  const before = s.land ? Math.min(...s.land.map(p => p[0])) : 0, beforeY = s.land ? Math.min(...s.land.map(p => p[1])) : 0;
  settleLand(d);
  regate(s, gm && [gm[0] - before, gm[1] - beforeY]);
  return d;
}
/* Back to a rectangle: the land's extent, the fence f inside it, the gate on the side nearest it */
export function rectAgain(d) {
  const s = d.site, gm = gateMiddle(s);
  delete s.land; delete s.fenceLine; delete s.gateEdge;
  regate(s, gm);
  return d;
}
/* The fence f inside the land again, along every side */
export function setBackAgain(d) {
  const s = d.site, gm = gateMiddle(s);
  delete s.fenceLine;
  regate(s, gm);
  return d;
}
/* The land drawn on the map (plotmap.js), as latitudes and longitudes. A site already placed on the
   map keeps its place, so the design lands where it stood; a site that was not is centred on the
   fenced yard as it is, with the plan's north as the site's north arrow has it. The fence is set
   in from the new land; the gate goes to the side nearest where it was. False if it is no outline. */
export function placeLand(d, ll) {
  const s = d.site, gm = gateMiddle(s);
  let g = s.geo, pg;
  if (g) pg = llToXY(ll, g);
  else {
    const lat = ll.reduce((a, p) => a + p[0], 0) / ll.length, lon = ll.reduce((a, p) => a + p[1], 0) / ll.length;
    g = { lat, lon, a: s.north || 0 };
    pg = llToXY(ll, g);
    const cf = centroid(fenceOf(s).pg), cp = centroid(pg), sx = cf[0] - cp[0], sy = cf[1] - cp[1];
    pg = pg.map(p => [p[0] + sx, p[1] + sy]);
    g = moveGeo(g, -sx, -sy);
  }
  const land = cleanPg(pg);
  if (!land) return false;
  if (!isPoly(s)) s.gateEdge = Math.max(0, GATE_SIDES.indexOf(s.gateSide));
  s.land = land; s.geo = g;
  delete s.fenceLine;
  const x0 = Math.min(...land.map(p => p[0])), y0 = Math.min(...land.map(p => p[1]));
  settleLand(d);
  regate(s, gm && [gm[0] - x0, gm[1] - y0]);
  return true;
}
// The land as latitudes and longitudes, for a site placed on the map
export function landLL(site) { return site.geo ? xyToLL(landOf(site), site.geo) : null; }
// A few words on an outline for the Properties panel
export function outlineWords(pg) {
  return pg.length + ' corners, ' + Math.round(Math.abs(area(pg))).toLocaleString('en') + ' m², ' + Math.round(perimeter(pg)) + ' m round';
}
