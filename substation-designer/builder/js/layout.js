/* From the design (plain JSON) to the scene every view draws: primitives in site coordinates
   (x east, y north, z up, metres), each owned by the element, bay, bus or item it belongs to,
   plus the conductors the bays route between their equipment and what the checks need.

   Frames. A yard has its own (u along the busbars, s across them), turned by rot about its
   origin. A bay sits at a column of the yard (centre u = (col + 0.5) W) and runs out from the
   busbars along s, on side +1 or -1; inside it, x is the distance along the bay and y the offset
   across it, where the phases are. An inline bay (a bus section) runs along u instead, at its
   busbar, with the busbar's phases.

   Routing, phase by phase, walking a bay's equipment in order of x:
     series (breaker, CT, disconnector, line trap)  the run enters at the terminal nearer the
                                                     busbar and leaves at the other
     tied to a busbar (el.bus)                       a dropper from the busbar to the terminal that
                                                     faces it; two such in a row are in parallel
                                                     (a double busbar bay's two bus disconnectors)
     linked (el.link.from)                           a high-level span from the line side of
                                                     another element: a breaker-and-a-half tee, a
                                                     coupler's return, a transfer bypass
     shunt (VT, CVT, arrester, earthing switch)     teed up to the run above it
     end (gantry, cable sealing end)                 where the run leaves the bay
     bay.feeds                                       on to a transformer's bushings              */

import { DEFS, resolveParams } from './library.js';
import { figs } from './model.js';
import { safety } from './classes.js';
import { Geo, place, xf, span, hang } from './geo.js';

const D2R = Math.PI / 180;

export function layout(d) {
  const S = { prims: [], labels: [], bays: [], yards: [], els: {}, items: {}, conds: [], buses: {}, site: null, portals: [] };
  for (const it of d.items) buildItem(S, d, it);
  for (const y of d.yards) buildYard(S, d, y);
  buildSite(S, d);
  return S;
}

function yardXf(y) { return xf([y.x, y.y, 0], y.rot * D2R); }

/* ---- Items ------------------------------------------------------------------------------- */
function itemCtx(d, it) {
  const y = (it.yard && d.yards.find(v => v.id === it.yard)) || d.yards[0];
  return y ? figs(y) : { kv: 132, Um: 145, spanZ: 11.5 };
}
function buildItem(S, d, it) {
  const defn = DEFS[it.type], c = itemCtx(d, it);
  const P = resolveParams(defn, it.P, c);
  const out = defn.build(P, { c });
  const yaw = (it.rot || 0) * D2R, W = xf([it.x, it.y, 0], yaw);
  const layer = it.type === 'road' || it.type === 'trench' || it.type === 'duct' ? 'site' : it.type === 'bld' || it.type === 'kiosk' ? 'bld' : 'item';
  for (const p of place(out.prims, [it.x, it.y, 0], yaw, it.id, layer)) S.prims.push(p);
  const term = {};
  for (const k of Object.keys(out.term || {})) term[k] = Array.isArray(out.term[k][0]) ? out.term[k].map(W) : W(out.term[k]);
  S.items[it.id] = { item: it, defn, P, c, term, out, toWorld: W, yaw };
  const top = Math.max(...out.prims.map(topZ));
  if (!out.nolabel) S.labels.push({ o: it.id, text: it.desig || defn.desig, sub: itemSub(it, defn, P), at: [it.x, it.y, top], kind: 'item' });
}
function itemSub(it, defn, P) {
  if (it.type === 'tx') return P.mva + ' MVA ' + P.hv + '/' + P.lv + ' kV';
  if (it.type === 'reactor') return P.mvar + ' Mvar ' + P.hv + ' kV';
  if (it.type === 'capbank') return P.mvar + ' Mvar';
  if (it.type === 'bld') return P.label;
  if (it.type === 'mast') return P.h + ' m';
  return defn.short;
}
export function topZ(p) {
  if (p.k === 'box') return p.c[2] + p.s[2] / 2;
  if (p.k === 'cyl' || p.k === 'ins') return Math.max(p.p[2], p.p[2] + p.a[2] * p.len) + (Math.abs(p.a[2]) < 0.9 ? p.r : 0);
  if (p.k === 'ring') return p.c[2] + p.r;
  if (p.k === 'sph') return p.c[2] + p.r;
  if (p.k === 'lat') return Math.max(p.p[2], p.q[2]) + (Math.abs(p.p[2] - p.q[2]) < 0.1 ? p.w / 2 : 0);
  if (p.k === 'tube') return Math.max(...p.pts.map(v => v[2])) + p.r;
  return 0;
}

