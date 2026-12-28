/* The lines outside the fence (draw.tl). Every bay whose circuit leaves the site, at a line
   gantry or a cable sealing end (layout.js marks those rec.exit), gets the first structure of its
   line out past the land: a terminal tower or pole for an overhead line, a cable to overhead
   transition structure for a cable. The slack span from the gantry's dead ends to the tower,
   the earthwires from the gantry's peaks, and the cable buried from the sealing end to the
   transition structure are drawn with them.

   The towers stand in a row along each side of the site the lines leave by, far enough out that
   the slack span is a slack span (about 25 m plus 6 cm a kV of Um) and the tower's footings clear
   the land by a few metres. Two line bays side by side at the same voltage share a double
   circuit tower, one circuit a side, as the two circuits of a double circuit line land; a single circuit
   lands flat on a pole or portal centred on its own bay.

   A line run by hand has the structures the designer put on it (the Transmission tower component,
   conductors.js). Where the last of them stands inside the fence, a support on a long way out, the
   line goes on from its far side as it would from a gantry: to a tower like it past the land.

   All of it is on layer 'tl' with no owner: it is drawn, never picked, and it is left out of the
   shielding study (shield.js), the side elevations (sheet.js) and the design's extent. */

import { DEFS, resolveParams } from './library.js';
import { place, xf, Geo, hang, lerp, norm, sub, roundedRun, roundPole, downleadPath } from './geo.js';
import { sdist } from './plot.js';
import { bundleN, bundleParts, bundleClamp } from './parts/structures.js';
import { dress } from './parts/leads.js';
import { gantryString, pinnedAt } from './parts/line-gantry.js';
import { formFor, isFlat, towerDims } from './parts/transmission-tower.js';
import { classOf } from './classes.js';

const LAYER = 'tl';

// Take the last crossing so a line leaving a concave plot clears any re-entry.
function exitAlong(pg, p, u) {
  let last = 0;
  for (let i = 0; i < pg.length; i++) {
    const a = pg[i], b = pg[(i + 1) % pg.length], ex = b[0] - a[0], ey = b[1] - a[1];
    const den = u[0] * ey - u[1] * ex;
    if (Math.abs(den) < 1e-9) continue;
    const wx = a[0] - p[0], wy = a[1] - p[1];
    const t = (wx * ey - wy * ex) / den, s = (wx * u[1] - wy * u[0]) / den;
    if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9) last = Math.max(last, t);
  }
  return last;
}

// The bays that leave the site: where they leave (each phase's end, world), which way, at what Um
function exitsOf(S) {
  const out = [];
  for (const R of Object.values(S.els)) {
    if (!R.exit || !R.ends || R.ends.length < 3) continue;
    const el = R.el, W = R.toWorld, cable = el.type === 'cse';
    // Follow the actual line face, including the reversed end of a diameter.
    const sg = el.rot === 180 ? -1 : 1;
    const o = W([el.x, 0, 0]), f = W([el.x + sg, 0, 0]), L = Math.hypot(f[0] - o[0], f[1] - o[1]) || 1;
    const u = [(f[0] - o[0]) / L, (f[1] - o[1]) / L];
    const ends = R.ends.map(v => W(v)), tips = (R.tips || []).map(v => W(v));
    out.push({ R, cable, u, ends, tips, mid: ends[1], c: R.c, kv: R.c.kv, Um: R.c.Um, yard: R.yard.id, bayW: R.F.W });
  }
  return out;
}

/* The towers a line stops at inside the land, its far side joined to nothing: where the line leaves
   each (ends, the arms from the bottom up, circuit by circuit), which way, and its peaks. sides:
   { c1, c2 }, the ends by the circuit of the next tower along they go on to. */
