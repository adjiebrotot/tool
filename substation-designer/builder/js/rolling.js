/* The rolling sphere drawn: what the Plan, a Section and the 3D view show when Rolling sphere is
   on, and the line the bars write about it. shield.js rolls the sphere; this file turns its study
   into lines in a view's own coordinates (plan x, y; an elevation's x along it and z up), which
   the sheet (sheet.js), the DXF (dxf.js) and the 3D view (view3d.js) draw.

   Plan    the zone shielded to the height of each outdoor switchyard's highest live part: the
           line of the protected surface at that height (zoneLevels), so everything inside it up
           to that height is out of the sphere's reach. Two switchyards at different heights get
           a line each.
   Section the protected surface cut on the section's own plane (a bay's centre line), or, for a
           switchyard's side elevation, along its busbars: the lowest the sphere comes there.
   Both    each stretch of busbar or conductor the sphere reaches, in red.                    */

import { study, contour, zoneLevels } from './shield.js';

export const rsRadius = d => (d && d.site && d.site.Rs) || 24;

/* The stretches the sphere reaches, as 3D polylines: a run of exposed points from halfway to the
   point before to halfway to the point after, so a single point still draws its two metres. */
export function hitLines(st) {
  const out = [];
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  for (const r of st.runs) {
    const { pts, ex } = r;
    for (let i = 0; i < pts.length; i++) {
      if (!ex[i]) continue;
      let j = i;
      while (j + 1 < pts.length && ex[j + 1]) j++;
      const line = [i > 0 ? mid(pts[i - 1], pts[i]) : pts[i]];
      for (let k = i; k <= j; k++) line.push(pts[k]);
      line.push(j + 1 < pts.length ? mid(pts[j], pts[j + 1]) : pts[j]);
      line.o = r.o; line.yard = r.yard;
      out.push(line);
      i = j;
    }
  }
  return out;
}

/* What the bars say: the radius, how many stretches the sphere reaches, and whether anything live
   stands in the open at all. */
export function summary(S, d) {
  const Rs = rsRadius(d), st = study(S, Rs);
  return { Rs, n: st.n, shields: st.segs.length > 0, stretches: st.n ? hitLines(st).length : 0 };
}
// (with nothing earthed the sphere rests on the ground everywhere: no surface to draw)
const surf = st => st.n && st.segs.length ? st.surface() : null;

/* The plan: { Rs, zones: [{ level, rings }], hits: [[x, y], ...] }. */
export function planGeom(S, d) {
  const Rs = rsRadius(d), st = study(S, Rs);
  return { Rs, zones: zonesOf(S, st, surf(st)), hits: hitLines(st).map(l => l.map(p => [p[0], p[1]])) };
}
function zonesOf(S, st, sf) {
  const zones = [];
  if (sf) for (const level of zoneLevels(S, st)) {
    // (rings of a few square metres round a peak or a mast's tip say nothing at this scale)
    const rings = contour(sf, level).filter(r => r.length > 3 && Math.abs(area(r)) > 2);
    if (rings.length) zones.push({ level, rings });
  }
  return zones;
}

/* The 3D view: the surface itself (shield.js surface(): a grid of heights, h, nx by ny at g
   metres from x0, y0), the zones' lines at their heights, and the stretches the sphere reaches. */
export function solidGeom(S, d) {
  const Rs = rsRadius(d), st = study(S, Rs), sf = surf(st);
  return { Rs, sf, zones: zonesOf(S, st, sf), hits: hitLines(st) };
}
function area(r) { let a = 0; for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return a / 2; }

/* A section or a side elevation (V from sheet.js viewShapes): { Rs, profile: [[x, z], ...],
   hits: [[x, z], ...] polylines, low: [x, z] or null, along: 'bay' | 'busbar' }, x measured
   along the view as the view measures it. A section shows its own bay's stretches and the
   busbars it cuts, near its plane; a side elevation its switchyard's. low is the lowest the
   surface comes over the live parts the view shows, when the sphere reaches none of them:
   everything under it there is shielded. */