/* ---- Yards ------------------------------------------------------------------------------- */
function bayFrame(yard, c, bay, buses) {
  const Y = yard.rot * D2R;
  let O, phi, ph, W;
  if (bay.inline) {
    const bus = buses.find(b => b.id === bay.bus) || buses[0] || { s: 0 };
    O = [bay.col * c.W, bus.s]; phi = 0; ph = [-c.bp, 0, c.bp]; W = 2 * c.bp + 3;
  } else {
    O = [(bay.col + 0.5) * c.W, 0]; phi = bay.side > 0 ? Math.PI / 2 : -Math.PI / 2; ph = [-c.p, 0, c.p]; W = c.W;
  }
  const yx = yardXf(yard), o = yx([O[0], O[1], 0]);
  const yaw = Y + phi;
  return { O, phi, ph, W, origin: o, yaw, toWorld: xf(o, yaw), inline: !!bay.inline };
}

function busZ(c, bus) { return bus.z != null ? bus.z : c.busZ; }
function busType(yard, bus) { return bus.type || yard.busType || 'strung'; }

function buildYard(S, d, yard) {
  const c = figs(yard), sf = safety(yard), Y = yard.rot * D2R, yx = yardXf(yard);
  const cols = yard.bays.filter(b => !b.inline).map(b => b.col);
  const inl = yard.bays.filter(b => b.inline);
  const minC = cols.length ? Math.min(...cols) : 0, maxC = cols.length ? Math.max(...cols) : 0;
  const yinfo = { id: yard.id, yard, c, sf, buses: [], minC, maxC };
  S.yards.push(yinfo);

  // Busbars first: the bays drop onto them.
  for (const bus of yard.buses) {
    let u0 = (bus.from != null ? bus.from : minC) * c.W + 0.15 * c.W;
    let u1 = ((bus.to != null ? bus.to : maxC) + 1) * c.W - 0.15 * c.W;
    for (const b of inl) {   // a section bay's ends meet the busbars either side of it
      const a = b.col * c.W, e = (b.col + (b.span || 1)) * c.W;
      if (Math.abs(u1 - a) < c.W) u1 = a - 0.4;
      if (Math.abs(u0 - e) < c.W) u0 = e + 0.4;
    }
    if (u1 - u0 < 2) u1 = u0 + 2;
    yinfo.buses.push(buildBus(S, yard, c, sf, bus, u0, u1));
  }
  const busMap = {};
  for (const b of yinfo.buses) busMap[b.id] = b;
  for (const bay of yard.bays) buildBay(S, d, yard, c, sf, bay, busMap);
  // Yard title over its first busbar end, or else beside the busbars' ends: the drawing takes
  // the first of these spots that is clear of bays and plant.
  const b0 = yinfo.buses[0];
  const at = b0 ? yx([b0.u0 - 2, b0.s + 3 * c.bp, 0]) : yx([0, 0, 0]);
  const alts = [];
  if (b0) {
    const ss = yinfo.buses.map(b => b.s), sMax = Math.max(...ss), sMin = Math.min(...ss), uEnd = Math.max(...yinfo.buses.map(b => b.u1));
    alts.push({ at: yx([b0.u0 - 3, sMax + 4, 0]), anchor: 'end' }, { at: yx([b0.u0 - 3, sMin - 3, 0]), anchor: 'end' },
      { at: yx([uEnd + 3, sMax + 4, 0]), anchor: 'start' }, { at: yx([uEnd + 3, sMin - 3, 0]), anchor: 'start' });
  }
  S.labels.push({ o: yard.id, text: yard.name, at, kind: 'yard', alts });
}

const OFF = c => [-c.bp, 0, c.bp];