function carriersOf(S, land = S.site.boundary) {
  const out = [];
  for (const R of Object.values(S.items || {})) {
    const J = R.joined;
    if (!J || !(sdist([R.item.x, R.item.y], land) > 0)) continue;
    for (const [from, to, sg] of [['c', 'l', 1], ['l', 'c', -1]]) {
      const on = ['1', '2'].filter(n => J[from + n] && !J[to + n] && (R.term[to + n] || R.term[from + n]));
      if (!on.length || (sg < 0 && !R.term.c1 && !R.term.c2)) continue;
      const u = [Math.cos(R.yaw) * sg, Math.sin(R.yaw) * sg], flat = isFlat(R.P.form), sides = {};
      // (seen from its other side, a tower's left arms are the next one's right, and a flat row runs the other way)
      for (const n of on) { const p = R.term[to + n] || R.term[from + n]; if (sg > 0) sides['c' + n] = p; else if (flat) sides.c1 = p.slice().reverse(); else sides[n === '1' ? 'c2' : 'c1'] = p; }
      const ends = Object.values(sides).flat();
      out.push({ R, tower: true, cable: false, u, ends, sides, on, tips: R.term.ew || [], mid: [R.item.x, R.item.y, ends[0][2]], c: R.c, kv: R.P.kv, Um: classOf(R.P.kv).Um, form: R.P.form, yard: R.item.yard || (S.yards[0] || {}).id || null, bayW: 0 });
    }
  }
  return out;
}

/* The structures past the land (the site's boundary, or its outline before it has one): each takes
   set, the exits it lands, on a row at right angles to the way they leave, u; row and cLat its place
   out along u and across it. */
export function lineRows(S, land) {
  const out = [];
  // (one a line or a cable is run to by hand has its tower where the designer put it, and goes on from there)
  const exits = [...exitsOf(S).filter(E => !E.R.byHand), ...carriersOf(S, land)];
  // Group by side: the same switchyard and much the same heading
  const groups = new Map();
  for (const E of exits) {
    const ang = Math.round(Math.atan2(E.u[1], E.u[0]) * 180 / Math.PI / 5) * 5;
    const key = E.yard + '|' + ((ang + 360) % 360);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(E);
  }
  for (const list of groups.values()) {
    const u = list[0].u, n = [-u[1], u[0]];
    const along = p => p[0] * u[0] + p[1] * u[1], lat = p => p[0] * n[0] + p[1] * n[1];
    // The structures this side takes: pairs of line bays on double circuit towers, the rest alone
    for (const E of list) { E.lat = lat(E.mid); if (!E.tower) E.form = formFor(E.Um, E.cable); }
    list.sort((a, b) => a.lat - b.lat);
    const sets = [];
    for (let i = 0; i < list.length; i++) {
      const A = list[i], B = list[i + 1];
      if (A.tower) sets.push([A]);
      else if (B && !B.tower && !A.cable && !B.cable && !isFlat(A.form) && A.kv === B.kv && Math.abs(B.lat - A.lat - A.bayW) < 0.5) { sets.push([A, B]); i++; }
      else {
        // A single circuit should never have to crowd onto three nearly coincident arm tips.
        A.form = formFor(A.Um, true);
        sets.push([A]);
      }
    }
    // How far out the row stands: clear of the land, a slack span's length past each gantry
    let row = -Infinity;
    for (const set of sets) {
      const E = set[0], D = towerDims(E.form, E.Um), half = (isFlat(E.form) ? D.b0 + 2 : D.b0) * 0.75 + 1;
      const setback = E.form === 'pole' ? 0.75 * D.hb + 2 : half + 6;
      for (const F of set) {
        const t = exitAlong(land, F.mid, u);
        row = Math.max(row, along(F.mid) + Math.max(t + setback, 25 + 0.06 * F.Um));
      }
    }
    for (const set of sets) out.push({ set, u, n, along, lat, row, cLat: (set[0].lat + set[set.length - 1].lat) / 2 });
  }
  return out;
}

