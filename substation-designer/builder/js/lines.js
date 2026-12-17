/* The lines outside the fence (draw.tl). Every bay whose circuit leaves the site, at a line
   gantry or a cable sealing end (layout.js marks those rec.exit), gets the first structure of its
   line out past the land: a terminal tower or pole for an overhead line, a cable to overhead
   transition structure for a cable. The slack span from the gantry's dead ends to the tower,
   the earthwires from the gantry's peaks, and the cable buried from the sealing end to the
   transition structure are drawn with them.

   The towers stand in a row along each side of the site the lines leave by, far enough out that
   the slack span is a slack span (about 25 m plus 6 cm a kV of Um) and the tower's footings clear
   the land by a few metres. Two line bays side by side at the same voltage share a double
   circuit tower, one circuit a side, as the two circuits of a double circuit line land; a line
   bay on its own gets a tower strung on one side. A flat form (the pole, the portal) carries one
   circuit, so it stands one to a bay.

   All of it is on layer 'tl' with no owner: it is drawn, never picked, and it is left out of the
   shielding study (shield.js), the side elevations (sheet.js) and the design's extent. */

import { DEFS, resolveParams } from './library.js';
import { place, span } from './geo.js';
import { bundleN, bundleParts, bundleSag } from './parts/structures.js';
import { formFor, isFlat, towerDims } from './parts/transmission-tower.js';

const LAYER = 'tl';

// Where the ray from p along u leaves the polygon pg for good: the hits, sorted, and the first
// past which the ground is outside the land
function exitAlong(pg, p, u) {
  const hits = [];
  for (let i = 0; i < pg.length; i++) {
    const a = pg[i], b = pg[(i + 1) % pg.length], ex = b[0] - a[0], ey = b[1] - a[1];
    const den = u[0] * ey - u[1] * ex;
    if (Math.abs(den) < 1e-9) continue;
    const wx = a[0] - p[0], wy = a[1] - p[1];
    const t = (wx * ey - wy * ex) / den, s = (wx * u[1] - wy * u[0]) / den;
    if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9) hits.push(t);
  }
  hits.sort((x, y) => x - y);
  for (const t of hits) if (!inside(pg, [p[0] + u[0] * (t + 0.5), p[1] + u[1] * (t + 0.5)])) return t;
  return hits.length ? hits[hits.length - 1] : 0;
}
function inside(pg, q) {
  let r = false;
  for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) {
    const a = pg[i], b = pg[j];
    if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]) r = !r;
  }
  return r;
}

// The bays that leave the site: where they leave (each phase's end, world), which way, at what Um
function exitsOf(S) {
  const out = [];
  for (const R of Object.values(S.els)) {
    if (!R.exit || !R.ends || R.ends.length < 3) continue;
    const el = R.el, W = R.toWorld, cable = el.type === 'cse';
    // Outwards: away from the rest of the bay (or towards the gantry's line side when alone)
    const xs = R.bay.eq.filter(e => e.id !== el.id && DEFS[e.type]).map(e => e.x);
    let sg = xs.length ? Math.sign(el.x - xs.reduce((s, x) => s + x, 0) / xs.length) : 0;
    if (!sg) sg = Math.sign(R.ends[1][0] - el.x) || 1;
    const o = W([el.x, 0, 0]), f = W([el.x + sg, 0, 0]), L = Math.hypot(f[0] - o[0], f[1] - o[1]) || 1;
    const u = [(f[0] - o[0]) / L, (f[1] - o[1]) / L];
    const ends = R.ends.map(v => W(v)), tips = (R.tips || []).map(v => W(v));
    out.push({ R, cable, u, ends, tips, mid: ends[1], c: R.c, kv: R.c.kv, Um: R.c.Um, yard: R.yard.id, bayW: R.F.W });
  }
  return out;
}