function buildBus(S, yard, c, sf, bus, u0, u1) {
  const g = new Geo(), z = busZ(c, bus), type = busType(yard, bus), off = OFF(c), yx = yardXf(yard), Y = yard.rot * D2R;
  const phases = [];
  let legOff = 0.7, legGap = c.ins + 0.15;
  if (type === 'tubular') {
    const r = c.tube / 2, zs = z - c.ins - 0.15;
    for (const o of off) { const s = bus.s + o; g.tube([[u0, s, z], [u1, s, z]], r, 'alu'); phases.push([[u0, s, z], [u1, s, z]]); }
    const n = Math.max(1, Math.round((u1 - u0) / c.W));
    for (let i = 0; i <= n; i++) {
      const u = u0 + 0.3 + (u1 - u0 - 0.6) * i / n, sa = bus.s - c.bp - 0.7, sb = bus.s + c.bp + 0.7;
      for (const s of [sa, sb]) { g.box(u, s, 0, 0.8, 0.8, 0.15, 'conc'); g.cyl(u, s, 0.15, 0.07 + 0.012 * zs, zs - 0.45, 'steel'); }
      g.box(u, bus.s, zs - 0.3, 0.25, sb - sa + 0.3, 0.3, 'steel');
      for (const o of off) {
        const ins = { r: 0.095 + 0.028 * c.ins, rc: 0.045 + 0.013 * c.ins };
        g.ins(u, bus.s + o, zs, c.ins, ins.r, ins.rc);
        g.box(u, bus.s + o, z - 0.15, 0.3, 0.2, 0.12, 'alu');
      }
    }
  } else {
    const zb = z + 1.4, strL = 1.2 + 0.0065 * c.Um, cw = Math.min(1.2, 0.55 + 0.0014 * c.Um);
    const step = 2 * c.W, xs = [u0];
    for (let u = u0 + step; u < u1 - step * 0.4; u += step) xs.push(u);
    xs.push(u1);
    // Portal legs far enough out that the outer phase keeps N to the steel
    legOff = Math.max(1.8, sf.N / 1000 + cw / 2 + 0.5); legGap = legOff - cw / 2;
    const sa = bus.s - c.bp - legOff, sb = bus.s + c.bp + legOff;
    for (const u of xs) {
      for (const s of [sa, sb]) { g.box(u, s, 0, cw + 0.6, cw + 0.6, 0.15, 'conc'); g.lat([u, s, 0.15], [u, s, zb + 0.5], cw); }
      g.lat([u, sa, zb], [u, sb, zb], Math.max(0.5, cw * 0.75));
    }
    for (const o of off) {
      const s = bus.s + o, pts = [];
      g.insAx([u0, s, zb - 0.3], [u0 + strL, s, z], 0.13, 0.03, 'glass');
      g.insAx([u1, s, zb - 0.3], [u1 - strL, s, z], 0.13, 0.03, 'glass');
      const stops = [u0 + strL].concat(xs.slice(1, -1), [u1 - strL]);
      for (let i = 0; i < stops.length - 1; i++) {
        const seg = span([stops[i], s, z], [stops[i + 1], s, z], 0.018, 8);
        if (i > 0) seg.shift();
        pts.push(...seg);
      }
      for (const u of xs.slice(1, -1)) g.insAx([u, s, zb - 0.3], [u, s, z + 0.05], 0.13, 0.03, 'glass');
      g.tube(pts, c.cond / 2, 'cond');
      phases.push(pts);
    }
  }
  for (const p of place(g.p, [yard.x, yard.y, 0], Y, bus.id, 'bus')) S.prims.push(p);
  const W = phases.map(pts => pts.map(yx));
  const info = { id: bus.id, bus, yardId: yard.id, s: bus.s, u0, u1, z, type, phases: W, yx, legOff, legGap };
  S.buses[bus.id] = info;
  S.labels.push({ o: bus.id, text: bus.name, at: yx([u0 - 1.5, bus.s, z]), kind: 'bus' });
  return info;
}

