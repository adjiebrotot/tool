/* The busduct between a gas-insulated panel and the gas-to-air bushings it feeds (indoor.js calls
   this; the bushings are parts/gas-air-bushing.js, the pieces of duct parts/gas-duct.js).

   The panel's circuit goes up from the end of its bay, over the switchgear, out through the wall by a
   sealed plate over the door's head and on to the set, square at every turn, clear of buildings and
   plant, on portals no further apart than SPAN. A road may be crossed: a portal stands either side of
   it. Two circuits whose ways cannot be kept apart run at two levels. Where nothing is free the duct
   is drawn straight there and rules.js says so.

   Everything is worked out in the hall's frame: u along the line-up, s across it (front s < 0), z up. */

import { portal, portalHalf, setDown, wallSeal, run, joint, cover, pipe, bond, exitZ, levels, go, liveR, BELLOWS } from './parts/gas-duct.js';
import { Detail } from './parts/detail.js';
import { steel, rhs } from './parts/shapes.js';
import { classOf, clearanceN } from './classes.js';
import { gearOf, isIndoor, lineup } from './indoor.js';

const SPAN = 6.5, FAR = 12;             // a support every 6.5 m, at most 12 (parts/gas-duct.js says why)
const UP = [0, 0, 1];
const area = (p, x0, y0, x1, y1) => p.x0 < x1 - 1e-6 && p.x1 > x0 + 1e-6 && p.y0 < y1 - 1e-6 && p.y1 > y0 + 1e-6;
const grow = (b, m) => ({ ...b, x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m });
const boxOf = pts => ({ x0: Math.min(...pts.map(p => p[0])), y0: Math.min(...pts.map(p => p[1])), x1: Math.max(...pts.map(p => p[0])), y1: Math.max(...pts.map(p => p[1])) });

// The set of bushings a bay feeds through a duct, with its place in the layout, or null
export const gabOf = (S, bay) => { const R = bay && bay.feeds && S.items[bay.feeds.item]; return R && R.item.type === 'gab' && R.out.duct ? R : null; };

/* Whether a switchyard's bays can end in gas-to-air bushings: the panels of a gas-insulated line-up of a
   high voltage (IEC 62271-203). Switchgear to 40.5 kV (IEC 62271-200) takes cables only, and an outdoor
   bay ends in conductors of its own. */
export const takesBushings = y => !!y && isIndoor(y) && gearOf(y) === 'gis' && (y.Um || classOf(y.kv).Um) > 40.5;
export const NO_BUSHINGS = 'Gas-to-air bushings go on the panels of GIS over 40.5 kV.';

/* What stands on the site, as boxes in the hall's frame: solid (no duct over it), and ground no support may
   stand on (roads, trenches) */
const FLAT = ['road', 'trench', 'duct'], LINE = ['fence', 'gate', 'barrier'];
function sitting(S, inv, own) {
  const solid = [], ground = [];
  for (const R of Object.values(S.items)) {
    const t = R.item.type, P = R.P;
    if (LINE.includes(t) || R.item.id === own) continue;
    const f = R.out.stand || R.out.foot || (P.L > 0 && (P.W || P.T) > 0 ? { x: P.L / 2, y: (P.W || P.T) / 2 } : { x: 0.6, y: 0.6 });
    const b = { ...boxOf([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, e]) => inv(R.toWorld([(f.at ? f.at[0] : 0) + a * f.x, (f.at ? f.at[1] : 0) + e * f.y, 0])))), id: R.item.id, type: t };
    (FLAT.includes(t) ? ground : solid).push(b);
  }
  return { solid, ground };
}

/* The other panels' cables, buried out of the hall: a line's straight out under the front wall, a
   transformer's by the back (indoor.js) */
function cablesOf(S, G, not) {
  const o = G.outer;
  return G.panels.filter(p => !p.part && !not.includes(p) && p.bay.eq.some(e => e.type === 'cse')).map(p => {
    const back = p.bay.feeds && S.items[p.bay.feeds.item], h = { x0: p.uc - 0.4, x1: p.uc + 0.4, type: 'cable' };
    return back ? { ...h, y0: o.s1, y1: o.s1 + 1.5 } : { ...h, y0: o.s0 - 400, y1: o.s0 };
  });
}

// The switchboard whose hall a place of the plan is in, null out of doors (S: the layout)
export const hallAt = (S, d, m) => { const v = S && S.yards.find(q => q.indoor && q.house && inside(m, q.house)); return (v && d.yards.find(q => q.id === v.id)) || null; };
/* A set put down on open ground is for the nearest GIS that takes one, its duct end towards that hall:
   { yard, rot }, null where there is none. */