export function buildLines(S) {
  S.lines = [];   // (none where no circuit leaves the yard in the open, an indoor substation's)
  if (!S.site || !S.site.boundary) return;
  const land = S.site.boundary;
  const towers = [];
  for (const { set, u, n, along, lat, row, cLat } of lineRows(S, land)) {
    const E = set[0];
    const at = [u[0] * row + n[0] * cLat, u[1] * row + n[1] * cLat, 0];
    const yaw = Math.atan2(u[1], u[0]), W = xf(at, yaw);
    // (past one of the design's own, a dead end of the same make, its circuits that go on)
    const P = resolveParams(DEFS.tower, E.tower ? Object.assign({}, E.R.P, { duty: 'term', dev: 0, cable: 'no', span: 40, back: 0, circ: E.sides.c1 && E.sides.c2 ? '2' : E.sides.c1 ? 'l' : 'r' }) : {
      form: E.form, span: 40, back: 0, cable: E.cable ? 'yes' : 'no', ew: 2,
    }, E.c);
    // In the tower frame, the arms are built from the bottom outwards on either side.
    // Send the gantry positions in that order so the strings pull towards their own phase.
    const approach = {}, own = p => [along(p) - row, lat(p) - cLat, p[2]];
    if (E.tower) for (const k of Object.keys(E.sides)) approach[k] = E.sides[k].map(own);
    else set.forEach((F, j) => {
      const right = set.length === 2 && j === 0;
      F.order = [0, 1, 2].sort((a, b) => (lat(F.ends[a]) - lat(F.ends[b])) * (right ? -1 : 1));
      approach[right ? 'c2' : 'c1'] = F.order.map(k => F.ends[k]).map(own);
    });
    const out = DEFS.tower.build(P, { c: E.c, approach });
    const prims = S.drawingOnly ? out.prims.filter(q => !q.only3d) : out.prims;
    for (const q of place(prims, at, yaw, undefined, LAYER)) S.prims.push(q);
    // Keep the drawing's grid bubbles and dimension chains beyond the outgoing wires.
    const end = W([Math.max(...prims.filter(q => q.k === 'tube' && q.m === 'cond').map(q => q.pts.at(-1)[0])), 0, 0]);
    const T = { end, c1: out.term.c1.map(W), c2: out.term.c2.map(W), ew: out.term.ew.map(W), cab: out.term.cab.map(W), at, set };
    towers.push(T);
    const span = (a, b, F) => { const nb = bundleN(F.Um); for (const q of bundleParts(slackSpan(a, b), nb, F.c.cond / 2, { t0: nb > 1 ? 0 : 1.2, t1: 1.2, every: 12 })) S.prims.push(Object.assign(q, { L: LAYER })); };
    if (E.tower) for (const k of Object.keys(E.sides)) E.sides[k].forEach((p, i) => span(p, T[k][i], E));
    else set.forEach((F, j) => {
      if (F.cable) return cableIn(S, F, T);
      const side = set.length === 2 && j === 0 ? T.c2 : T.c1;
      F.order.forEach((k, i) => span(gantryClamp(S, F, k, side[i]), side[i], F));
    });
    if (!E.cable) {
      // Take the two outside peaks, once per tower. Adjacent gantries already share
      // their inner peak and are bonded across their beams.
      const tips = set.flatMap(F => F.tips).sort((a, b) => lat(a) - lat(b));
      const peaks = T.ew.slice().sort((a, b) => lat(a) - lat(b));
      if (tips.length >= Math.min(2, peaks.length) && (!S.ewNone || (E.tower && E.R.shielded))) peaks.forEach((b, i) => {
        const a = i ? tips[tips.length - 1] : tips[0];
        S.prims.push({ k: 'tube', pts: slackSpan(a, b, true), r: 0.006, m: 'steelw', L: LAYER });
      });
    }
  }
  S.lines = towers;
}