// Nearest point (in plan) on a busbar phase polyline to world point P.
function nearestOnBus(bus, k, P) {
  const pts = bus.phases[k] || bus.phases[0];
  let best = null, bd = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    let t = L2 ? ((P[0] - a[0]) * dx + (P[1] - a[1]) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    const q = [a[0] + dx * t, a[1] + dy * t, a[2] + (b[2] - a[2]) * t], dd = Math.hypot(q[0] - P[0], q[1] - P[1]);
    if (dd < bd) { bd = dd; best = q; }
  }
  return best;
}

function buildBay(S, d, yard, c, sf, bay, busMap) {
  const F = bayFrame(yard, c, bay, Object.values(busMap).map(b => b.bus)), W = F.toWorld;
  const inv = worldToBay(F);
  const els = bay.eq.slice().sort((a, b) => a.x - b.x);
  const placed = [], byId = {};
  for (const el of els) {
    const defn = DEFS[el.type];
    if (!defn) continue;
    const P = resolveParams(defn, el.P, c);
    const rot = el.rot === 180 ? Math.PI : 0, sg = rot ? -1 : 1;
    const ctx = { c, ph: F.ph.map(v => v * sg), W: F.W, live: [], link: null };
    const bus = el.bus && busMap[el.bus];
    if (bus && defn.reachesBus && defn.reachesBus(P)) {
      const dx = [], zs = [];
      F.ph.forEach((y, k) => {
        const q = nearestOnBus(bus, k, W([el.x, y, 0]));
        const lb = inv(q);
        dx.push((lb[0] - el.x) * sg); zs.push(q[2]);
      });
      ctx.link = { dx, z: Math.min(...zs) };
    }
    const out = defn.build(P, ctx);
    const local = place(out.prims, [el.x, 0, 0], rot);
    for (const p of place(local, F.origin, F.yaw, el.id, 'eq')) S.prims.push(p);
    const toBay = v => [el.x + v[0] * sg, v[1] * sg, v[2]];
    const term = out.term.map(t => { const o = {}; for (const k of Object.keys(t)) o[k] = toBay(t[k]); return o; });
    const rec = { el, defn, P, term, live: ctx.live, len: defn.len ? defn.len(P, c) : 1, bay, yard, c, sf, F, toWorld: W };
    placed.push(rec); byId[el.id] = rec; S.els[el.id] = rec;
    const mid = term[1] || term[0];
    const tz = mid ? Math.max(...Object.values(mid).map(v => v[2])) : 3;
    S.labels.push({ o: el.id, text: el.desig || defn.desig, at: W([el.x, 0, tz + 0.6]), kind: 'el', bay: bay.id });
  }

  // Busbar centre line in bay x, for which side a tied element faces.
  const busX = bus => { const q = inv(bus.yx([(bus.u0 + bus.u1) / 2, bus.s, 0])); return F.inline ? null : q[0]; };
  const conds = [], portalsAt = [];
  const raise = Math.max(1.2, sf.Npp / 1000 + 0.3);
  // A raised join passes under the busbars: it stays a clearance below the lowest of them
  const busLow = Math.min(...Object.values(busMap).map(b => b.z - (b.type === 'strung' ? 0.036 * c.W : 0)), 99);
  const joinZ = (a, b) => { const lo = Math.max(a, b); return Math.max(lo + 0.8, Math.min(lo + raise, busLow - sf.Npp / 1000 - 0.25)); };
  for (let k = 0; k < F.ph.length; k++) {
    const runs = [], tees = [], spans = [];
    let node = null, pendingEnd = null;
    // Every connection hangs under its own weight and stays over H. A dropper from the busbar
    // is cut with more slack than a jumper; a route raised over equipment keeps most of its height.
    const zMin = sf.H / 1000 + 0.1;
    const hung = { zMin }, slack = { zMin, c: 4, rmax: 0.12 }, raised = { zMin, dmax: 0.3 };
    const push = (pts, kind, how = hung) => runs.push({ pts: how ? hang(pts, how) : pts, kind });
    const join = (a, b) => push([a, b], 'run');
    for (const R of placed) {
      const T = R.term[k];
      if (!T) continue;
      const role = R.defn.role;
      if (role === 'shunt') { tees.push(T.t); continue; }
      if (role === 'end') {
        if (R.el.link) {
          // A span lands here from a tee in the bay (a breaker-and-a-half circuit); past its
          // source, the circuit goes on from here (to a transformer)
          const src = byId[R.el.link.from];
          if (src) { spans.push({ to: T.t, src, end: true }); if (R.el.x > src.el.x) node = { pt: T.t }; }
          continue;
        }
        if (node) { join(node.pt, T.t); node = null; } else pendingEnd = T.t;
        continue;
      }
      let entry = T.a, exit = T.b;
      if (entry[0] > exit[0] + 1e-6) { const t = entry; entry = exit; exit = t; }
      const bus = R.el.bus && busMap[R.el.bus];
      const reaches = R.defn.reachesBus && R.defn.reachesBus(R.P);
      const into = pt => { if (node) join(node.pt, pt); else if (pendingEnd) { join(pendingEnd, pt); pendingEnd = null; } };
      const riser = pt => {
        if (!bus || reaches) return;
        const lq = inv(nearestOnBus(bus, k, W(pt)));
        // Straight up to the busbar, unless that passes too near another of its phases: then
        // along at terminal height and straight up under the phase, or (when that would cross
        // back over the equipment) up first, across under the busbar, and up to it.
        const clr = sf.Npp / 1000 + 0.15;
        const near = bus.phases.some((ph, j) => {
          if (j === k) return false;
          const lj = inv(nearestOnBus(bus, j, W(pt)));
          return distXZ(lj, pt, lq) < clr;
        });
        if (!near) { push([pt, lq], 'riser', slack); return; }
        const away = Math.sign(lq[0] - pt[0]) === Math.sign(pt[0] - R.el.x) || Math.abs(pt[0] - R.el.x) < 1e-6;
        if (away) { push([pt, [lq[0], pt[1], pt[2]], lq], 'riser'); return; }
        const zm = lq[2] - sf.Npp / 1000 - 0.3;
        if (zm > pt[2] + 0.6) push([pt, [pt[0], pt[1], zm], [lq[0], lq[1], zm], lq], 'riser', raised);
        else push([pt, lq], 'riser', slack);
      };
      if (R.el.link) {
        const src = byId[R.el.link.from];
        const sx = src ? src.el.x : R.el.x + 1;
        const spanAtEntry = Math.abs(entry[0] - sx) <= Math.abs(exit[0] - sx);
        const spanT = spanAtEntry ? entry : exit, other = spanAtEntry ? exit : entry;
        if (src) spans.push({ to: spanT, src });
        if (bus) { riser(other); continue; }
        if (spanAtEntry) { if (pendingEnd && !node) { pendingEnd = null; } node = { pt: exit }; }
        else { into(entry); node = null; }
        continue;
      }
      if (bus && reaches) {
        // A pantograph: its top contact takes the busbar, the circuit lands on its side terminal
        const side = R.el.rot === 180 ? entry : exit;
        if (node && !node.bus) { join(node.pt, side); node = null; }
        else if (node && node.bus) {
          const zj = joinZ(node.pt[2], side[2]);
          push([node.pt, [node.pt[0], node.pt[1], zj], [side[0], side[1], zj], side], 'run', raised);
          node = { pt: side, bus: true };
        } else node = { pt: side, bus: true };
        continue;
      }
      if (bus) {
        const bx = busX(bus);
        const beyond = bx != null ? bx > R.el.x + 0.5 : nearestOnBusLocal(bus, k, W, inv, exit, entry);
        if (beyond) { into(entry); riser(exit); node = null; }
        else {
          riser(entry);
          if (node && node.bus) {
            const zj = joinZ(node.pt[2], exit[2]);
            push([node.pt, [node.pt[0], node.pt[1], zj], [exit[0], exit[1], zj], exit], 'run', raised);
          }
          node = { pt: exit, bus: true };
        }
        continue;
      }
      into(entry);
      node = { pt: exit };
    }
    if (node && bay.feeds) {
      const it = S.items[bay.feeds.item];
      const bush = it && it.term[bay.feeds.w];
      if (bush && bush[k]) {
        // The bushings of a transformer turned to the bay: phase k to the bushing nearest it.
        const loc = bush.map(inv).sort((a, b) => a[1] - b[1]);
        const order = F.ph.map((y, i) => i).sort((a, b) => F.ph[a] - F.ph[b]);
        join(node.pt, loc[order.indexOf(k)]);
        node = null;
      }
    }
    // High-level spans: up from the source's line side, across, down to the target.
    for (const sp of spans) {
      const s = sp.src.term[k];
      if (!s) continue;
      let a = s.a, b = s.b; if (a[0] > b[0]) { const t = a; a = b; b = t; }
      const from = b, to = sp.to, zs = c.spanZ - 0.55;
      const dir = Math.sign(to[0] - from[0]) || 1;
      const strL = Math.min(1.2 + 0.0065 * c.Um, Math.abs(to[0] - from[0]) / 4);
      const p1 = [from[0] + dir * strL, F.ph[k], zs], p2 = [to[0] - dir * strL, F.ph[k], zs];
      push([from, [from[0], F.ph[k], zs - 0.3], p1], 'span');
      if (sp.end) { push(span(p1, to, 0.03, 12), 'span', null); if (k === 0) portalsAt.push({ x: from[0], dir }); continue; }
      push(span(p1, p2, 0.03, 12), 'span', null);
      push([p2, [to[0], F.ph[k], zs - 0.3], to], 'span');
      if (k === 0) { portalsAt.push({ x: from[0], dir }); portalsAt.push({ x: to[0], dir: -dir }); }
    }
    // Shunt equipment is teed up to the run over it, else jumpered to the nearest terminal.
    for (const t of tees) {
      let best = null;
      for (const r of runs) {
        for (let i = 0; i < r.pts.length - 1; i++) {
          const p = r.pts[i], q = r.pts[i + 1], lo = Math.min(p[0], q[0]), hi = Math.max(p[0], q[0]);
          if (t[0] < lo - 0.05 || t[0] > hi + 0.05 || hi - lo < 1e-6) continue;
          const z = p[2] + (q[2] - p[2]) * (t[0] - p[0]) / (q[0] - p[0]);
          if (z < t[2] - 0.3) continue;
          if (!best || z < best[2]) best = [t[0], t[1], z];
        }
      }
      if (best) push([t, best], 'tee');
      else {
        let nb = null, nd = Infinity;
        for (const R of placed) for (const v of Object.values(R.term[k] || {})) {
          const dd = Math.hypot(v[0] - t[0], v[2] - t[2]);
          if (dd > 0.2 && dd < nd && R.defn.role !== 'shunt') { nd = dd; nb = v; }
        }
        if (nb && nd < 20) push([t, [t[0], t[1], Math.max(t[2], nb[2]) + 0.4], [nb[0], nb[1], Math.max(t[2], nb[2]) + 0.4], nb], 'tee', raised);
      }
    }
    for (const r of runs) {
      const pts = r.pts.map(W);
      conds.push({ pts, kind: r.kind, k, local: r.pts });
      S.prims.push({ k: 'tube', pts, r: c.cond / 2, m: 'cond', o: bay.id, L: 'cond', ck: r.kind });
    }
  }
  // Portals for the high-level spans, unless a gantry already stands there.
  const g = new Geo(), seen = [];
  for (const p of portalsAt) {
    if (seen.some(x => Math.abs(x - p.x) < 1.5)) continue;
    if (placed.some(R => R.el.type === 'gantry' && Math.abs(R.el.x - p.x) < 1.5)) continue;
    seen.push(p.x);
    portal(g, p.x, p.dir, F, c);
  }
  for (const p of place(g.p, F.origin, F.yaw, bay.id, 'eq')) S.prims.push(p);

  // The bay's strip, for picking it and for its section.
  const xs = placed.map(R => [R.el.x - R.len / 2, R.el.x + R.len / 2]).flat();
  let x0 = xs.length ? Math.min(...xs) : 0, x1 = xs.length ? Math.max(...xs) : 0;
  for (const b of Object.values(busMap)) { const bx = busX(b); if (bx != null && !F.inline) { x0 = Math.min(x0, bx - c.bp - 1); x1 = Math.max(x1, bx + c.bp + 1); } }
  if (!placed.length && !F.inline) { x0 = 0; x1 = Math.max(x1, c.pitch * 6); }
  if (bay.kind === 'spare' && !placed.length) {
    const bx = Math.max(...Object.values(busMap).map(b => busX(b) || 0), 0);
    x0 = bx + c.bp + 1; x1 = x0 + c.pitch * 6;
  }
  const hw = F.W / 2;
  const strip = [[x0, -hw], [x1, -hw], [x1, hw], [x0, hw]].map(v => W([v[0], v[1], 0]));
  const end = W([x1 + 1.5, 0, 0]);
  S.bays.push({ id: bay.id, yardId: yard.id, bay, F, x0, x1, strip, conds, placed, c, sf });
  S.labels.push({ o: bay.id, text: bay.name, at: end, kind: 'bay', yaw: F.yaw, spare: bay.kind === 'spare' && !placed.length });
}

