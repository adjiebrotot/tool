/* The Quick Builder's fitted plan: a design the generator made, laid out, and cut down to the few
   shapes the start dialog's sketch draws (preview.js fittedSketch): the land, the fence, the
   roads and trenches, each piece of equipment as its outline box, the conductors and busbars,
   the transformers' bunds and tanks, the buildings and the masts. Made in the Quick Builder's
   worker (qbworker.js), off the page's thread, and sent back as plain numbers.

   The drawing is turned so the main busbar runs across the sketch whichever way the yard went
   into the plot: the land and the north arrow turn round it instead, so turning the plot in the
   dialog keeps the switchyard still on screen. x runs right and y down, in metres. Each shape
   carries the part of the form it stands for (k, as preview.js PART), to be picked out with the
   field in focus. */

import { normalise } from '../model.js';
import { isTx } from '../windings.js';
import { layout } from '../layout.js';
import { project, bboxOf } from '../project.js';
import { landOf, fenceOf } from '../plot.js';
import { isSecurity } from '../perimeter.js';
import { generate, lastFit, lastTrial } from '../generator.js';

// The worker and its main-thread fallback show the same trial. A sketch
// failure must never prevent a validated design from loading.
export function fitPreview(o) {
  let foot = null;
  const sketch = (d, S) => {
    try { foot = footprint(d, S); } catch (err) { console.error(err); }
  };
  const d = generate(o, sketch);
  if (!d && lastTrial) sketch(lastTrial);
  const fit = lastFit ? JSON.parse(JSON.stringify(lastFit)) : null;
  return { ok: !!d, d, fit, foot };
}

const D2R = Math.PI / 180;
const r2 = v => Math.round(v * 100) / 100;
// A run of points with the ones that bend it less than 5 cm left out (a span's sag, seen from above)
function thin(pts, tol = 0.05) {
  if (pts.length <= 2) return pts;
  const a = pts[0], b = pts[pts.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  let far = -1, dmax = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], dd = L > 1e-9 ? Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / L : Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (dd > dmax) { dmax = dd; far = i; }
  }
  if (dmax <= tol) return [a, b];
  return [...thin(pts.slice(0, far + 1), tol).slice(0, -1), ...thin(pts.slice(far), tol)];
}
const lenOf = pts => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
const areaOf = pts => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); };

// What a piece of yard equipment is on the form: its switchgear field, the kind of bay it is in
const EL_K = { ds: 'ds', es: 'ds', cb: 'cb', cbdt: 'cb', hyb: 'cb' };
const BAY_K = { line: 'line', cable: 'cable', tx: 'tx', spare: 'spare' };