// The gantry string follows the pull of the actual line, not the slope of a short stub.
// Leave the bay terminal fixed under the beam. The jumper drops clear of the beam
// first and rounds smoothly onto that terminal. Where the bay takes a downlead off the clamp
// (R.lead), the clamp has moved with the string: the downlead and its taps hang from it here.
// F: { R, c, Um, ends }, the gantry as laid out; a span run by hand calls this too (conductors.js).
export function gantryClamp(S, F, k, to) {
  const R = F.R, pin = R.toWorld(R.pins[k]), t = R.toWorld(R.term[k].t);
  const d = sub(to, pin);
  d[2] -= 0.1 * Math.hypot(d[0], d[1]);
  const u = norm(d), b = pin.map((v, i) => v + u[i] * R.P.strL);
  const g = new Geo();
  const pinned = pinnedAt(R.P, R.pins[k]);
  const pd = gantryString(g, pin, b, F.c, { ins: R.P.ins, pull: R.P.pull, up: pinned.up, from: R.toWorld(pinned.from) }).pad;
  const lead = R.lead && R.lead[k];
  if (lead && lead.defer) hangLead(S, R, k, R.toBay(b));
  else {
    // (round the one column of a gantry that has one)
    const lt = R.term[k].t, lp = R.toBay(pd), gx = R.el.x, { round, y: gy = 0 } = R.beam || {}, way = round ? roundPole([lt[0] - gx, lt[1] - gy], [lp[0] - gx, lp[1] - gy], round) : null;
    const jumper = Array.from({ length: 13 }, (_, i) => {
      const a = i / 12, p = lerp(t, pd, a), w = way && way.along(a);
      if (w) { const q = R.toWorld([w[0] + gx, w[1] + gy, 0]); p[0] = q[0]; p[1] = q[1]; }
      p[2] = t[2] + (pd[2] - t[2]) * a * a;
      if (R.rise) { const dz = pd[2] - t[2], s = Math.max(0, Math.min(dz, R.rise[k] * Math.hypot(pd[0] - t[0], pd[1] - t[1]))); p[2] = t[2] + s * a + (dz - s) * a * a; }   // (on from the slope of the conductor it carries, conductors.js riseOf)
      return p;
    });
    for (const q of bundleParts(jumper, bundleN(F.Um), F.c.cond / 2, { t0: 0.6, t1: bundleN(F.Um) > 1 ? 0 : 0.8 })) g.add({ ...q, phase: k });
  }
  for (const q of g.p) if (!S.drawingOnly || !q.only3d) S.prims.push(Object.assign(q, { o: R.el.id, L: 'eq' }));
  R.ends[k] = R.toBay(b);
  F.ends[k] = b;
  return b;
}

// A bay's downlead from the clamp b (bay frame) as layout.js would have hung it from there: the
// bend off the clamp (the gantry's), the conductor hanging to its terminal and the plumb taps
// down to the shunt equipment under it (the bay's), and the bay's record of them (conds).
function hangLead(S, R, k, b) {
  const lead = R.lead[k], c = R.c, sf = R.sf, nb = bundleN(c.Um), r = c.cond / 2;
  const L = downleadPath(b, lead.E, { gx: R.el.x, face: R.beam.face, zBot: R.beam.zBot, need: sf.N / 1000 + 0.1, zMin: sf.H / 1000 + 0.1, Um: c.Um, round: R.beam.round, gy: R.beam.y });
  const bendPts = L ? L.bend : [b], hangPts = L ? L.hang.slice().reverse() : hang([lead.E, b], { slack: 0.004, dmax: 1 });
  const eq = new Geo(), cond = new Geo();
  if (L) for (const q of bundleParts(bendPts, nb, r, { t0: 0.6, t1: 0 })) eq.add({ ...q, phase: k });
  const fit = (tubes, a, b, ck) => { if (S.drawingOnly) return; const f = new Geo(); dress(f, tubes, a, b); for (const q of f.p) cond.add({ ...q, phase: k, ck }); };
  const hung = bundleParts(hangPts, nb, r, { t0: 1, t1: L ? 0 : 0.8 }).map(q => cond.add({ ...q, phase: k, ck: 'run' }));
  fit(hung.filter(q => q.k === 'tube'), { as: 'term', ...lead.land }, null, 'run');
  const zAt = x => {
    for (let i = 0; i < hangPts.length - 1; i++) {
      const p = hangPts[i], q = hangPts[i + 1], lo = Math.min(p[0], q[0]), hi = Math.max(p[0], q[0]);
      if (x >= lo - 1e-6 && x <= hi + 1e-6) return hi - lo < 1e-9 ? p[2] : p[2] + (q[2] - p[2]) * (x - p[0]) / (q[0] - p[0]);
    }
    return null;
  };
  const W = R.toWorld, bay = R.bay.id, rec = S.bays.find(v => v.id === bay);
  for (const t of lead.taps) {
    const z = zAt(t[0]);
    if (z == null || z < t[2]) continue;
    const p = [t[0], t[1], z];
    const w = [0.4, 0, (zAt(t[0] + 0.2) ?? z) - (zAt(t[0] - 0.2) ?? z)];
    if (nb > 1) bundleClamp(eq, p, c, false, w);
    else eq.box(p[0], p[1], p[2] - 0.05, 0.12, 0.10, 0.10, 'alu').only2d = true;
    const [tap] = bundleParts([t, p], 1, r);
    cond.add(Object.assign(tap, { phase: k, ck: 'tee', ru: lead.cond && lead.cond.ru }));
    fit([tap], { as: 'term', ...t.land }, nb > 1 ? { as: 'term', on: { h: 0.01, d: 0.01 } } : { as: 'tap', w, R: r }, 'tee');
    if (rec) rec.conds.push({ pts: [t, p].map(W), kind: 'tee', k, local: [t, p], rigid: false, ru: lead.cond && lead.cond.ru });
  }
  const keep = q => !S.drawingOnly || !q.only3d;
  for (const q of place(eq.p.filter(keep), R.F.origin, R.F.yaw, R.el.id, 'eq')) S.prims.push(q);
  for (const q of place(cond.p.filter(keep), R.F.origin, R.F.yaw, bay, 'cond')) S.prims.push(q);
  if (lead.cond) { lead.cond.local = hangPts; lead.cond.pts = hangPts.map(W); }
}