export function facing(d, x, y) {
  let best = null;
  for (const v of d.yards) {
    if (!takesBushings(v)) continue;
    const r = (v.rot || 0) * Math.PI / 180, dx = x - v.x, dy = y - v.y, u = dx * Math.cos(r) + dy * Math.sin(r), s = dy * Math.cos(r) - dx * Math.sin(r), o = lineup(d, v).outer;
    const L = Math.hypot(Math.max(o.u0 - u, 0, u - o.u1), Math.max(o.s0 - s, 0, s - o.s1)), side = s < (o.s0 + o.s1) / 2 ? -1 : 1;
    if (!best || L < best.L) best = { L, yard: v, rot: (((v.rot || 0) - 90 * side) % 360 + 360) % 360 };
  }
  return best;
}
/* Where a new set of bushings stands for a panel: in front of the hall on the panel's own line, or as
   near it as its foundations, its live ends and its duct have room; behind the hall where the front has
   none. it: the set (rated already, on the panel already); lay: layout.js layout. Gives { x, y, rot }. */
export function spotFor(d, yard, bay, it, lay) {
  const was = [it.x, it.y, it.rot], rad = (yard.rot || 0) * Math.PI / 180, co = Math.cos(rad), si = Math.sin(rad);
  const out = p => [yard.x + p[0] * co - p[1] * si, yard.y + p[0] * si + p[1] * co], inv = p => { const x = p[0] - yard.x, y = p[1] - yard.y; return [x * co + y * si, -x * si + y * co, p[2] || 0]; };
  const put = v => { const p = out([v.u, v.s]); it.x = Math.round(p[0] * 100) / 100; it.y = Math.round(p[1] * 100) / 100; it.rot = (((yard.rot || 0) - 90 * v.side) % 360 + 360) % 360; };
  const S = lay(d), R = S.items[it.id], yi = S.yards.find(y => y.id === yard.id), G = yi && yi.indoor, p = G && G.panels.find(q => q.bay.id === bay.id && !q.part);
  if (!R || !p || !R.out.duct) { [it.x, it.y, it.rot] = was; return null; }
  const o = G.outer, f = R.out.foot, T = R.out.term.hv, c = classOf(R.P.hv), N = clearanceN(c.Um, c.LI, c.SI), hw = liveR(c.Um, R.P.gas);
  const tx = Math.max(...T.map(q => -q[0])), ty = Math.max(...T.map(q => Math.abs(q[1]))) + hw, pe = N.pe / 1000, pp = N.pp / 1000;
  const { solid, ground } = sitting(S, inv, it.id), cabs = cablesOf(S, G, [p]), live = [];
  for (const Q of Object.values(S.items)) if (Q.item.type === 'gab' && Q !== R) live.push(boxOf(Q.term.hv.map(inv)));
  for (const b of S.bays) if (!b.indoor && b.strip) solid.push(boxOf(b.strip.map(inv)));
  for (const y of S.yards) if (y.house && y !== yi) solid.push(boxOf(y.house.map(inv)));
  const site = S.site && S.site.fence ? S.site.fence.map(inv) : null, hall = { x0: o.u0, y0: o.s0, x1: o.u1, y1: o.s1 };
  const list = [];
  for (const side of [-1, 1]) for (let i = 0; i <= 24; i++) for (let k = -16; k <= 16; k++) {
    // (from the wall: room to walk past, and for the duct to come down; along it: half metres off the panel's line)
    const dist = f.x + 3 + i, u = p.uc + k * 0.75, s = (side < 0 ? o.s0 : o.s1) + side * dist;
    const foot = { x0: u - f.y, x1: u + f.y, y0: s - f.x, y1: s + f.x }, sT = s + side * tx;
    const top = { x0: u - ty, x1: u + ty, y0: Math.min(s, sT) - hw, y1: Math.max(s, sT) + hw };
    const hit = (L, b) => L.some(q => area(q, b.x0, b.y0, b.x1, b.y1));
    if (hit([...solid, hall], grow(foot, 1)) || hit([...solid.filter(q => q.type !== 'gab'), hall], grow(top, pe)) || hit([...ground, ...cabs], grow(foot, 0.3)) || hit(live, grow(top, pp + 0.3))) continue;
    if (site && [[foot.x0, foot.y0], [foot.x1, foot.y0], [foot.x1, foot.y1], [foot.x0, foot.y1]].some(q => !inside(q, site) || toArea2(q, site) < 2)) continue;
    list.push({ side, u, s, cost: i + (k ? 5 + Math.abs(k) * 0.75 * 1.5 : 0) + (side > 0 ? 12 : 0) });
  }
  list.sort((a, b) => a.cost - b.cost);
  // The first of them its duct reaches cleanly, and no other's worse for it
  const others = S.yards.filter(y => y.house && y !== yi).map(y => y.house);
  const bad = () => {
    const a = it.rot * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), Q = { ...R, toWorld: q => [it.x + q[0] * ca - q[1] * sa, it.y + q[0] * sa + q[1] * ca, q[2]] };
    return [...planDucts({ ...S, items: { ...S.items, [it.id]: Q } }, yard, G, inv, G.doors, others).values()].reduce((n, v) => n + (v.blocked ? 100 : 0) + v.miss * 10 + (v.roads.length ? 5 : 0), 0);
  };
  let best = null;
  for (let i = 0, n = 0; i < list.length && n < 24; i += Math.max(1, Math.floor(n / 6)), n++) {
    put(list[i]);
    const v = bad();
    if (!best || v < best.v) best = { v, at: [it.x, it.y, it.rot] };
    if (!v) break;
  }
  if (!best) { [it.x, it.y, it.rot] = was; return null; }
  [it.x, it.y, it.rot] = best.at;
  return { x: it.x, y: it.y, rot: it.rot };
}
const toArea2 = (p, pg) => Math.min(...pg.map((q, i) => toSeg(p, q.slice(0, 2), pg[(i + 1) % pg.length].slice(0, 2))));