export function footprint(d, checked) {
  const dn = checked ? d : normalise(d);
  const S = checked || layout(dn, { drawingOnly: true, includeSite: false });
  const shapes = project(checked ? S.prims.slice(0, S.plantCount) : S.prims, { mode: 'plan' });
  const hv = dn.yards.reduce((a, y) => (!a || +y.kv > +a.kv ? y : a), null);
  const rot = hv ? +hv.rot || 0 : 0, c = Math.cos(rot * D2R), s = Math.sin(rot * D2R);
  // The site turned back by the main yard's turn, y flipped for the screen
  const V = p => [r2(p[0] * c + p[1] * s), r2(p[0] * s - p[1] * c)];
  const boxPts = b => [V([b.x0, b.y0]), V([b.x1, b.y0]), V([b.x1, b.y1]), V([b.x0, b.y1])];
  const out = [];
  const add = (t, p, cls, k) => out.push({ t, p, c: cls, k: k || '' });

  const byOwner = new Map();
  for (const sh of shapes) { let a = byOwner.get(sh.o); if (!a) byOwner.set(sh.o, a = []); a.push(sh); }
  const lvYards = new Set(dn.yards.filter(y => y !== hv).map(y => y.id));
  const bayK = (bay, yardId) => [lvYards.has(yardId) ? (bay && bay.kind === 'feeder' ? 'feeder' : 'lv') : '', bay ? BAY_K[bay.kind] || '' : ''].filter(Boolean).join(' ');
  const bayOf = new Map(S.bays.map(b => [b.id, b]));

  // Underneath: the roads, the trenches' centre lines, the future bays' strips
  const roads = [], trenches = [], under = [], plant = [], conds = [], buses = [], cables = [], busY = new Map();
  for (const [o, list] of byOwner) {
    const I = S.items[o];
    if (I) {
      const it = I.item, type = it.type;
      if (isSecurity(it)) continue;   // (the fence is drawn as one line, below)
      if (type === 'road') { for (const sh of list) if (sh.cls === 'rsf' && sh.t === 'poly') roads.push(['pg', sh.pts.map(V), 'pv-road', 'road']); continue; }
      if (type === 'trench' || type === 'duct') {
        const L = +I.P.L || 0, a = I.yaw, u = [Math.cos(a) * L / 2, Math.sin(a) * L / 2];
        trenches.push(['pl', [V([it.x - u[0], it.y - u[1]]), V([it.x + u[0], it.y + u[1]])], 'pv-trench', 'trench']);
        continue;
      }
      const solid = list.filter(sh => sh.cls !== 'cable' && sh.cls !== 'trench');
      if (!solid.length) continue;
      if (type === 'mast') { const b = bboxOf(solid); plant.push(['c', V([(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]), 'pv-mast', 'mast', Math.max(0.9, (b.x1 - b.x0) / 2)]); continue; }
      if (type === 'bld') { plant.push(['pg', boxPts(bboxOf(solid)), 'pv-bld', 'bld']); continue; }
      if (isTx(type) || type === 'pst') {
        // The bund, the largest slab under it; the tank, the largest body on it
        const big = cls => list.filter(sh => sh.cls === cls && sh.t === 'poly').sort((p, q) => areaOf(q.pts) - areaOf(p.pts))[0];
        const bund = big('conc'), tank = big('eq');
        under.push(['pg', boxPts(bboxOf(bund ? [bund] : solid)), 'pv-bund', 'tx']);
        if (tank) plant.push(['pg', boxPts(bboxOf([tank])), 'pv-tank', 'tx']);
        const pair = I.out && I.out.twoTanks && tank && list.find(sh => sh !== tank && sh.cls === 'eq' && sh.t === 'poly' && areaOf(sh.pts) > 0.95 * areaOf(tank.pts));
        if (pair) plant.push(['pg', boxPts(bboxOf([pair])), 'pv-tank', 'tx']);
        for (const sh of list) if (sh.cls === 'cable' && sh.t === 'line') cables.push(['pl', thin(sh.pts).map(V), 'pv-cable', 'hvc']);
        continue;
      }
      plant.push(['pg', boxPts(bboxOf(solid)), type === 'kiosk' ? 'pv-eqd' : 'pv-eq', type === 'kiosk' ? '' : 'tx']);
      continue;
    }
    const E = S.els[o];
    if (E) {
      const solid = list.filter(sh => sh.cls !== 'conc' && sh.cls !== 'stone' && sh.cls !== 'cable');
      if (solid.length) plant.push(['pg', boxPts(bboxOf(solid)), EL_K[E.el.type] === 'cb' ? 'pv-eqd' : 'pv-eq', [EL_K[E.el.type] || '', bayK(E.bay, E.yard && E.yard.id)].filter(Boolean).join(' ')]);
      continue;
    }
    if (S.buses[o]) continue;
    const bay = bayOf.get(o);
    const k = bay ? bayK(bay.bay, bay.yardId) : '';
    for (const sh of list) {
      if (sh.t !== 'line' || (sh.cls !== 'cond' && sh.cls !== 'cable')) continue;
      const pts = thin(sh.pts);
      if (lenOf(pts) < 0.1) continue;   // a dropper, seen end on
      if (sh.cls === 'cond') conds.push(['pl', pts.map(V), 'pv-c', k]);
      else cables.push(['pl', pts.map(V), 'pv-cable', bay && lvYards.has(bay.yardId) ? 'lvc' : 'hvc']);
    }
  }
  // The busbars, a phase each, strung or tubular, from the layout's own runs
  for (const B of Object.values(S.buses)) for (const ph of B.phases || []) {
    if (!ph || ph.length < 2) continue;
    const a = V(ph[0]), b = V(ph[ph.length - 1]);
    buses.push(['pl', [a, b], 'pv-bus', lvYards.has(B.yardId) ? 'lv' : 'bus']);
    let ys = busY.get(B.yardId); if (!ys) busY.set(B.yardId, ys = []); ys.push(a[1], b[1]);
  }
  for (const b of S.bays) if (b.bay.kind === 'spare' && b.strip) under.push(['pg', b.strip.map(V), 'pv-spare', bayK(b.bay, b.yardId)]);
  // An indoor substation's hall and switchroom
  for (const yi of S.yards) if (yi.house) plant.push(['pg', yi.house.map(V), 'pv-bld', 'bld']);
  for (const [t, p, cls, k, r] of [...roads, ...trenches, ...under, ...plant, ...cables, ...conds, ...buses]) {
    if (t === 'c') out.push({ t, p, r: r2(r), c: cls, k });
    else add(t, p, cls, k);
  }

  // The yards' voltages, for the labels beside the sketch: at each yard's busbar
  const rows = dn.yards.map(y => {
    const ys = busY.get(y.id), at = ys ? (Math.min(...ys) + Math.max(...ys)) / 2 : V([y.x, y.y])[1];
    return { y: r2(at), s: y.kv + ' kV', k: y === hv ? 'bus' : 'lv' };
  });
  const site = dn.site, north = (+site.north || 0) * D2R, nv = [Math.sin(north), Math.cos(north)];
  return {
    land: landOf(site).map(V),
    fence: fenceOf(site).pg.map(V),
    north: [r2(nv[0] * c + nv[1] * s), r2(nv[0] * s - nv[1] * c)],
    W: r2(+site.W || 0), D: r2(+site.D || 0),
    shapes: out, rows,
  };
}