function nearestOnBusLocal(bus, k, W, inv, exit, entry) {
  const q = inv(nearestOnBus(bus, k, W(entry)));
  return q[0] > (entry[0] + exit[0]) / 2;
}


// Distance in the x-z plane from point p to segment a-b.
function distXZ(p, a, b) {
  const dx = b[0] - a[0], dz = b[2] - a[2], L2 = dx * dx + dz * dz;
  let t = L2 ? ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / L2 : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(a[0] + dx * t - p[0], a[2] + dz * t - p[2]);
}

function portal(g, x, dir, F, c) {
  const W = F.W, Z = c.spanZ, cw = Math.min(1.2, 0.55 + 0.0014 * c.Um), strL = 1.2 + 0.0065 * c.Um;
  for (const y of [-W / 2, W / 2]) { g.box(x, y, 0, cw + 0.6, cw + 0.6, 0.15, 'conc'); g.lat([x, y, 0.15], [x, y, Z + 1.2], cw); }
  g.lat([x, -W / 2, Z], [x, W / 2, Z], Math.max(0.5, cw * 0.75));
  for (const y of F.ph) g.insAx([x, y, Z - 0.35], [x + dir * Math.min(strL, 3), y, Z - 0.55], 0.13, 0.03, 'glass');
}

// Bay coordinates of a world point.
function worldToBay(F) {
  const c = Math.cos(F.yaw), s = Math.sin(F.yaw), o = F.origin;
  return p => { const dx = p[0] - o[0], dy = p[1] - o[1]; return [dx * c + dy * s, -dx * s + dy * c, p[2]]; };
}