/* The shortest way from the wall to the set, square at every turn. from: the first point a turn may stand
   at, dir the way out of the wall; to: the last, back: the bearing the duct arrives on. Legs no shorter
   than lmin; a turn costs as much as 2 m, a road under the duct a little more than open ground. */
function wayTo(from, dir, to, back, stop, ground, lmin) {
  const near = grow(boxOf([from, to]), 12), S = stop.filter(b => area(b, near.x0, near.y0, near.x1, near.y1)), roads = ground.filter(b => b.type === 'road');
  const lines = (i, a, b) => [...new Set([from[i], to[i], ...S.flatMap(q => [q[a] - 0.001, q[b] + 0.001])].map(v => Math.round(v * 1e4) / 1e4))].filter(v => v >= near[a] && v <= near[b]).sort((p, q) => p - q);
  const X = lines(0, 'x0', 'x1'), Y = lines(1, 'y0', 'y1'), nx = X.length, ny = Y.length;
  if (nx * ny > 6000) return null;
  const at = (L, v) => L.findIndex(q => Math.abs(q - v) < 1e-3), A = [at(X, from[0]), at(Y, from[1])], B = [at(X, to[0]), at(Y, to[1])];
  // What an elementary piece of the grid costs, by its middle: none where something stands
  const hit = (L, x, y) => L.some(b => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1);
  const memo = new Map(), cost = (i, j, h) => {
    const k = (i * ny + j) * 2 + h;
    if (memo.has(k)) return memo.get(k);
    const x = h ? (X[i] + X[i + 1]) / 2 : X[i], y = h ? Y[j] : (Y[j] + Y[j + 1]) / 2, L = h ? X[i + 1] - X[i] : Y[j + 1] - Y[j];
    const v = hit(S, x, y) ? Infinity : L * (hit(roads, x, y) ? 1.4 : 1);
    memo.set(k, v);
    return v;
  };
  const best = new Map(), prev = new Map(), open = [], key = (i, j, h) => (i * ny + j) * 2 + h;
  const push = (i, j, h, v, from) => { const k = key(i, j, h); if (v < (best.get(k) ?? Infinity) - 1e-9) { best.set(k, v); prev.set(k, from); open.push([v, i, j, h]); } };
  // Legs from a point: every point further on it that nothing keeps it from
  const legs = (i, j, h, sg, v0, k0, least) => {
    let v = v0;
    for (let a = h ? i : j, n = h ? nx : ny; (sg > 0 ? a + 1 < n : a > 0); a += sg) {
      v += h ? cost(sg > 0 ? a : a - 1, j, 1) : cost(i, sg > 0 ? a : a - 1, 0);
      if (!isFinite(v)) return;
      const L = h ? Math.abs(X[a + sg] - X[i]) : Math.abs(Y[a + sg] - Y[j]);
      if (L >= least) push(h ? a + sg : i, h ? j : a + sg, h ? 1 : 0, v + 2, k0);
    }
  };
  const h0 = Math.abs(dir[0]) > 0.5 ? 1 : 0;
  push(A[0], A[1], h0, 0, null);
  legs(A[0], A[1], h0, h0 ? dir[0] : dir[1], 0, null, 0);
  let end = null;
  while (open.length) {
    let m = 0;
    for (let q = 1; q < open.length; q++) if (open[q][0] < open[m][0]) m = q;
    const [v, i, j, h] = open.splice(m, 1)[0], k = key(i, j, h);
    if (v > best.get(k) + 1e-9) continue;
    if (i === B[0] && j === B[1]) {
      // (it may turn on to the last leg, never back on itself)
      const p = prev.get(k), q = p == null ? from : [X[p[0]], Y[p[1]]], u = p == null && Math.hypot(to[0] - q[0], to[1] - q[1]) < 1e-3 ? dir : [to[0] - q[0], to[1] - q[1]], L = Math.hypot(u[0], u[1]);
      if ((u[0] * back[0] + u[1] * back[1]) / L < 0.75) { end = [i, j, h]; break; }
    }
    for (const sg of [-1, 1]) legs(i, j, h ? 0 : 1, sg, v, [i, j, h], lmin);
  }
  if (!end) return null;
  const pts = [];
  for (let q = end; q; q = prev.get(key(...q))) pts.unshift([X[q[0]], Y[q[1]]]);
  return { pts: [from, ...pts], cost: best.get(key(...end)) };
}

// Points said twice, and those on a straight line between their neighbours, taken out
const tidy = pts => pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-3)
  .filter((p, i, l) => !i || i === l.length - 1 || Math.abs((p[0] - l[i - 1][0]) * (l[i + 1][1] - p[1]) - (p[1] - l[i - 1][1]) * (l[i + 1][0] - p[0])) > 1e-4);
const legRect = (a, b, h) => grow(boxOf([a, b]), h);