export function buildLines(S, d) {
  if (!S.site || !S.site.boundary) return;
  const land = S.site.boundary, exits = exitsOf(S);
  if (!exits.length) return;
  // Group by side: the same switchyard and much the same heading
  const groups = new Map();
  for (const E of exits) {
    const ang = Math.round(Math.atan2(E.u[1], E.u[0]) * 180 / Math.PI / 5) * 5;
    const key = E.yard + '|' + ((ang + 360) % 360);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(E);
  }
  const towers = [];
  for (const list of groups.values()) {
    const u = list[0].u, n = [-u[1], u[0]];
    const along = p => p[0] * u[0] + p[1] * u[1], lat = p => p[0] * n[0] + p[1] * n[1];
    // The structures this side takes: pairs of line bays on double circuit towers, the rest alone
    for (const E of list) { E.lat = lat(E.mid); E.form = formFor(E.Um, E.cable); }
    list.sort((a, b) => a.lat - b.lat);
    const sets = [];
    for (let i = 0; i < list.length; i++) {
      const A = list[i], B = list[i + 1];
      if (B && !A.cable && !B.cable && !isFlat(A.form) && A.kv === B.kv && B.lat - A.lat <= 1.25 * Math.max(A.bayW, B.bayW) + 0.5) { sets.push([A, B]); i++; }
      else sets.push([A]);
    }
    // How far out the row stands: clear of the land, a slack span's length past each gantry
    let row = -Infinity;
    for (const set of sets) {
      const E = set[0], D = towerDims(E.form, E.Um), half = (isFlat(E.form) ? D.b0 + 2 : D.b0) * 0.75 + 1;
      for (const F of set) {
        const t = exitAlong(land, F.mid, u);
        row = Math.max(row, along(F.mid) + Math.max(t + half + 6, 25 + 0.06 * F.Um));
      }
    }
    for (const set of sets) {
      const E = set[0];
      let cLat, P;
      if (set.length === 2) { cLat = (set[0].lat + set[1].lat) / 2; P = { circ: '2' }; }
      else if (isFlat(E.form)) { cLat = E.lat; P = {}; }
      else {
        // One circuit, strung on the side away from the next bay along, its arms over the bay
        const D = towerDims(E.form, E.Um), s = 1;
        cLat = E.lat - s * D.a * 1.03; P = { circ: s > 0 ? 'l' : 'r' };
      }
      P.form = E.form; P.span = 40;   // the line on towards the next tower
      if (E.cable) P.cable = 'yes';
      const c = Object.assign({}, E.c);
      const TP = resolveParams(DEFS.tower, P, c);
      const out = DEFS.tower.build(TP, { c });
      const at = [u[0] * row + n[0] * cLat, u[1] * row + n[1] * cLat, 0];
      const yaw = Math.atan2(u[1], u[0]);
      for (const q of place(out.prims, at, yaw, undefined, LAYER)) S.prims.push(q);
      const c0 = Math.cos(yaw), s0 = Math.sin(yaw), W = v => [at[0] + v[0] * c0 - v[1] * s0, at[1] + v[0] * s0 + v[1] * c0, v[2]];
      const T = { c1: out.term.c1.map(W), c2: out.term.c2.map(W), ew: out.term.ew.map(W), cab: out.term.cab.map(W), at, set };
      towers.push(T);
      // The circuits: with two, the bay further left (looking out) takes the tower's left side
      set.forEach((F, j) => {
        const side = set.length === 2 ? (j === 1 ? T.c1 : T.c2) : (T.c1.length ? T.c1 : T.c2);
        if (F.cable) return cableIn(S, F, T);
        if (side.length) spanIn(S, F, side, isFlat(E.form), lat);
        earthIn(S, F, T);
      });
    }
  }
  S.lines = towers;
}

/* The slack span off the gantry, each phase to the point it lands on the tower. On a flat form
   the phases keep their order across; on a vertical one the phase furthest from the tower's
   axis goes to the top arm, the nearest to the bottom one, so no two spans pass close. */
function spanIn(S, F, pts, flat, lat) {
  const ends = F.ends, k = [0, 1, 2];
  let to;
  if (flat) {
    const byLat = k.slice().sort((a, b) => lat(ends[a]) - lat(ends[b])), tw = k.slice().sort((a, b) => lat(pts[a]) - lat(pts[b]));
    to = []; byLat.forEach((ph, i) => { to[ph] = pts[tw[i]]; });
  } else {
    const ax = lat(pts[0]) - 0;   // the arm tips line up: their lateral is the side's
    const far = k.slice().sort((a, b) => Math.abs(lat(ends[b]) - ax) - Math.abs(lat(ends[a]) - ax));
    // pts: bottom, middle, top. Furthest phase to the top
    to = []; far.forEach((ph, i) => { to[ph] = pts[2 - i]; });
  }
  const nb = bundleN(F.Um), r = (F.c.cond || 0.03) / 2;
  for (const ph of k) {
    const a = ends[ph], b = to[ph];
    if (!a || !b) continue;
    const line = span(a, b, 0.025, 24);
    if (nb > 1) for (const q of bundleParts(line, nb, r, { m: 'cond' })) S.prims.push(Object.assign(q, { L: LAYER }));
    else S.prims.push({ k: 'tube', pts: line, r, m: 'cond', L: LAYER });
  }
}

// Each earthwire peak on the gantry strung to the tower's nearest earthwire clamp
function earthIn(S, F, T) {
  if (!T.ew.length) return;
  for (const tp of F.tips) {
    let best = null, bd = Infinity;
    for (const e of T.ew) { const dd = Math.hypot(e[0] - tp[0], e[1] - tp[1]); if (dd < bd) { bd = dd; best = e; } }
    if (best) S.prims.push({ k: 'tube', pts: bundleSag(tp, best, 0.012), r: 0.006, m: 'steelw', L: LAYER });
  }
}

/* The cable from the sealing end to the transition structure, buried 1.2 m: on out from the bay,
   then across to the riser of its phase. A hidden outline in the plan. */
function cableIn(S, F, T) {
  if (T.cab.length < 3) return;
  const u = F.u, n = [-u[1], u[0]], lat = p => p[0] * n[0] + p[1] * n[1];
  const ends = F.ends.map(p => [p[0], p[1], -1.2]);
  const byLat = [0, 1, 2].sort((a, b) => lat(ends[a]) - lat(ends[b])), tw = [0, 1, 2].sort((a, b) => lat(T.cab[a]) - lat(T.cab[b]));
  const r = Math.max(0.025, (70 + 0.12 * F.Um) / 2000);
  byLat.forEach((ph, i) => {
    const a = ends[ph], b = T.cab[tw[i]];
    const L = (b[0] - a[0]) * u[0] + (b[1] - a[1]) * u[1];
    const m = [a[0] + u[0] * Math.max(0, L - 4), a[1] + u[1] * Math.max(0, L - 4), -1.2];
    S.prims.push({ k: 'tube', pts: [a, m, b], r, m: 'cable', L: LAYER, hid: 1 });
  });
}