// Slightly more slack in the phases than the earthwires. Limit the sag on long runs
// across irregular plots. Keep both clamp positions exact even on a steep span.
function slackSpan(a, b, shield = false) {
  const pts = hang([a, b], { slack: shield ? 0.0004 : 0.0017, dmax: shield ? 2 : 4, n: 32 });
  pts[pts.length - 1] = b;
  return pts;
}

/* The cable from the sealing end to the transition structure, buried 1.2 m: on out from the bay,
   then across to the riser of its phase. A hidden outline in the plan. */
function cableIn(S, F, T) {
  if (T.cab.length < 3) return;
  const u = F.u, n = [-u[1], u[0]], lat = p => p[0] * n[0] + p[1] * n[1];
  const ends = F.ends.map(p => [p[0], p[1], -1.2]);
  const tw = [0, 1, 2].sort((a, b) => lat(T.cab[a]) - lat(T.cab[b]));
  const r = Math.max(0.025, (70 + 0.12 * F.Um) / 2000);
  F.order.forEach((ph, i) => {
    const a = ends[ph], b = T.cab[tw[i]];
    const L = (b[0] - a[0]) * u[0] + (b[1] - a[1]) * u[1];
    const m = [a[0] + u[0] * Math.max(0, L - 4), a[1] + u[1] * Math.max(0, L - 4), -1.2];
    S.prims.push({ k: 'tube', pts: roundedRun([a, m, b], 1.2), r, m: 'cable', L: LAYER, hid: 1 });
  });
}

/* ---- Where each line goes ----------------------------------------------------------------
   A line or cable bay's end (a gantry or sealing end, el.entry) may say where its circuit comes from, a true bearing: the line
   arrives from that way, so past the first structure it turns toward it. For each bay that says
   so, its route on the plan: from where it leaves the bay, straight out to where the first
   structure stands (the tower row when the lines outside the fence are drawn), then on toward
   its bearing. The checks read these too (a line that turns back over its own yard, two routes
   that cross), and the plan draws them as arrows. A bay with no bearing has no route: it leaves
   straight out, as before the field. */
const D2R_ = Math.PI / 180;
export function bearingVec(d, deg) {
  const mb = ((+deg || 0) + ((d.site && +d.site.north) || 0)) * D2R_;   // model bearing, clockwise from model +y
  return [Math.sin(mb), Math.cos(mb)];
}
export function vecBearing(d, v) {
  const mb = Math.atan2(v[0], v[1]) / D2R_;
  return Math.round(((mb - ((d.site && +d.site.north) || 0)) % 360 + 360) % 360);
}
// Each end where a circuit leaves the site and the way it faces (model), for the Quick Builder
export function exitDirs(S) { return exitsOf(S).map(E => ({ el: E.R.el, bay: E.R.bay, u: E.u })); }
/* Along a line run by hand from a gantry, tower by tower: { R, p }, the last one it comes to (p, where
   the span to it starts); null where no tower is on it, false where it ends on something else. */