/* The ducts of a hall, planned together before its panels are built: bay id to
     { R, D, zs (at the wall), side (-1 the front wall, 1 the back), path (hall frame, plan), paths (each
       enclosure's corners), posts [{ at, u, zs }], z (the heights it runs at), style,
       blocked (no way kept clear), far (its longest reach between supports), roads (ids it passes over) } */
export function planDucts(S, yard, G, inv, doors, others = []) {
  const list = G.hv ? yard.bays.map(bay => ({ bay, p: G.panels.find(p => p.bay === bay && !p.part), R: gabOf(S, bay) })).filter(v => v.p && v.R) : [];
  const seen = new Set(), todo = list.filter(v => !seen.has(v.R.item.id) && seen.add(v.R.item.id));
  if (!todo.length) return new Map();
  const { solid, ground } = sitting(S, inv), o = G.outer;
  ground.push(...cablesOf(S, G, list.map(v => v.p)));
  const halls = [{ x0: o.u0, y0: o.s0, x1: o.u1, y1: o.s1, hall: true }];
  for (const pts of others) halls.push(boxOf(pts.map(p => inv([p[0], p[1], 0]))));
  const inDoor = doors.front.filter(q => q.type === 'door').map(q => ({ x0: q.a - 0.2, x1: q.b + 0.2, y0: o.s0 - 3, y1: o.s0 })).concat(doors.back.filter(q => q.type === 'door').map(q => ({ x0: q.a - 0.2, x1: q.b + 0.2, y0: o.s1, y1: o.s1 + 3 })));
  for (const v of todo) {
    const { duct: K } = v.R.out, D = K.D, A = inv(v.R.toWorld([K.x, 0, 0])), Q = inv(v.R.toWorld([K.x + 1, 0, 0])), e2 = 2 * D.e + 0.05;
    const a = [Q[0] - A[0], Q[1] - A[1]], zi = K.zs[0], want = v.R.P.ductZ + D.R, lo = exitZ(D, G.H), hi = Math.max(lo, G.F + G.room - 1.1 - D.R - (D.n - 1) * D.f);
    // The run at the height asked for, or the set's own where they are nearly one; out of the wall as near it as the hall lets it
    const zr = Math.abs(zi - want) < e2 ? zi : want, near = Math.max(lo, Math.min(hi, zr)), zx = Math.abs(near - zr) < 1e-3 ? zr : Math.abs(near - zr) >= e2 ? near : zr > hi ? Math.max(lo, zr - e2) : Math.min(hi, zr + e2);
    Object.assign(v, { D, A: A.slice(0, 2), a, zi, zr, zx, fs: D.n > 1 ? D.e + 0.085 + D.R : 0, half: portalHalf(D, K.zs, v.R.P.supStyle) + (v.R.P.supStyle === 'lattice' ? 0.25 : 0.16) });
  }
  // How wide a duct's own way is: its shell, and its portals' posts where these rise past the lowest enclosure
  const wide = v => (v.D.n > 1 ? v.half + 0.05 : v.D.R);
  const route = (v, zr, laid) => {
    const { D, A, a } = v, m = D.R + 0.4, stairs = z => (Math.abs(z - zr) < 1e-3 ? 0 : (D.n - 1) * v.fs + 2 * D.e + 0.1);
    const mine = laid.filter(q => Math.abs(q.zr - zr) < 2 * D.R + (D.n - 1) * D.f);
    const stop = [...solid.filter(b => b.id !== v.R.item.id).map(b => grow(b, m)), ...halls.map(b => grow(b, b.hall ? D.e + 0.35 : m)), ...mine.flatMap(q => q.rects.map(b => grow(b, Math.max(wide(v) + 0.1, D.R + 0.15)))), ...laid.flatMap(q => q.feet.map(b => grow(b, D.R + 0.1)))];
    const own = solid.find(b => b.id === v.R.item.id), set = own && grow(own, D.R + 0.15);
    let best = null;
    for (const side of [-1, 1]) {
      const wall = [v.p.uc, side < 0 ? o.s0 : o.s1], up = stairs(v.zx), dir = [0, side];
      const add = (pts, cost) => { if (!best || cost < best.cost) best = { side, wall, pts: tidy([wall, ...pts, A]), cost }; };
      // Straight across to a set that faces the panel
      const facing = Math.abs(A[0] - wall[0]) < 0.02 && a[1] * side < -0.999 && (A[1] - wall[1]) * side > 0.3 + up + stairs(v.zi);
      if (facing && !stop.some(b => !b.hall && area(b, wall[0] - 0.01, Math.min(wall[1], A[1]), wall[0] + 0.01, Math.max(wall[1], A[1])))) { add([], Math.abs(A[1] - wall[1])); continue; }
      const L0 = D.e + 0.45 + up, from = [wall[0], wall[1] + side * L0], inSet = q => set && q[0] > set.x0 && q[0] < set.x1 && q[1] > set.y0 && q[1] < set.y1;
      let L1 = Math.max(D.e + 0.35, D.R + 0.4) + stairs(v.zi), B;
      do { B = [A[0] + a[0] * L1, A[1] + a[1] * L1]; L1 += 0.2; } while (inSet(B) && L1 < 12);
      const w = wayTo(from, dir, B, a, set ? [...stop, set] : stop, ground, 2 * D.e + 0.1);
      if (w) add([...w.pts, B], w.cost + L0 + L1);
    }
    return best;
  };
  // Every circuit laid in turn, in the order that gives the shortest ways with none in another's
  const layAll = order => {
    const laid = [];
    let cost = 0;
    for (const v of order) {
      let w = route(v, v.zr, laid), zr = v.zr;
      for (let n = 1; !w && laid.length && n <= 2; n++) { zr = v.zr + n * Math.max(2 * v.D.e + 0.05, (v.D.n - 1) * v.D.f + 2 * v.D.R + 0.6); w = route(v, zr, laid); if (w) cost += 15; }
      const blocked = !w;
      if (blocked) {
        const side = Math.abs(v.A[1] - o.s0) < Math.abs(v.A[1] - o.s1) ? -1 : 1, wall = [v.p.uc, side < 0 ? o.s0 : o.s1], y = v.A[1] + v.a[1] * (v.D.e + 0.5);
        zr = v.zr; cost += 1000;
        w = { side, wall, cost: 0, pts: tidy([wall, [wall[0], y], [v.A[0] + v.a[0] * (v.D.e + 0.5), y], v.A]) };
      }
      const rects = w.pts.slice(1).map((q, i) => legRect(w.pts[i], q, wide(v)));
      const plan = { ...v, ...w, zr, blocked, rects, feet: [] };
      stand(plan, laid, { solid, ground, inDoor, o });
      cost += w.cost + plan.miss * 5;
      laid.push(plan);
    }
    return { laid, cost };
  };
  const orders = [todo, todo.slice().reverse()];
  if (todo.length > 2) { const d = v => Math.abs(v.A[0] - v.p.uc) + Math.abs(v.A[1] - o.s0); orders.push(todo.slice().sort((a, b) => d(a) - d(b)), todo.slice().sort((a, b) => d(b) - d(a))); }
  let got = null;
  for (const q of todo.length > 1 ? orders : [todo]) { const r = layAll(q); if (!got || r.cost < got.cost - 1e-6) got = r; }
  const roads = ground.filter(b => b.type === 'road');
  return new Map(got.laid.map(v => {
    v.zs = levels(v.D, v.zx);
    v.paths = v.zs.map((_, i) => line3(v, i));
    v.style = v.R.P.supStyle;
    v.roads = roads.filter(b => v.rects.some(q => area(b, q.x0, q.y0, q.x1, q.y1))).map(b => b.id);
    v.over = v.roads.length ? v.zr - v.D.R : null;
    return [v.bay.id, v];
  }));
}