export function elevGeom(S, d, V) {
  const Rs = rsRadius(d), st = study(S, Rs), sf = surf(st);
  if (V.kind !== 'sec' && V.kind !== 'side') return null;
  const o = V.kind === 'sec' ? V.bay.F.origin : [V.yard.yard.x, V.yard.yard.y], h = V.h, n = [-h[1], h[0]];
  const X = p => (p[0] - o[0]) * h[0] + (p[1] - o[1]) * h[1], D = p => (p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1];
  // Where along the depth the profile is cut: the bay's centre line, or the middle of the busbars
  let d0 = 0, along = 'bay';
  if (V.kind === 'side') {
    const ph = V.yard.buses.flatMap(b => b.phases.flat());
    along = 'busbar';
    if (ph.length) d0 = ph.reduce((s, p) => s + D(p), 0) / ph.length;
  }
  // The range drawn: the view's own, else what it shows
  let lo = V.hRange ? V.hRange[0] : Infinity, hi = V.hRange ? V.hRange[1] : -Infinity;
  if (!V.hRange) for (const s of V.shapes) { if (s.ly !== 'cut' && V.kind === 'side') continue; for (const p of s.pts || (s.c ? [s.c] : [])) { if (p[0] < lo) lo = p[0]; if (p[0] > hi) hi = p[0]; } }
  const profile = [];
  if (sf && isFinite(lo) && hi > lo) {
    const step = Math.max(0.2, (hi - lo) / 600);
    for (let x = lo; x <= hi + 1e-9; x += step) profile.push([x, sf.at(o[0] + h[0] * x + n[0] * d0, o[1] + h[1] * x + n[1] * d0)]);
  }
  // The stretches this view shows: its bay's own and the busbars' within its depth, or the
  // switchyard's
  const win = V.kind === 'sec' ? (V.bay.F.secWin || [-V.bay.F.W / 2, V.bay.F.W / 2]) : null;
  const busIds = V.kind === 'sec' ? new Set(S.yards.filter(y => y.id === V.bay.yardId).flatMap(y => y.buses.map(b => b.id))) : null;
  const mine = o => V.kind === 'side' ? o.yard === V.yard.id : o.o === V.bay.id || busIds.has(o.o);
  const inWin = p => !win || (D(p) >= win[0] - 0.5 && D(p) <= win[1] + 0.5);
  // The live parts' extent along the view, and the surface's lowest over it
  let a = Infinity, b = -Infinity;
  for (const r of st.runs) if (mine(r)) for (const p of r.pts) if (inWin(p)) { const x = X(p); if (x < a) a = x; if (x > b) b = x; }
  let low = null;
  for (const q of profile) if (q[0] >= a && q[0] <= b && (!low || q[1] < low[1])) low = q;
  if (low && low[1] < 0.5) low = null;
  const hits = [];
  for (const l of hitLines(st)) {
    if (!mine(l)) continue;
    let cur = [];
    for (const p of l) {
      if (inWin(p)) cur.push([X(p), p[2]]);
      else { if (cur.length) hits.push(cur); cur = []; }
    }
    if (cur.length) hits.push(cur);
  }
  // (where the sphere reaches a part here, the red says so: no height to quote)
  if (hits.length) low = null;
  return { Rs, profile, hits, low, along };
}

// Where an elevation's surface stands off the ground, each run with the points either side
export function rsRuns(profile) {
  const out = [];
  let cur = null;
  profile.forEach((q, i) => {
    if (q[1] > 0.05) { if (!cur) { cur = i ? [profile[i - 1]] : []; out.push(cur); } cur.push(q); }
    else if (cur) { cur.push(q); cur = null; }
  });
  return out.filter(r => r.length > 1);
}

/* The view's geometry, whichever it is */
export function rsGeom(S, d, V) {
  return V.kind === 'plan' ? Object.assign(planGeom(S, d), { kind: 'plan' }) : Object.assign(elevGeom(S, d, V) || {}, { kind: 'elev' });
}