function lastTower(S, id) {
  const spans = Object.values(S.wires || {}).filter(w => (w.P.kind === 'line' || w.P.kind === 'cond') && w.ends[0] && w.ends[1]);
  const arm = e => S.items[e.o] && S.items[e.o].item.type === 'tower' && /^[cl]\d$/.test(e.t) ? e.o + ':' + e.t[1] : null;
  let on = w => w.ends.findIndex(e => e.o === id && e.t === 'end'), last = null;
  for (const seen = new Set(); ;) {
    const w = spans.find(q => !seen.has(q) && on(q) >= 0);
    if (!w) return last;
    seen.add(w);
    const i = on(w), far = w.ends[1 - i], k = arm(far);
    if (!k) return last && false;
    last = { R: S.items[far.o], p: w.ends[i].p };
    on = q => q.ends.findIndex(e => arm(e) === k);
  }
}
export function lineRoutes(S, d) {
  const out = [];
  if (!S.site || !S.site.boundary) return out;
  const land = S.site.boundary, seen = new Set(), on = carriersOf(S);
  for (const E of exitsOf(S)) {
    const bay = E.R.bay, el = E.R.el;
    if (!bay || el.entry == null || seen.has(el.id)) continue;
    seen.add(el.id);
    // (run by hand over towers, it leaves from the last of them: past the land, it turns there)
    const last = E.R.byHand && !E.cable ? lastTower(S, el.id) : null, C = last && on.find(q => q.R === last.R);
    if (last === false) continue;
    const at = last && [last.R.item.x, last.R.item.y], there = last && !C && sdist(at, land) <= 0;
    let a = [E.mid[0], E.mid[1]], u = E.u;
    if (C) { a = at; u = C.u; }
    else if (there) { const L = Math.hypot(at[0] - last.p[0], at[1] - last.p[1]); if (L > 1) { a = [last.p[0], last.p[1]]; u = [(at[0] - a[0]) / L, (at[1] - a[1]) / L]; } }
    let t = exitAlong(land, a, u) + 6;
    t = Math.max(t, 25 + 0.06 * E.Um);
    const T = (S.lines || []).find(L => L.set.some(F => F.R === (C ? C.R : E.R)));
    const turn = there ? at : T ? [T.at[0], T.at[1]] : [a[0] + u[0] * t, a[1] + u[1] * t];
    const v = bearingVec(d, el.entry), L2 = 30 + 0.05 * E.Um;
    const end = [turn[0] + v[0] * L2, turn[1] + v[1] * L2];
    const dev = Math.round(Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) / D2R_);
    const two = bay.eq.filter(e => e.entry != null && (e.type === 'gantry' || e.type === 'cse')).length > 1;
    out.push({ o: bay.id, el: el.id, yard: E.yard, name: bay.name + (two ? ' ' + (el.desig || '') : ''), cable: E.cable, bearing: el.entry, dev, u, v, pts: [a, turn, end], Um: E.Um, ...(there ? { there: true } : C ? { via: C.R.item.id } : {}) });
  }
  /* Lines that leave the same way and turn the same way are staggered, the way their towers would
     be: the one nearest the side they turn to turns first, each next one a line spacing further
     out, so one route never runs across another's */
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1], groups = new Map();
  for (const r of out) {
    if (r.there || r.dev < 10 || r.dev > 170) continue;   // (one past a tower of the design's own stays there)
    const k = Math.round(Math.atan2(r.u[1], r.u[0]) / D2R_ / 5) + ':' + Math.round(r.bearing / 5);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    g.sort((p, q) => dot(q.pts[0], q.v) - dot(p.pts[0], p.v));
    const gap = Math.max(6, 0.05 * Math.max(...g.map(r => r.Um))), L2 = 30 + 0.05 * Math.max(...g.map(r => r.Um));
    let last = -Infinity;
    for (const r of g) {
      const [a, turn0] = r.pts, u = r.u;
      const at = Math.max(dot(turn0, u), last + gap);
      last = at;
      const turn = [a[0] + u[0] * (at - dot(a, u)), a[1] + u[1] * (at - dot(a, u))];
      r.pts = [a, turn, [turn[0] + r.v[0] * L2, turn[1] + r.v[1] * L2]];
    }
  }
  return out;
}