/* What a panel's section shows of its duct: the whole way to a set straight ahead of it, else as far as the
   first turn. Panels that show the same share one section (indoor.js). */
export const ductSig = v => (v.pts.length > 2 || v.blocked ? 'duct' : ['duct', Math.hypot(v.pts[1][0] - v.pts[0][0], v.pts[1][1] - v.pts[0][1]).toFixed(2), JSON.stringify(v.R.P)].join(' '));

/* One enclosure's corners in space, from the wall to the set: up or down just outside the wall and just
   before the set where the heights differ, the three of a circuit one behind another there. */
function line3(v, i) {
  const { pts, D, zx, zr, zi, fs } = v, dz = i * D.f, last = pts.length - 1, out = [[...pts[0], zx + dz]];
  const u = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / L, (b[1] - a[1]) / L, 0]; }, n = D.n - 1;
  if (Math.abs(zr - zx) > 1e-3) {
    const p = go([...pts[0], 0], u(pts[0], pts[1]), D.e + 0.25 + fs * (zr > zx ? n - i : i));
    out.push([p[0], p[1], zx + dz], [p[0], p[1], zr + dz]);
  }
  for (const q of pts.slice(1, last)) out.push([...q, zr + dz]);
  if (Math.abs(zr - zi) > 1e-3) {
    const p = go([...pts[last], 0], u(pts[last], pts[last - 1]), D.e + 0.2 + fs * (zi > zr ? i : n - i));
    out.push([p[0], p[1], zr + dz], [p[0], p[1], zi + dz]);
  }
  out.push([...pts[last], zi + dz]);
  return out;
}

/* Where its portals stand: from the wall to the set none further from the last than SPAN where the ground
   allows, clear of the turns, the bellows, roads, trenches, doors and whatever else stands there. */