/* ---- Site --------------------------------------------------------------------------------- */
/* The boundary, and the security fence inside it: a 2.4 m chain-link fence on steel posts at
   3 m (stouter straining posts at the corners and the gate), top and bottom rails, and an
   outrigger at 45 degrees outward carrying three strands of barbed wire. The vehicle gate is a
   double-leaf gate on heavy posts, each leaf a braced frame filled with the same mesh, hung to
   open inward; its swing shows on the plan. */
function buildSite(S, d) {
  const s = d.site, f = s.fence, W = s.W, D = s.D, g = new Geo(), H = s.fenceH;
  const boundary = [[0, 0], [W, 0], [W, D], [0, D]];
  const fence = [[f, f], [W - f, f], [W - f, D - f], [f, D - f]];
  // The gate: a gap in one side of the fence.
  const sides = { s: [fence[0], fence[1]], e: [fence[1], fence[2]], n: [fence[2], fence[3]], w: [fence[3], fence[0]] };
  const [ga, gb] = sides[s.gateSide] || sides.s;
  const glen = Math.hypot(gb[0] - ga[0], gb[1] - ga[1]);
  const gw = Math.max(0, Math.min(s.gateW, glen - 1)), gc = Math.max(gw / 2 + 0.5, Math.min(glen - gw / 2 - 0.5, s.gatePos * glen));
  const ux = (gb[0] - ga[0]) / glen, uy = (gb[1] - ga[1]) / glen;
  const g0 = [ga[0] + ux * (gc - gw / 2), ga[1] + uy * (gc - gw / 2)], g1 = [ga[0] + ux * (gc + gw / 2), ga[1] + uy * (gc + gw / 2)];
  const runs = [];
  const sideKeys = ['s', 'e', 'n', 'w'];
  for (let i = 0; i < 4; i++) {
    const a = fence[i], b = fence[(i + 1) % 4];
    if (sideKeys[i] === s.gateSide && gw > 0) { runs.push([a, g0]); runs.push([g1, b]); } else runs.push([a, b]);
  }
  const arm = 0.45, ca = Math.cos(Math.PI / 4), only3d = p => { if (p) p.only3d = true; return p; };
  for (const [a, b] of runs) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.1) continue;
    const tx = (b[0] - a[0]) / L, ty = (b[1] - a[1]) / L, ox = ty, oy = -tx;     // outward: right of a fence run going round anticlockwise
    const n = Math.max(1, Math.round(L / 3));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, end = i === 0 || i === n;
      g.cyl(x, y, 0, end ? 0.05 : 0.038, H, 'steel');
      // Outrigger arm, 45 degrees outward from the post top
      only3d(g.cylAx([x, y, H - 0.05], [x + ox * arm * ca, y + oy * arm * ca, H - 0.05 + arm * ca], 0.02, 'steel'));
    }
    const yaw = Math.atan2(b[1] - a[1], b[0] - a[0]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    g.box(mx, my, 0.05, L, 0.02, H - 0.1, 'fence', yaw);
    // Top and bottom rails (with the mesh, part of the fence line on the plan)
    for (const z of [0.08, H - 0.05]) g.tube([[a[0], a[1], z], [b[0], b[1], z]], 0.021, 'fence');
    // Barbed wire, three strands along the outriggers
    for (const k of [1, 2, 3]) {
      const o = arm * ca * k / 3, z = H - 0.05 + arm * ca * k / 3;
      only3d(g.tube([[a[0] + ox * o, a[1] + oy * o, z], [b[0] + ox * o, b[1] + oy * o, z]], 0.005, 'steelw'));
    }
  }
  if (gw > 0) {
    // Gate posts, then two leaves meeting in the middle, each a braced frame with mesh
    const ix = -uy, iy = ux;                         // inward, into the site, for the swing
    const gh = H, lw = gw / 2 - 0.1;
    for (const p of [g0, g1]) g.box(p[0], p[1], 0, 0.2, 0.2, H + 0.3, 'steel', Math.atan2(uy, ux));
    for (const sg of [0, 1]) {
      const h0 = sg ? g1 : g0, dx = sg ? -ux : ux, dy = sg ? -uy : uy;
      const P0 = [h0[0] + dx * 0.12, h0[1] + dy * 0.12], P1 = [P0[0] + dx * lw, P0[1] + dy * lw];
      const at = (p, z) => [p[0], p[1], z];
      const fr = [[at(P0, 0.1), at(P1, 0.1)], [at(P0, gh - 0.05), at(P1, gh - 0.05)], [at(P0, 0.1), at(P0, gh - 0.05)], [at(P1, 0.1), at(P1, gh - 0.05)], [at(P0, 0.1), at(P1, gh - 0.05)]];
      for (const [p, q] of fr) g.tube([p, q], 0.024, 'gate');
      g.box((P0[0] + P1[0]) / 2, (P0[1] + P1[1]) / 2, 0.12, lw, 0.02, gh - 0.2, 'fence', Math.atan2(dy, dx));
      // The swing, on the plan: a quarter arc from the closed leaf to its open position inside
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const a = i / 12 * Math.PI / 2;
        pts.push([P0[0] + lw * (dx * Math.cos(a) + ix * Math.sin(a)), P0[1] + lw * (dy * Math.cos(a) + iy * Math.sin(a)), 0.01]);
      }
      g.tube(pts, 0.01, 'sym').only2d = true;
      g.tube([[P0[0], P0[1], 0.01], [P0[0] + ix * lw, P0[1] + iy * lw, 0.01]], 0.01, 'sym').only2d = true;
    }
  }
  for (const p of g.p) { p.o = 'site'; p.L = 'site'; S.prims.push(p); }
  S.site = { boundary, fence, gate: { a: g0, b: g1, side: s.gateSide }, W, D, f };
}