function stand(v, laid, { solid, ground, inDoor, o }) {
  const { D, pts } = v, legs = pts.slice(1).map((q, i) => { const L = Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]); return { a: pts[i], L, u: [(q[0] - pts[i][0]) / L, (q[1] - pts[i][1]) / L] }; });
  const total = legs.reduce((s, q) => s + q.L, 0), w = v.R.P.supStyle === 'lattice' ? 0.55 : 0.4, h = v.half + 0.25, upx = Math.abs(v.zr - v.zx) > 1e-3, upi = Math.abs(v.zr - v.zi) > 1e-3, st = D.e + 0.3 + (D.n - 1) * v.fs + D.R;
  const bar = [...solid, ...ground, ...inDoor, { x0: o.u0 - 0.1, x1: o.u1 + 0.1, y0: o.s0 - 0.1, y1: o.s1 + 0.1 }, ...laid.flatMap(q => [...q.feet, ...(q.zr < v.zr - 1e-3 || q.D.n > 1 ? q.rects : [])])];
  v.swell = legs.map((q, i) => { const s = i ? D.e + 1.1 : upx ? st + 0.3 : 0.45, e = q.L - (i < legs.length - 1 ? D.e : upi ? st : 0) - s; return e > (i ? 5.5 : 1.2) ? s : null; });
  const where = s => { let i = 0; while (i < legs.length - 1 && s > legs[i].L) s -= legs[i++].L; return { i, s, u: legs[i].u, at: [legs[i].a[0] + legs[i].u[0] * s, legs[i].a[1] + legs[i].u[1] * s] }; };
  const free = s => {
    const { i, s: x, u, at } = where(s), L = legs[i].L, r = D.e + 0.35;
    if (x < (i ? r : upx ? st : 0.75) || x > L - (i < legs.length - 1 ? r : upi ? st : 0.9)) return null;
    const b = v.swell[i];
    if (b != null && x > b - 0.25 && x < b + BELLOWS + 0.25) return null;
    const ax = Math.abs(u[0]), ay = Math.abs(u[1]), foot = { x0: at[0] - ax * w - ay * h, x1: at[0] + ax * w + ay * h, y0: at[1] - ay * w - ax * h, y1: at[1] + ay * w + ax * h };
    return bar.some(q => area(q, foot.x0, foot.y0, foot.x1, foot.y1)) ? null : { at, u, foot };
  };
  v.posts = []; v.far = 0; v.miss = 0;
  let s = -1;   // (the last thing it bears on inside the hall is over the front of the switchgear)
  for (let guard = 0; total - s > SPAN && guard < 60; guard++) {
    const n = Math.ceil((total - s) / SPAN), aim = s + (total - s) / n;
    let got = null;
    for (let d = 0; d <= FAR && !got; d += 0.1) for (const q of [aim - d, aim + d]) if (!got && q > s + 1.2 && q < Math.min(s + FAR, total - 0.5)) { const f = free(q); if (f) got = { ...f, q }; }
    if (!got) { v.miss++; break; }
    v.posts.push(got); v.feet.push(got.foot);
    v.far = Math.max(v.far, got.q - s); s = got.q;
  }
  v.far = Math.max(v.far, total - s);
}

/* The duct inside the hall: up from the bay's end module (its top at z0, its place [u, s]), over the
   switchgear on a frame, to the wall, and the plate that seals the wall; outside, on its portals to the set. */
export function drawInside(g, v, x, s, z0, r0, G, w) {
  const { D, side, wall, zs } = v, tw = G.tw, sF = 0.72;
  if (D.n === 1) {
    pipe(g, [x, s, z0 + 0.03], [x, s, zs[0] - D.e], D);
    joint(g, [x, s, z0 + 0.03], UP, D, Math.max(D.R, r0 + 0.05));
  } else {
    // The three phases part here: a riser of the bay's own width, an enclosure off it for each
    const E = { ...D, r: r0, R: r0 + 0.05 };
    pipe(g, [x, s, z0 + 0.03], [x, s, zs[2] + D.R + 0.1], E);
    joint(g, [x, s, z0 + 0.03], UP, E);
    cover(g, [x, s, zs[2] + D.R + 0.1], UP, E);
  }
  if (side < 0) {   // a frame over the bay's front, clear of its control cubicle
    const hw = w / 2 - 0.05, S = rhs(0.08, 0.08, 0.005), zt = zs[zs.length - 1] - D.r - 0.05;
    for (const q of [-1, 1]) { const c = g.box(x + q * hw, sF, G.F, 0.08, 0.08, zt - G.F, 'steel'); c.noPlan = 1; new Detail(g).box(x + q * hw, sF, G.F, 0.18, 0.18, 0.015, 'steel'); }
    for (const z of zs) {
      steel(g, [x - hw, sF, z - D.r - 0.09], [x + hw, sF, z - D.r - 0.09], S.pg, UP, 'steel', { holes: S.holes });
      const c = new Detail(g);
      c.box(x, sF, z - D.r - 0.045, 0.8 * D.r, 0.08, 0.08, 'steel');
      c.rev([x, sF - 0.03, z], [0, 1, 0], [[0, D.r - 0.002], [0, D.r + 0.008], [0.06, D.r + 0.008], [0.06, D.r - 0.002]], 'galv', 28);
    }
  }
  setDown(g, wall[0], wall[1], [0, side], q => wallSeal(q, zs, D, tw));
}
export function drawOutside(g, v, x, s, r0) {
  const { D, zs, side } = v;
  v.paths.forEach((P, i) => {
    const z = P[0][2], first = D.n === 1 ? [[x, s, z - D.e - 0.05], [x, s, z]] : [[x, s + side * (r0 + 0.12), z]];
    const skip = D.n === 1 ? 1 : 0, on = Math.abs(P[0][1] - s);
    if (D.n > 1) { g.cylAx([x, s, z], first[0], D.r, 'paint'); joint(g, first[0], [0, side, 0], D); }
    // (its bellows: outside the wall on the first leg, along the others)
    const level = [];
    P.slice(1).forEach((q, k) => { if (Math.abs(q[2] - P[k][2]) < 1e-3) level.push(k); });
    const same = P.length === v.pts.length;
    run(g, [...first, ...P.slice(1)], D, {
      a: false, b: true, swell: (k, L) => {
        const n = k - skip;
        if (n < 0) return null;
        if (!same) return n > 0 && L > 7 && k ? D.e + 1.1 : null;
        const b = v.swell[n];
        return b == null ? null : n ? b : b + on - (D.n > 1 ? r0 + 0.12 : 0);
      }
    });
  });
  for (const q of v.posts) setDown(g, q.at[0], q.at[1], q.u, h => { portal(h, 0, levels(D, v.zr), D, { style: v.style }); });
  if (zs.length > 1) for (const q of v.posts) setDown(g, q.at[0], q.at[1], q.u, h => bond(h, 0.3, levels(D, v.zr), D));
}

/* ---- What can be wrong with a set of bushings and its duct (rules.js calls it) ------------------------ */
const m2 = v => Math.round(v * 100) / 100 + ' m', mm = v => Math.max(0, Math.round(v * 1000)) + ' mm';
const inside = (p, pg) => { let c = false; for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) if ((pg[i][1] > p[1]) !== (pg[j][1] > p[1]) && p[0] < (pg[j][0] - pg[i][0]) * (p[1] - pg[i][1]) / (pg[j][1] - pg[i][1]) + pg[i][0]) c = !c; return c; };
const toSeg = (p, a, b) => { const d = b.map((v, i) => v - a[i]), L = d.reduce((s, v) => s + v * v, 0) || 1, t = Math.max(0, Math.min(1, d.reduce((s, v, i) => s + v * (p[i] - a[i]), 0) / L)); return Math.hypot(...d.map((v, i) => a[i] + v * t - p[i])); };
const toArea = (p, pg) => (inside(p, pg) ? 0 : Math.min(...pg.map((q, i) => toSeg(p.slice(0, 2), q.slice(0, 2), pg[(i + 1) % pg.length].slice(0, 2)))));
export const ROAD_CLEAR = 5.5;   // under a busduct over a road (POWERGRID GIS specification)
export function ductRules(d, S, foot, add) {
  const sets = Object.values(S.items).filter(R => R.item.type === 'gab');
  if (!sets.length) return;
  const nm = R => R.item.desig || R.defn.desig, fed = new Map(), wired = new Set((d.wires || []).flatMap(w => [w.a, w.b]).filter(e => e && e.t === 'hv').map(e => e.o));
  for (const y of d.yards) for (const b of y.bays) {
    const R = b.feeds && S.items[b.feeds.item];
    if (!R || R.item.type !== 'gab') continue;
    const first = fed.get(R.item.id);
    if (first) add('error', 'gab-twice', [b.id, first.id], b.name + ' and ' + first.name + ' share ' + nm(R), 'Each panel needs bushings of its own. Add a set for ' + b.name + '.');
    else fed.set(R.item.id, b);
    const Um = y.Um || classOf(y.kv).Um;
    if (!isIndoor(y)) add('block', 'feed-type', [b.id, R.item.id], b.name + ' feeds ' + nm(R), 'Only a GIS panel feeds gas-to-air bushings. An outdoor bay ends in conductors of its own.');
    else if (!takesBushings(y)) add('block', 'feed-type', [b.id, R.item.id], b.name + ' feeds ' + nm(R), 'Gas-to-air bushings go on GIS over 40.5 kV. This switchgear takes cables only.');
    else if (classOf(R.P.hv).Um < Um - 0.01) add('error', 'gab-kv', [R.item.id, b.id], nm(R) + ' is rated for ' + R.P.hv + ' kV on a ' + y.kv + ' kV panel', 'Set its voltage to ' + y.kv + ' kV.');
  }
  // The live ends: apart from each other, from the next set's and from the buildings
  const ends = R => { const c = classOf(R.P.hv), N = clearanceN(c.Um, c.LI, c.SI); return { N: N.pe / 1000, Npp: N.pp / 1000, hw: liveR(c.Um, R.P.gas), t: R.term.hv }; };
  const halls = S.yards.filter(y => y.house).map(y => ({ id: y.id, name: y.yard.name, pg: y.house, top: y.indoor.Hr + 0.66 }))
    .concat(Object.values(S.items).filter(R => R.item.type === 'bld').map(R => ({ id: R.item.id, name: nm(R), pg: foot(R), top: (R.P.H || 4) + 0.6 })));
  const E = new Map(sets.map(R => [R, ends(R)])), dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  sets.forEach((R, i) => {
    const e = E.get(R), id = R.item.id;
    if (!fed.has(id)) add('warn', 'gab-unfed', [id], nm(R) + ' is on no panel', 'Pick it as what a line panel of the GIS feeds.');
    if (!wired.has(id)) add('warn', 'gab-open', [id], 'Nothing lands on the terminals of ' + nm(R), 'Run a line or conductors to them.');
    const own = Math.min(dist(e.t[0], e.t[1]), dist(e.t[1], e.t[2])) - 2 * e.hw;
    if (own < e.Npp - 0.001) add('error', 'gab-phase', [id], nm(R) + ': terminals too close together', 'They clear each other by ' + mm(own) + '. Allow ' + mm(e.Npp) + '.', [Math.max(0, own), e.Npp, 'mm', 'N']);
    for (const Q of sets.slice(i + 1)) {
      const f = E.get(Q), need = Math.max(e.Npp, f.Npp), gap = Math.min(...e.t.flatMap(p => f.t.map(q => dist(p, q)))) - e.hw - f.hw;
      if (gap < need - 0.001) add('error', 'gab-near', [id, Q.item.id], nm(R) + ' and ' + nm(Q) + ': terminals too close', 'They clear each other by ' + mm(gap) + '. Allow ' + mm(need) + '.', [Math.max(0, gap), need, 'mm', 'N']);
    }
    for (const H of halls) {
      const gap = Math.min(...e.t.map(p => Math.hypot(toArea(p, H.pg), Math.max(0, p[2] - H.top)))) - e.hw;
      if (gap < e.N - 0.001) add('error', 'gab-near', [id, H.id], nm(R) + ' is too close to ' + H.name, 'Its terminals are ' + m2(Math.max(0, gap)) + ' from the building. Allow ' + m2(e.N) + '.', [Math.max(0, gap), e.N, 'm', 'N']);
    }
  });
  // The ducts: a clear way, ground to stand on, height over a road, and no live part near them
  for (const b of S.bays) {
    const v = b.duct;
    if (!v) continue;
    const yi = S.yards.find(y => y.id === b.yardId), Y = yi.yard, co = Math.cos((Y.rot || 0) * Math.PI / 180), si = Math.sin((Y.rot || 0) * Math.PI / 180), ids = [v.R.item.id, b.id], name = 'The busduct of ' + b.bay.name;
    const at = p => [Y.x + p[0] * co - p[1] * si, Y.y + p[0] * si + p[1] * co, p[2]], paths = v.paths.map(P => P.map(at)), over = S.bays.find(q => !q.indoor && q.strip && q.placed.length && paths[0].some((p, i) => { const n = i && Math.ceil(dist(p, paths[0][i - 1])); for (let k = 0; k < n; k++) if (inside(p.map((c, j) => c + (paths[0][i - 1][j] - c) * k / n), q.strip)) return true; return false; }));
    if (v.blocked || over) add('error', 'duct-way', over ? [...ids, over.id] : ids, name + ' has no clear way', (over ? 'It runs through ' + over.bay.name + '.' : 'Something stands between the hall and ' + nm(v.R) + '.') + ' Move the bushings.');
    else if (v.miss || v.far > FAR + 0.05) add('warn', 'duct-span', ids, name + ' has nowhere to stand', 'It spans ' + m2(v.far) + '. Leave open ground for a support at least every ' + FAR + ' m.', [v.far, FAR, 'm', '', 'max']);
    if (v.over != null && v.over < ROAD_CLEAR - 0.005) add('warn', 'duct-low', [...ids, ...v.roads], name + ' is low over a road', 'It clears the road by ' + m2(v.over) + '. Set the clear height under it to ' + ROAD_CLEAR + ' m.', [v.over, ROAD_CLEAR, 'm']);
    const segs = paths.flatMap(P => P.slice(1).map((q, i) => [P[i], q])), lo = [0, 1].map(j => Math.min(...segs.flat().map(p => p[j]))), hi = [0, 1].map(j => Math.max(...segs.flat().map(p => p[j])));
    let worst = null;
    for (const p of S.prims) {
      if (p.k !== 'tube' || p.only2d || p.only3d || p.planOnly || !(p.m === 'cond' || ((p.L === 'cond' || p.L === 'bus') && p.m === 'alu')) || p.L === 'site') continue;
      const sf = (yiOf(S, p) || yi).sf, need = sf.N / 1000;
      for (let i = 1; i < p.pts.length; i++) {
        const a = p.pts[i - 1], c = p.pts[i];
        if ([0, 1].some(j => Math.max(a[j], c[j]) < lo[j] - need || Math.min(a[j], c[j]) > hi[j] + need)) continue;
        for (let k = 0, n = Math.max(1, Math.ceil(dist(a, c) / 0.4)); k <= n; k++) { const q = a.map((x, j) => x + (c[j] - x) * k / n); for (const [f, g] of segs) { const gap = toSeg(q, f, g) - v.D.R - p.r; if (gap < need - 0.001 && gap < (worst ? worst.gap : Infinity)) worst = { gap, need, o: p.o }; } }
      }
    }
    if (worst) add('error', 'duct-live', [...ids, worst.o], name + ' is too close to a live conductor', 'They clear each other by ' + mm(worst.gap) + '. Allow ' + mm(worst.need) + '.', [Math.max(0, worst.gap), worst.need, 'mm', 'N']);
  }
}
const yiOf = (S, p) => S.yards.find(y => y.id === (p.yardId || (S.buses[p.o] || {}).yardId));
