/* Indoor switchgear: a switchboard of panels in a building of its own, drawn from the panels in.

   A yard with indoor set ('mc' or 'gis') is a switchboard, not a switchyard. Each bay is one
   panel of the line-up (IEC 62271-200 calls it a functional unit), in order of col: an incomer
   from a transformer's LV winding (kind 'tx'), a transformer feeder to a transformer's HV
   winding (kind 'tx', feeding 'hv': the board on the higher voltage side of an indoor
   substation), a cable feeder (kind 'cable', or 'line' for an overhead line reached by cable), a busbar voltage
   transformer (kind 'vt'), a spare (kind 'spare') and the bus section (the inline coupler bay),
   which takes two panels side by side: the bus tie breaker and the bus riser. A busbar section
   runs through the panels its bays are tied to. The building is sized from the line-up.

   Gear:
     mc   metal-clad, air-insulated, withdrawable vacuum breakers (Um up to 40.5 kV): each panel
          has four compartments, the busbars at the top rear, the breaker truck at the front with
          its isolating contacts plugged into the spouts in the back wall of its compartment, the
          cable compartment at the bottom rear with the CTs, the earthing switch and the cable
          terminations, and the low-voltage compartment (relays, meters) at the top front. An arc
          gas duct over the line-up takes the gases of an internal arc out of the room.
     gis  gas-insulated, fixed breakers in a stainless SF6 or dry-air tank (Um up to 40.5 kV), or
          at 52 kV and over, a three-phase encapsulated bay of aluminium modules (IEC 62271-203)
          with its local control cubicle, in a hall with an overhead crane.

   Panel sizes follow makers' catalogues (ABB UniGear ZS1 and ZS2, Siemens NXPLUS C): 12 kV
   metal-clad 650 mm wide to 1250 A, 800 mm to 2000 A, 1000 mm over that, 1340 mm deep, 2200 mm
   high (2675 mm with the gas duct); 24 kV 800/1000 mm, 1560 deep, 2325 high; 36 kV 1000/1200 mm,
   2400 deep. Gas-insulated to 40.5 kV 600 mm to 1250 A, 900 mm over that, 1225 mm deep at 24 kV.

   The room: an operating aisle in front of the panels wide enough to draw a breaker out on its
   service trolley (about 2.2 m at 12 kV), an access corridor behind them for the cable
   compartments, an end space each side and room at one end to extend the board; a clear height
   that keeps the gas duct and its exit clear (at least 3 m). The equipment double door is in
   one end wall on the aisle, an exit door in the other (two ways out, IEC 61936-1 7.5), both
   opening outward. An end wall another room of the same building stands against (fig.joinL,
   fig.joinR: the GIS hall, the switchroom and the control rooms of an indoor substation) has
   no door: its door moves to the front wall, by that end. A cable trench runs under the rear of the panels, covered in the corridor;
   cables to the transformers leave by sleeves in the back wall, feeder cables by ducts under
   the aisle and the front wall.

   Yard frame: u along the line-up (panel col 0 starts at u = 0), s across it, the panel fronts
   at s = 0 and their backs at s = D; the aisle is at s < 0. Floor level F = 0.3 m. */

import { DEFS, resolveParams } from './library.js';
import { figs, colGrid } from './model.js';
import { isTx, isLow, mvaOf, valuesOf } from './windings.js';
import { safety } from './classes.js';
import { Geo, place, xf, roundedRun, arch, hang } from './geo.js';
import { sealingEnds, cableWays } from './cableends.js';
import { dress, landOn, outside } from './parts/leads.js';
import { bundleN, bundleParts } from './parts/structures.js';
import { Detail, face } from './parts/detail.js';
import { wallRun, louvres } from './parts/buildings.js';
import { fenceOf } from './plot.js';
import { planDucts, drawInside, drawOutside, ductSig } from './gasduct.js';

const D2R = Math.PI / 180;
const r2 = v => Math.round(v * 100) / 100;
export const GEAR = {
  mc: { label: 'Metal-clad, air-insulated, withdrawable breakers', short: 'metal-clad, air-insulated', std: 'IEC 62271-200' },
  gis: { label: 'Gas-insulated, fixed breakers', short: 'gas-insulated', std: 'IEC 62271-200' },
};
export const isIndoor = y => !!y && (y.indoor === 'mc' || y.indoor === 'gis');
// Metal-clad air-insulated gear is made to 40.5 kV; above that an indoor board is gas-insulated
export const gearOf = y => (+y.Um || figs(y).Um) > 40.5 || y.indoor === 'gis' ? 'gis' : 'mc';
export function gearText(y) {
  const g = gearOf(y), c = figs(y);
  if (g === 'gis' && c.Um > 40.5) return 'Gas-insulated, three-phase encapsulated (IEC 62271-203)';
  return GEAR[g].label + ' (' + GEAR[g].std + ')';
}

// The rated currents switchgear is made in (IEC 60059, R10)
const IR = [630, 1250, 1600, 2000, 2500, 3150, 4000];
const ratingUp = I => IR.find(v => v >= I - 1e-6) || 4000;

/* What a bay is in the line-up. A coupler with a disconnector on each of two busbars ties them in
   one bay (a gas-insulated hall with two busbars); one with its breaker on a section and a riser on
   the next is a bus section, as before. */
export function roleOf(bay) {
  if (!bay.inline && bay.kind === 'coupler' && new Set(bay.eq.filter(e => e.type === 'ds' && e.bus).map(e => e.bus)).size > 1) return 'cpl';
  if (bay.inline || bay.kind === 'coupler') return 'sec';
  if (bay.kind === 'tx' && bay.feeds && bay.feeds.w === 'hv') return 'txf';
  if (bay.kind === 'tx' || (bay.feeds && isLow(bay.feeds.w))) return 'inc';
  if (bay.kind === 'vt') return 'vt';
  if (bay.kind === 'spare') return 'spare';
  return 'fdr';
}
export const ROLE = { inc: 'Incomer', txf: 'Transformer feeder', fdr: 'Feeder', sec: 'Bus section', cpl: 'Bus coupler', vt: 'Busbar VT', spare: 'Spare', bt: 'Bus tie', riser: 'Bus riser' };
// What a part is called inside a panel of this gear, for the drawings and the schedule
export function partName(type, gear, hv, duct = null) {
  if (duct && type === 'cse') return 'Busduct module';   // (its circuit leaves to gas-to-air bushings)
  const mc = gear === 'mc';
  return {
    cb: mc ? 'Withdrawable vacuum circuit breaker' : hv ? 'SF6 circuit breaker' : 'Vacuum circuit breaker',
    cbdt: mc ? 'Withdrawable vacuum circuit breaker' : hv ? 'SF6 circuit breaker' : 'Vacuum circuit breaker',
    ds: mc ? 'Isolating truck' : hv ? 'Disconnector and earthing switch' : 'Three-position disconnector',
    es: mc ? 'Earthing switch, cable side' : hv ? 'Fast-acting earthing switch' : 'Earthing (three-position switch)',
    ct: 'Current transformers', vt: mc ? 'Voltage transformers, withdrawable' : 'Voltage transformers, plug-in',
    sa: 'Surge arresters', cse: hv ? 'Cable end module' : 'Cable terminations',
  }[type] || null;
}

/* A panel's outline from the gear, its class and its rated current. pp: phase spacing. */
export function panelSpec(gear, Um, Ir) {
  if (gear === 'mc') {
    if (Um <= 17.5) return { w: Ir <= 1250 ? 0.65 : Ir <= 2000 ? 0.8 : 1.0, D: Ir > 2500 ? 1.39 : 1.34, H: 2.2, Hd: 2.675, pp: 0.21 };
    if (Um <= 24) return { w: Ir <= 1250 ? 0.8 : 1.0, D: 1.56, H: 2.325, Hd: 2.775, pp: 0.275 };
    return { w: Ir <= 1250 ? 1.0 : 1.2, D: Ir > 2500 ? 2.6 : 2.4, H: 2.4, Hd: 2.9, pp: 0.35 };
  }
  if (Um <= 40.5) { const H = Ir <= 1250 ? 2.25 : 2.55; return { w: Ir <= 1250 ? 0.6 : 0.9, D: Um <= 24 ? 1.225 : 1.6, H, Hd: H, pp: Um <= 24 ? 0.15 : 0.19 }; }
  if (Um <= 72.5) return { w: 0.8, D: 4.15, H: 2.9, Hd: 2.9, pp: 0.2, hv: 1 };
  if (Um <= 170) return { w: 1.2, D: 4.8, H: 3.6, Hd: 3.6, pp: 0.3, hv: 1 };
  return { w: 1.5, D: 6.0, H: 4.5, Hd: 4.5, pp: 0.4, hv: 1 };
}

/* The room's own figures: what the reader set in the yard's figures, else the gear's. */
function roomFigs(yard, gear, Um, S) {
  const f = yard.fig || {}, def = gear === 'mc'
    ? { aisle: Um <= 17.5 ? 2.2 : Um <= 24 ? 2.5 : 3.2, rear: 1.0, end: 1.0, room: Math.max(3.5, Math.ceil((S.Hd + 0.6) * 10) / 10) }
    : Um <= 40.5 ? { aisle: 1.5, rear: 0.6, end: 1.0, room: Math.max(3.2, Math.ceil((S.Hd + 0.7) * 10) / 10) }
    : Um <= 72.5 ? { aisle: 2.5, rear: 1.2, end: 1.5, room: 6.0 } : { aisle: 3.0, rear: 1.5, end: 1.5, room: Um <= 170 ? 7.5 : 9.0 };
  const hv = Um > 40.5;
  // (end0: the space at the line-up's start, where it differs; face: no wall in front, another board across the aisle)
  const pick = (k, lo, hi) => isFinite(f[k]) && f[k] > 0 ? Math.max(lo, Math.min(hi, +f[k])) : def[k];
  return { aisle: pick('aisle', 1.0, 8), rear: pick('rear', 0.2, 4), end: pick('end', 0.6, hv ? 20 : 6), end0: f.end0 > 0 ? Math.max(0.6, Math.min(20, +f.end0)) : null, face: +f.face > 0, room: pick('room', S.Hd + 0.3, 15), ext: isFinite(f.ext) && f.ext > 0 ? Math.min(40, +f.ext) : null, joinL: +f.joinL > 0, joinR: +f.joinR > 0,
    // A high-voltage hall's own: how deep its bays are, its busbars at the front of them (else over
    // their backs), and the height of the cable room it stands over (0, a hall on the ground)
    deep: hv && f.deep > 0 ? Math.max(0.8 * S.D, Math.min(2 * S.D, +f.deep)) : null, front: hv && +f.busF > 0, base: hv && f.base > 0 ? Math.max(2.4, Math.min(8, +f.base)) : 0 };
}

/* The line-up: every panel in order along u, its size and rating, the busbar it hangs on, and
   the room round it. Needs the design for the transformers the incomers come from. */
export function lineup(d, yard) {
  const c = figs(yard), gear = gearOf(yard), Um = c.Um, items = new Map((d.items || []).map(it => [it.id, it]));
  const txA = bay => {
    const it = bay.feeds && items.get(bay.feeds.item);
    if (!it || !isTx(it.type) || !it.P) return 0;
    const P = valuesOf(d, it), mva = mvaOf(P, bay.feeds.w), kv = +P[bay.feeds.w] || c.kv;
    return mva > 0 && kv > 0 ? mva * 1000 / (Math.sqrt(3) * kv) : 0;
  };
  const bays = yard.bays.slice().sort((a, b) => a.col - b.col || (a.inline ? 1 : 0) - (b.inline ? 1 : 0));
  // The busbars carry what an incomer brings in, or (on the higher voltage side, fed by its lines)
  // all the transformers it feeds at once
  const inA = Math.max(0, ...bays.filter(b => roleOf(b) === 'inc').map(txA), bays.filter(b => roleOf(b) === 'txf').reduce((a, b) => a + txA(b), 0));
  // (a high-voltage hall's busbars are made for the class's rated current, R10, as an outdoor yard's)
  const Ibus = ratingUp(isFinite((yard.fig || {}).Ir) && yard.fig.Ir > 0 ? +yard.fig.Ir : Math.max(Um > 40.5 ? c.Ir || 1250 : 1250, inA));
  const Ifdr = Math.min(ratingUp(c.Irf || 1250), Ibus);
  const busIds = yard.buses.map(b => b.id);
  const busOf = b => {
    const e = b.eq.find(e => e.bus && busIds.includes(e.bus));
    if (e) return e.bus;
    const B = yard.buses.find(B => (B.from == null || b.col >= B.from) && (B.to == null || b.col <= B.to));
    return (B || yard.buses[0] || {}).id || null;
  };
  const panels = [];
  let u = 0;
  // (gap: a longer piece of busbar in front of a gas-insulated bay, which stands that far off the last)
  const hv0 = Um > 40.5, spare = b => hv0 && b.gap > 0 ? Math.min(20, +b.gap) : 0;
  const add = (bay, role, part, Ir, bus, buses, off = 0) => {
    const sp = panelSpec(gear, Um, Ir);
    if (panels.length) u += off;
    const p = { bay, role, part, Ir, bus, buses: buses || (bus ? [bus] : []), w: sp.w, sp, u0: r2(u), u1: r2(u + sp.w), uc: r2(u + sp.w / 2) };
    u += sp.w;
    panels.push(p);
    return p;
  };
  const tied = b => [...new Set(b.eq.filter(e => e.bus && busIds.includes(e.bus)).map(e => e.bus))];
  const done = new Set();
  for (const bay of bays) {
    if (done.has(bay)) continue;
    const role = roleOf(bay);
    // (sections of two busbars in the same columns: a tie breaker bay each, and one riser bay for both)
    const twins = role === 'sec' && hv0 && bay.inline ? bays.filter(b => b.inline && b.col === bay.col) : [];
    if (twins.length > 1) {
      const ends = twins.map(b => { const cb = b.eq.find(e => e.type === 'cb' || e.type === 'cbdt'), far = b.eq.find(e => e.bus && e.bus !== (cb && cb.bus)); return [(cb && cb.bus) || b.bus || null, (far && far.bus) || null]; });
      const ps = twins.map((b, i) => { done.add(b); return add(b, 'sec', 'bt', Ibus, ends[i][0], null, spare(b)); });
      const R = add(bay, 'sec', 'riser', Ibus, ends[0][1], ends.map(e => e[1]).filter(Boolean), Math.max(0, (+bay.W || 0) - (ps[ps.length - 1].u1 - ps[0].u0) - ps[0].w));
      R.twins = twins;
      ps.forEach((p, i) => { p.riser = R; p.nth = i; });
      continue;
    }
    if (role === 'sec') {
      // The tie breaker on the first section, the riser (an isolating truck) on the second
      const cb = bay.eq.find(e => e.type === 'cb' || e.type === 'cbdt'), far = bay.eq.find(e => e.bus && e.bus !== (cb && cb.bus));
      const b1 = (cb && cb.bus) || bay.bus || busIds[0] || null;
      const b2 = (far && far.bus) || busIds.find(id => id !== b1) || b1;
      const T = add(bay, 'sec', 'bt', Ibus, b1, null, spare(bay));
      T.riser = add(bay, 'sec', 'riser', Ibus, b2, null, hv0 && +bay.W > 0 ? Math.max(0, +bay.W - 2 * T.w) : 0);
      T.nth = 0;
      continue;
    }
    // A panel is as wide as its breaker's rated current: the reader's, else what its circuit needs
    const cb = bay.eq.find(e => e.type === 'cb' || e.type === 'cbdt'), set = cb && cb.P && +cb.P.Ir;
    const Ir = set > 0 ? ratingUp(set) : role === 'inc' ? ratingUp(txA(bay) || Ibus) : role === 'txf' ? Math.max(Ifdr, ratingUp(txA(bay))) : role === 'cpl' ? Ibus : Ifdr;
    add(bay, role, null, Ir, busOf(bay), tied(bay).length ? tied(bay) : null, spare(bay));
  }
  const Lp = r2(u);
  const specs = panels.map(p => p.sp), base = panelSpec(gear, Um, Ifdr);
  const D0 = Math.max(base.D, ...specs.map(s => s.D)), H = Math.max(base.H, ...specs.map(s => s.H)), Hd = Math.max(base.Hd, ...specs.map(s => s.Hd));
  const R = roomFigs(yard, gear, Um, { Hd, D: D0 }), D = R.deep ? r2(R.deep) : D0;
  const ext = R.ext != null ? R.ext : r2(2 * base.w);
  if (R.deep) for (const p of panels) p.D = D;
  const tw = 0.25, F = r2(0.3 + R.base), slab = 0.25;
  const ua = -(R.end0 ?? R.end), ub = r2(Lp + ext + R.end), sa = -R.aisle, sb = r2(D + R.rear);
  const hv = Um > 40.5;
  // The trench under the cable compartments, as far as the back wall; deeper under a high-voltage bay
  // (a hall over a cable room has that room there, its floor at ground level)
  const trench = { s0: r2(gear === 'mc' ? 0.5 * D : hv ? 0.72 * D : D - 0.62), s1: sb, u0: Math.max(ua + 0.3, -0.3), u1: Math.min(ub - 0.3, Lp + ext + 0.3), z: R.base ? 0.15 : r2(F - (hv ? 2.0 : 1.2)) };
  const Hr = r2(F + R.room + slab);
  return {
    c, gear, Um, panels, Lp, D, H, Hd, ext, Ibus, Ifdr, aisle: R.aisle, rear: R.rear, end: R.end, room: R.room, tw, F, slab, Hr, hv, joinL: R.joinL, joinR: R.joinR, base: R.base, front: R.front, face: R.face, end0: R.end0 ?? R.end,
    // (the busbars, the breakers and the cable ends of a high-voltage bay, from its front)
    at: hv ? (R.front ? { bus: 0.11 * D, cb: 0.41 * D, ce: 0.82 * D } : { bus: 0.62 * D, cb: 0.38 * D, ce: 0.86 * D }) : null,
    rows: [...new Set(yard.buses.map(b => b.s))],
    inner: { u0: ua, u1: ub, s0: sa, s1: sb },
    outer: { u0: r2(ua - tw), u1: r2(ub + tw), s0: r2(R.face ? sa : sa - tw), s1: r2(sb + tw) },
    trench,
  };
}

// How high a high-voltage bay's busbar of row i lies, and how big round it is
export function busTube(G, i, sp) {
  const k = sp.H / 2.9, rM = Math.min(0.3, sp.w * 0.36) * Math.max(1, k);
  return G.front ? { z: G.F + (0.45 + 0.5 * i) * k, r: 0.23 * k } : { z: G.F + 2.25 * k - i * 2.15 * rM, r: rM };
}

/* A cable's way through the site's cable trenches (items of type trench or duct), from world point
   a to world point b: the shortest run along the trenches' centre lines, crossing from one to
   another where they meet, with a straight run at each end to the nearest trench. Null when the
   site has no trenches, or the way along them is more than twice the straight line. */
export function trenchRoute(d, a, b) {
  const segs = [];
  for (const it of d.items || []) {
    if ((it.type !== 'trench' && it.type !== 'duct') || !it.P || !(+it.P.L > 0)) continue;
    const t = (+it.rot || 0) * D2R, ux = Math.cos(t), uy = Math.sin(t), h = +it.P.L / 2;
    segs.push({ p: [it.x - ux * h, it.y - uy * h], u: [ux, uy], L: +it.P.L, W: +it.P.W || 0.6, ts: [0, +it.P.L] });
  }
  if (!segs.length) return null;
  const at = (s, t) => [s.p[0] + s.u[0] * t, s.p[1] + s.u[1] * t];
  const proj = (s, q) => Math.max(0, Math.min(s.L, (q[0] - s.p[0]) * s.u[0] + (q[1] - s.p[1]) * s.u[1]));
  const dist = (q, r) => Math.hypot(q[0] - r[0], q[1] - r[1]);
  const links = [];
  // Where two trenches meet: the nearest points of their centre lines (sampled along the shorter)
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
    const A = segs[i], B = segs[j];
    let best = null;
    for (let n = 0, N = Math.max(2, Math.ceil(A.L / 0.5)); n <= N; n++) {
      const ta = A.L * n / N, qa = at(A, ta), tb = proj(B, qa), dd = dist(qa, at(B, tb));
      if (!best || dd < best.d) best = { ta, tb, d: dd };
    }
    if (best.d <= (A.W + B.W) / 2 + 0.6) { A.ts.push(best.ta); B.ts.push(best.tb); links.push([i, best.ta, j, best.tb, best.d]); }
  }
  // The ends: onto the nearest trench
  const near = q => { let m = null; segs.forEach((s, i) => { const t = proj(s, q), dd = dist(q, at(s, t)); if (!m || dd < m.d) m = { i, t, d: dd }; }); return m; };
  const na = near(a), nb = near(b);
  segs[na.i].ts.push(na.t); segs[nb.i].ts.push(nb.t);
  // The graph: a node for every stop on every trench, edges along each and across the links
  const key = (i, t) => i + ':' + Math.round(t * 100), nodes = new Map(), adj = new Map();
  const node = (i, t) => { const k = key(i, t); if (!nodes.has(k)) { nodes.set(k, at(segs[i], t)); adj.set(k, []); } return k; };
  const edge = (k1, k2, w) => { adj.get(k1).push([k2, w]); adj.get(k2).push([k1, w]); };
  segs.forEach((s, i) => {
    const ts = [...new Set(s.ts.map(t => Math.round(t * 100) / 100))].sort((x, y) => x - y);
    for (let n = 0; n + 1 < ts.length; n++) edge(node(i, ts[n]), node(i, ts[n + 1]), ts[n + 1] - ts[n]);
  });
  for (const [i, ta, j, tb, dd] of links) edge(node(i, ta), node(j, tb), dd + 0.01);
  const ka = node(na.i, na.t), kb = node(nb.i, nb.t);
  const D = new Map([[ka, 0]]), prev = new Map(), done = new Set();
  for (;;) {
    let k = null;
    for (const [q, v] of D) if (!done.has(q) && (k === null || v < D.get(k))) k = q;
    if (k === null || k === kb) break;
    done.add(k);
    for (const [q, w] of adj.get(k)) if (!(D.get(q) <= D.get(k) + w)) { D.set(q, D.get(k) + w); prev.set(q, k); }
  }
  if (!D.has(kb)) return null;
  const path = [];
  for (let k = kb; k; k = prev.get(k)) path.unshift(nodes.get(k));
  const pts = [a].concat(path, [b]).filter((q, n, l) => !n || dist(q, l[n - 1]) > 0.05);
  const len = pts.reduce((t, q, n) => n ? t + dist(q, pts[n - 1]) : 0, 0);
  return len > 2 * dist(a, b) + 10 ? null : pts;
}

// Plant whose bushings stand in air, which a panel's cables come up beside (cableends.js)
export const AIR = new Set(['pst', 'reactor', 'capbank', 'hfilter', 'statcom', 'syncon']);
/* The hall's four corners on the site */
export function hallOf(d, yard) {
  const o = lineup(d, yard).outer, at = xf([yard.x, yard.y, 0], yard.rot * D2R);
  return [[o.u0, o.s0], [o.u1, o.s0], [o.u1, o.s1], [o.u0, o.s1]].map(v => at([v[0], v[1], 0]).slice(0, 2));
}

/* The building's outline in the yard frame, and its size, for the generator to place it. */
export function houseOf(G) {
  const o = G.outer;
  return { L: r2(o.u1 - o.u0), W: r2(o.s1 - o.s0), H: r2(G.Hr + 0.6), u0: o.u0, s0: o.s0, u1: o.u1, s1: o.s1 };
}

/* ---- The building ------------------------------------------------------------------------ */
function building(g, G, yard) {
  const { tw, F, slab, Hr, trench: T } = G, { u0: ua, u1: ub, s0: sa, s1: sb } = G.inner, Hp = Hr + 0.6;
  const o = G.outer;
  const lid = q => { if (q) { q.lid = 1; q.noPlan = 1; } return q; };
  // Apron round the building, the floor slab round the trench, the trench under the panels
  g.box((o.u0 + o.u1) / 2, (o.s0 + o.s1) / 2, 0, o.u1 - o.u0 + 2, o.s1 - o.s0 + 2, 0.1, 'conc').only2d = true;
  for (const sd of [-1, 1]) {
    g.box((o.u0 + o.u1) / 2, (sd < 0 ? o.s0 : o.s1) + sd * 0.5, 0, o.u1 - o.u0 + 2, 1, 0.1, 'conc').only3d = true;
    g.box((sd < 0 ? o.u0 : o.u1) + sd * 0.5, (o.s0 + o.s1) / 2, 0, 1, o.s1 - o.s0, 0.1, 'conc').only3d = true;
  }
  const slabBox = (u0, u1, s0, s1) => { if (u1 - u0 > 0.01 && s1 - s0 > 0.01) g.box((u0 + u1) / 2, (s0 + s1) / 2, 0, u1 - u0, s1 - s0, F, 'conc'); };
  if (G.base) cableRoom(g, G);
  else {
  slabBox(o.u0, o.u1, o.s0, T.s0);
  slabBox(o.u0, o.u1, T.s1, o.s1);
  slabBox(o.u0, T.u0, T.s0, T.s1);
  slabBox(T.u1, o.u1, T.s0, T.s1);
  const tb = 0.15, zT = T.z;
  g.box((T.u0 + T.u1) / 2, (T.s0 + T.s1) / 2, zT - tb, T.u1 - T.u0 + 2 * tb, T.s1 - T.s0 + tb, tb, 'trench');
  g.box((T.u0 + T.u1) / 2, T.s0 - tb / 2, zT, T.u1 - T.u0 + 2 * tb, tb, -zT, 'trench');
  for (const u of [T.u0 - tb / 2, T.u1 + tb / 2]) g.box(u, (T.s0 + T.s1) / 2, zT, tb, T.s1 - T.s0, -zT, 'trench');
  // The back wall's footing closes the trench
  g.box((o.u0 + o.u1) / 2, (T.s1 + o.s1) / 2, zT - tb, o.u1 - o.u0, o.s1 - T.s1, -zT + tb, 'conc');
  }
  // Chequer-plate covers over the trench in the corridor behind the panels (and past the line-up's ends)
  for (let u = T.u0; u < T.u1 - 1e-6; u += 1.0) {
    const w = Math.min(1.0, T.u1 - u) - 0.01;
    g.box(u + w / 2 + 0.005, (Math.min(T.s1, G.D + 0.02) + T.s1) / 2, F - 0.03, w, Math.max(0.01, T.s1 - Math.min(T.s1, G.D + 0.02)), 0.03, 'tcov');
  }
  for (const [u0, u1] of [[T.u0, -0.01], [G.Lp + 0.01, T.u1]]) if (u1 - u0 > 0.05) g.box((u0 + u1) / 2, (T.s0 + G.D) / 2, F - 0.03, u1 - u0, G.D - T.s0, 0.03, 'tcov');

  // Doors: the equipment double door in the left end wall on the aisle, an exit in the right one;
  // a long room has a third door in the front wall (IEC 61936-1: escape routes, doors opening out)
  const wMax = Math.max(...G.panels.map(p => p.w), 0.8), aisleMid = sa + G.aisle / 2;
  const big = r2(Math.min(G.aisle - 0.3 + (G.D > 2.5 ? G.D : 0), Math.max(1.8, wMax + 0.6, G.hv ? 3.0 : 0)));
  const bigHead = r2(F + Math.min(G.room - 0.2, Math.max(2.7, G.H + 0.4)));
  const bigA = Math.max(sa + 0.2, Math.min(aisleMid - big / 2, sb - 0.2 - big));
  const endL = [{ a: bigA, b: bigA + big, type: 'door', head: bigHead, leaves: 2, side: -1 }];
  const endR = [{ a: aisleMid - 0.5, b: aisleMid + 0.5, type: 'door', head: F + 2.1, side: 1, hinge: 'a' }];
  const front = [], back = [];
  const Lin = ub - ua;
  // (an end wall another room stands against: its door in the front wall, by that end)
  if (G.joinL) { endL.length = 0; front.push({ a: ua + 0.6, b: ua + 0.6 + Math.min(big, Lin / 3), type: 'door', head: bigHead, leaves: 2, side: -1 }); }
  if (G.joinR) { endR.length = 0; front.push({ a: ub - 1.6, b: ub - 0.6, type: 'door', head: F + 2.1, side: -1, hinge: 'b' }); }
  // (a hall over a cable room: its plant comes in by the room below and up the hatch in the floor, and
  // both ways out are by stairs down the end walls)
  if (G.base && !G.joinL) { endL.length = 0; endL.push({ a: aisleMid - 0.5, b: aisleMid + 0.5, type: 'door', head: F + 2.1, side: -1, hinge: 'a' }); }
  if (Lin > 24 && !G.base) front.push({ a: (ua + ub) / 2 - 0.5, b: (ua + ub) / 2 + 0.5, type: 'door', head: F + 2.1, side: -1, hinge: 'a' });
  if (G.face) front.length = 0;   // (no wall there: the board across the aisle has the doors of its own ends)
  // Ventilation: low louvres in the front wall, high ones in the back (natural, cross flow)
  const nv = Math.max(1, Math.floor(Lin / 6));
  for (let i = 0; i < nv; i++) {
    const uc = ua + Lin * (i + 0.5) / nv;
    if (!G.face && !front.some(q => uc + 0.6 > q.a - 0.3 && uc - 0.6 < q.b + 0.3)) front.push({ a: uc - 0.5, b: uc + 0.5, type: 'win', sill: F + 0.3, head: F + 0.9, side: -1, m: 'door', vent: 1 });
    back.push({ a: uc - 0.5, b: uc + 0.5, type: 'win', sill: F + G.room - 1.1, head: F + G.room - 0.5, side: 1, m: 'door', vent: 1 });
  }
  // The arc gas duct leaves the room through the right end wall (the back wall, where another
  // room stands against that end)
  if (G.gear === 'mc' && !G.joinR) endR.push({ a: r2(0.35 * G.D), b: r2(0.95 * G.D), type: 'win', sill: F + G.H, head: F + G.Hd, side: 1, m: 'paintd' });
  if (G.gear === 'mc' && G.joinR && G.panels.length) back.push({ a: r2(G.Lp - 0.7), b: r2(G.Lp - 0.1), type: 'win', sill: F + G.H, head: F + G.Hd, side: 1, m: 'paintd' });
  if (!G.face) wallRun(g, 'x', sa - tw / 2, o.u0, o.u1, tw, F, Hp, front);
  wallRun(g, 'x', sb + tw / 2, o.u0, o.u1, tw, F, Hp, back);
  wallRun(g, 'y', ua - tw / 2, sa, sb, tw, F, Hp, endL);
  wallRun(g, 'y', ub + tw / 2, sa, sb, tw, F, Hp, endR);
  for (const q of front.concat(back)) if (q.vent) louvres(g, 'x', (q.a + q.b) / 2, back.includes(q) ? sb + tw + 0.02 : sa - tw - 0.02, q.sill, q.b - q.a, q.head - q.sill);
  // Roof slab in bays (as it is poured), the coping on the parapet
  const nu = Math.max(1, Math.ceil((ub - ua) / 5)), ns = Math.max(1, Math.ceil((sb - sa) / 5));
  for (let i = 0; i < nu; i++) for (let j = 0; j < ns; j++) lid(g.box(ua + (ub - ua) * (i + 0.5) / nu, sa + (sb - sa) * (j + 0.5) / ns, Hr - slab, (ub - ua) / nu, (sb - sa) / ns, slab, 'roof'));
  for (const [u, v, du, dv] of [...(G.face ? [] : [[(o.u0 + o.u1) / 2, o.s0 + tw / 2, o.u1 - o.u0, tw + 0.06]]), [(o.u0 + o.u1) / 2, o.s1 - tw / 2, o.u1 - o.u0, tw + 0.06], [o.u0 + tw / 2, (sa + sb) / 2, tw + 0.06, sb - sa], [o.u1 - tw / 2, (sa + sb) / 2, tw + 0.06, sb - sa]]) lid(g.box(u, v, Hp, du, dv, 0.06, 'conc'));
  // Steps at the doors
  if (G.base) { if (endL.length) stairs(g, o.u0, -1, aisleMid, F, o); if (endR.some(q => q.type === 'door')) stairs(g, o.u1, 1, aisleMid, F, o); }
  else {
  for (const q of endL) g.box(o.u0 - 0.5, (q.a + q.b) / 2, 0.1, 1.0, q.b - q.a + 0.4, 0.1, 'conc');
  for (const q of endR.filter(q => q.type === 'door')) g.box(o.u1 + 0.5, (q.a + q.b) / 2, 0.1, 1.0, q.b - q.a + 0.4, 0.1, 'conc');
  for (const q of front.filter(q => q.type === 'door')) g.box((q.a + q.b) / 2, o.s0 - 0.5, 0.1, q.b - q.a + 0.4, 1.0, 0.1, 'conc');
  }
  // Earth bar round the room at skirting height, lights in rows over the aisle (3D only)
  const dt = new Detail(g), zE = F + 0.3;
  for (const [u0, u1, s] of [...(G.face ? [] : [[ua, ub, sa + 0.03]]), [ua, ub, sb - 0.03]]) dt.box((u0 + u1) / 2, s, zE, u1 - u0, 0.006, 0.05, 'cu');
  for (const [u, s0, s1] of [[ua + 0.03, sa, sb], [ub - 0.03, sa, sb]]) dt.box(u, (s0 + s1) / 2, zE, 0.006, s1 - s0, 0.05, 'cu');
  for (let u = ua + 1.5; u < ub - 1; u += 3) lid(dt.box(u, aisleMid, Hr - slab - 0.08, 1.25, 0.18, 0.08, 'sign'));
  // An overhead travelling crane in a high-voltage hall: rails on the long walls, the bridge
  if (G.hv) {
    const zr = F + G.room - 1.0;
    for (const s of [sa + 0.25, sb - 0.25]) g.box((ua + ub) / 2, s, zr, ub - ua, 0.3, 0.4, 'galv').noPlan = 1;
    const ub0 = ua + 1.6;
    g.box(ub0, (sa + sb) / 2, zr + 0.4, 0.5, sb - sa - 0.1, 0.55, 'warn').noPlan = 1;
    g.box(ub0, (sa + sb) / 2, zr + 0.05, 0.7, 0.7, 0.35, 'warn').noPlan = 1;
    dt.cylAx([ub0, (sa + sb) / 2, zr + 0.05], [ub0, (sa + sb) / 2, zr - 1.2], 0.01, 'steelw');
    dt.box(ub0, (sa + sb) / 2, zr - 1.3, 0.15, 0.15, 0.12, 'warn');
  }
  // The plan cut: the room's name in its aisle is the yard's title
  return { endL, endR, front, back };
}

/* The cable room under a gas-insulated hall: its walls and doors at ground level, the hall's floor
   over it with the slot the cables come up by, and at one end the hatch the bays are lifted in by. */
function cableRoom(g, G) {
  const { tw, F, trench: T } = G, { u0: ua, u1: ub, s0: sa, s1: sb } = G.inner, o = G.outer, z0 = T.z, t = 0.25;
  g.box((o.u0 + o.u1) / 2, (o.s0 + o.s1) / 2, 0, o.u1 - o.u0, o.s1 - o.s0, z0, 'conc').noPlan = 1;
  const free = T.u0 - ua - 1.2, hs0 = Math.max(sa + 0.4, 0.25 * G.D), H = free > 2.4 && !G.joinL ? { u0: ua + 0.3, u1: ua + 0.3 + Math.min(4.95, free), s0: hs0, s1: Math.min(sb - 0.4, hs0 + 4.3) } : null;
  const flr = (u0, u1, s0, s1) => { if (u1 - u0 > 0.01 && s1 - s0 > 0.01) g.box((u0 + u1) / 2, (s0 + s1) / 2, F - t, u1 - u0, s1 - s0, t, 'conc'); };
  flr(T.u0, T.u1, o.s0, T.s0); flr(T.u0, T.u1, T.s1, o.s1); flr(T.u1, o.u1, o.s0, o.s1);
  if (H) {
    flr(o.u0, T.u0, o.s0, H.s0); flr(o.u0, T.u0, H.s1, o.s1); flr(o.u0, H.u0, H.s0, H.s1); flr(H.u1, T.u0, H.s0, H.s1);
    // Its guard rails, taken out when something is lifted
    for (const z of [0.55, 1.1]) for (const [a, b] of [[[H.u0, H.s0], [H.u1, H.s0]], [[H.u1, H.s0], [H.u1, H.s1]], [[H.u1, H.s1], [H.u0, H.s1]], [[H.u0, H.s1], [H.u0, H.s0]]]) g.cylAx([a[0], a[1], F + z], [b[0], b[1], F + z], 0.02, 'warn').noPlan = z < 1 ? 1 : undefined;
    for (const [u, s] of [[H.u0, H.s0], [H.u1, H.s0], [H.u1, H.s1], [H.u0, H.s1]]) g.cyl(u, s, F, 0.025, 1.1, 'warn').noPlan = 1;
  } else flr(o.u0, T.u0, o.s0, o.s1);
  // The walls: a door the bays come in by under the hatch, and one out at the far end
  const w = Math.min(3.6, sb - sa - 1), mid = H ? (H.s0 + H.s1) / 2 : (sa + sb) / 2, big = Math.max(sa + 0.2, Math.min(sb - 0.2 - w, mid - w / 2)), head = Math.min(F - t - 0.2, z0 + 3.4);
  wallRun(g, 'x', sa - tw / 2, o.u0, o.u1, tw, z0, F, []);
  wallRun(g, 'x', sb + tw / 2, o.u0, o.u1, tw, z0, F, []);
  wallRun(g, 'y', ua - tw / 2, sa, sb, tw, z0, F, G.joinL ? [] : [{ a: big, b: big + w, type: 'door', head, leaves: 2, side: -1 }]);
  wallRun(g, 'y', ub + tw / 2, sa, sb, tw, z0, F, G.joinR ? [] : [{ a: sb - 1.6, b: sb - 0.6, type: 'door', head: z0 + 2.1, side: 1, hinge: 'a' }]);
}
// A steel escape stair down an end wall at u, from the door in it at s = sm: a landing and a flight
function stairs(g, u, dir, sm, F, o) {
  const w = 1.1, uc = u + dir * (0.05 + w / 2), n = Math.max(2, Math.round(F / 0.18)), go = 0.25, rise = F / n, s0 = sm + 0.7, run = (n - 1) * go;
  const dt = new Detail(g), np = q => { if (q) q.noPlan = 1; return q; };
  g.box(uc, sm, F - 0.06, w, 1.4, 0.06, 'galv');
  for (let i = 1; i < n; i++) g.box(uc, s0 + (i - 0.5) * go, F - i * rise - 0.04, w, go - 0.02, 0.04, 'galv');
  for (const e of [-1, 1]) {
    const x = uc + e * w / 2;
    np(g.tube([[x, s0, F - 0.1], [x, s0 + run, rise - 0.05]], 0.05, 'galv'));
    if (e === dir) {
      for (const h of [0.55, 1.05]) np(g.tube([[x, sm - 0.7, F + h], [x, s0, F + h], [x, s0 + run, rise + h]], 0.02, 'galv'));
      for (let k = 0; k <= 4; k++) np(dt.cylAx([x, s0 + run * k / 4, F - (F - rise) * k / 4], [x, s0 + run * k / 4, F - (F - rise) * k / 4 + 1.05], 0.02, 'galv'));
    }
    for (const s of [sm - 0.6, s0]) np(g.box(x, s, 0, 0.1, 0.1, F - 0.06, 'galv'));
  }
  g.box(uc, s0 + run + 0.4, 0, w + 0.3, 0.9, 0.12, 'conc');
}

/* ---- Panels ------------------------------------------------------------------------------ */
/* One panel, in the yard frame (u along the line-up, s back from its front at 0, z from the
   floor). own(type) is the id of the bay's element of that type (its internals belong to it,
   so picking a breaker truck picks the breaker), or null. Returns where its cables start. */
function mcPanel(g, p, G, own, bus) {
  const sp = p.sp, w = p.w, D = G.D, H = sp.H, kz = H / 2.2, F = G.F, t = 0.012;
  const X = x => p.uc + x, dt = new Detail(g);
  const mk = (q, o) => { if (q && o) q.o = o; return q; };
  const np = q => { if (q) q.noPlan = 1; return q; };
  const zLV = F + H - 0.705 * kz, z0 = F + 0.645 * kz, sc = 0.55 * D;
  const zu = z0 + 0.74 * (zLV - z0), zl = z0 + 0.27 * (zLV - z0), zb0 = (zu + zl) / 2 + 0.04, zbb = zb0 + 0.55 * (F + H - zb0);
  const pp = Math.min(sp.pp, (w - 0.16) / 2.4), xs = [-pp, 0, pp];
  const sbk = [0.32, 0.5, 0.68].map(f => sc + (D - sc) * f);
  // Enclosure: side, back and roof plates, base frame, the segregation inside (IEC 62271-200 PM partitions)
  for (const sg of [-1, 1]) np(g.box(X(sg * (w / 2 - t / 2)), D / 2, F, t, D, H, 'paint'));
  np(g.box(X(0), D - t / 2, F, w - 2 * t, t, H, 'paint'));
  np(g.box(X(0), D / 2, F + H - t, w - 2 * t, D, t, 'paint'));
  for (const s of [0.05, D - 0.05]) np(g.box(X(0), s, F - 0.02, w, 0.08, 0.02, 'steelw'));
  np(g.box(X(0), sc, z0, w - 2 * t, t, zLV - z0, 'paint'));                    // breaker compartment's back, with the spouts
  np(g.box(X(0), sc / 2, z0 - t, w - 2 * t, sc, t, 'paint'));                  // its floor
  np(g.box(X(0), 0.45 * D / 2, zLV, w - 2 * t, 0.45 * D, t, 'paint'));         // low-voltage compartment floor
  np(g.box(X(0), 0.45 * D, zLV, w - 2 * t, t, F + H - zLV, 'paint'));          // and back
  np(g.box(X(0), (sc + D) / 2, zb0, w - 2 * t, D - sc, t, 'paint'));          // busbar compartment floor
  np(g.box(X(0), (sc + D) / 2, F, w - 2 * t, D - sc, t, 'alu'));               // cable gland plate
  // Front: three doors (low-voltage, breaker, cable compartment) and their fittings
  for (const [za, zb] of [[zLV, F + H - 0.005], [z0, zLV - 0.005], [F + 0.03, z0 - 0.005]]) np(g.box(X(0), -0.01, za, w - 0.008, 0.02, zb - za, 'paint'));
  const fc = face(g, [X(0), -0.02, 0], [0, -1, 0]), ins = fc.panel;
  ins(0, F + H - 0.08, w * 0.6, 0.05, 0, 0.004, 'sign');                               // panel nameplate
  ins(-w * 0.12, zLV + 0.22 * kz, 0.18, 0.24, 0, 0.05, 'steelw');                     // protection relay
  ins(-w * 0.12, zLV + 0.32 * kz, 0.12, 0.08, 0.05, 0.004, 'glass');
  for (let i = 0; i < 3; i++) ins(w * 0.18 + (i - 1) * 0.045, zLV + 0.48 * kz, 0.03, 0.03, 0, 0.015, i ? 'indO' : 'indC');
  ins(w * 0.2, zLV + 0.2 * kz, 0.06, 0.06, 0, 0.03, 'steelw');                        // local/remote switch
  if (own('cb') || own('ds') || own('vt')) ins(0, z0 + 0.42 * (zLV - z0), Math.min(0.26, w * 0.4), 0.18, 0, 0.006, 'glass');   // inspection window
  ins(w * 0.38, z0 + 0.3 * (zLV - z0), 0.03, 0.18, 0, 0.04, 'alu');                    // door handle
  ins(0, z0 + 0.12 * (zLV - z0), 0.022, 0.12, 0, 0.004, 'steelw');                    // mimic
  ins(0, F + 0.35 * kz, 0.022, (z0 - F) * 0.5, 0, 0.004, 'steelw');
  ins(-w * 0.25, F + 0.3 * kz, 0.05, 0.05, 0, 0.02, 'steelw');                         // earthing switch operating slot
  ins(w * 0.38, F + 0.3 * kz, 0.03, 0.14, 0, 0.04, 'alu');
  // Plan: the footprint and the breaker compartment's back wall
  const ft = g.box(X(0), D / 2, F, w - 0.01, D, H, 'paint'); ft.planOnly = 1;
  g.tube([[X(-w / 2 + 0.02), sc, F + H + 0.01], [X(w / 2 - 0.02), sc, F + H + 0.01]], 0.004, 'sym').planOnly = 1;
  // Spouts: epoxy bushings through the compartment's back wall, upper to the busbars, lower to the cables
  for (const x of xs) for (const z of [zu, zl]) np(g.cylAx([X(x), sc - 0.01, z], [X(x), sc + 0.14, z], 0.042, 'poly'));
  // The busbar branch from each main bar down to its upper spout
  if (bus) xs.forEach((x, k) => np(g.tube([[X(x), sc + 0.14, zu], [X(x), sbk[k], zu], [X(x), sbk[k], zbb]], 0.012, 'cu')));
  // The truck in the breaker compartment
  const truck = (o, kind) => {
    mk(np(g.box(X(0), 0.08 + (sc - 0.16) / 2, z0 + 0.005, w - 0.12, sc - 0.16, 0.06, 'steelw')), o);
    for (const sg of [-1, 1]) for (const s of [0.16, sc - 0.16]) mk(dt.cylAx([X(sg * (w / 2 - 0.08)), s, z0 + 0.04], [X(sg * (w / 2 - 0.1)), s, z0 + 0.04], 0.035, 'rubber'), o);
    if (kind === 'cb') {
      mk(np(g.box(X(0), 0.2, z0 + 0.065, w - 0.16, 0.26, 0.7 * (zLV - z0), 'paintd')), o);       // operating mechanism
      mk(dt.box(X(0), 0.065, z0 + 0.35 * (zLV - z0), 0.12, 0.004, 0.06, 'sign'), o);
      for (const x of xs) {
        mk(np(g.cyl(X(x), sc - 0.24, z0 + 0.065, 0.058, zu - z0 + 0.04 - 0.065, 'poly')), o);  // embedded pole: the vacuum interrupter in epoxy
        for (const z of [zu, zl]) {
          mk(np(g.cylAx([X(x), sc - 0.24, z], [X(x), sc - 0.02, z], 0.02, 'cu')), o);
          mk(np(g.cylAx([X(x), sc - 0.07, z], [X(x), sc - 0.005, z], 0.032, 'alu')), o);      // tulip isolating contact
        }
      }
    } else if (kind === 'ds') {
      // An isolating truck: links from the lower spouts to the upper
      mk(np(g.box(X(0), 0.2, z0 + 0.065, w - 0.16, 0.2, 0.3 * (zLV - z0), 'paintd')), o);
      for (const x of xs) {
        mk(np(g.tube([[X(x), sc - 0.02, zl], [X(x), sc - 0.18, zl], [X(x), sc - 0.18, zu], [X(x), sc - 0.02, zu]], 0.02, 'cu')), o);
        for (const z of [zu, zl]) mk(np(g.cylAx([X(x), sc - 0.07, z], [X(x), sc - 0.005, z], 0.032, 'alu')), o);
        mk(np(g.cyl(X(x), sc - 0.18, z0 + 0.065, 0.03, zl - z0 - 0.065, 'poly')), o);
      }
    } else if (kind === 'vt') {
      // A withdrawable voltage transformer truck with its fuses (busbar VT)
      for (const x of xs) {
        mk(np(g.box(X(x), sc - 0.3, z0 + 0.065, Math.min(0.15, pp * 0.8), 0.22, 0.3 * kz, 'poly')), o);
        mk(np(g.cylAx([X(x), sc - 0.24, z0 + 0.065 + 0.3 * kz], [X(x), sc - 0.24, zu - 0.03], 0.024, 'porcg')), o);
        mk(np(g.cylAx([X(x), sc - 0.24, zu], [X(x), sc - 0.02, zu], 0.018, 'cu')), o);
        mk(np(g.cylAx([X(x), sc - 0.07, zu], [X(x), sc - 0.005, zu], 0.03, 'alu')), o);
      }
    }
  };
  if (own('cb')) truck(own('cb'), 'cb');
  else if (own('ds')) truck(own('ds'), 'ds');
  else if (p.role === 'vt' && own('vt')) truck(own('vt'), 'vt');
  // Busbar compartment between panels: the bars pass through epoxy bushing plates in the side walls
  if (bus) xs.forEach((x, k) => np(g.box(X(-w / 2 + t), sbk[k], zbb - 0.06, 0.03, 0.06, 0.12, 'poly')));
  // Cable compartment
  const zlug = F + 0.6 * kz, sCab = sc + 0.58 * (D - sc), out = { cables: [] };
  const lower = p.role === 'inc' || p.role === 'txf' || p.role === 'fdr' || (p.role === 'spare' && own('cse'));
  if (p.part === 'bt' || p.part === 'riser') {
    // The tie: from the breaker's lower spouts back, down and across into the riser panel
    xs.forEach((x, k) => {
      const zr = zl - 0.1 - 0.1 * k, dir = p.part === 'bt' ? 1 : -1, reach = (w / 2 + 0.02) * dir;
      np(g.tube([[X(x), sc + 0.14, zl], [X(x), sbk[k], zl], [X(x), sbk[k], zr], [X(reach), sbk[k], zr]], 0.012, 'cu'));
    });
  }
  if (lower) {
    const nc = p.nc || 1;
    xs.forEach((x, k) => {
      np(g.tube([[X(x), sc + 0.14, zl], [X(x), sCab, zl], [X(x), sCab, zlug]], 0.012, 'cu'));
      if (own('ct')) mk(np(g.box(X(x), sc + 0.27, zl - 0.1, Math.min(0.14, pp * 0.75), 0.15, 0.2, 'tank')), own('ct'));
      // Cable terminations: nc cables a phase, one behind the other on the connection bar
      const ss = Array.from({ length: nc }, (_, i) => sCab + (i - (nc - 1) / 2) * Math.min(0.09, (D - sc - 0.2) / Math.max(1, nc)));
      np(g.box(X(x), (Math.min(...ss) + Math.max(...ss)) / 2, zlug - 0.03, 0.05, Math.max(0.05, Math.max(...ss) - Math.min(...ss) + 0.05), 0.04, 'cu'));
      for (const s of ss) {
        mk(np(g.cyl(X(x), s, F + 0.1, 0.03, zlug - 0.04 - F - 0.1, 'rubber')), own('cse'));
        out.cables.push({ k, at: [X(x), s, F + 0.1] });
      }
      if (own('sa')) {
        const sa = own('sa'), s = Math.min(D - 0.08, sCab + 0.16);
        mk(np(g.cyl(X(x), s, F + 0.1, 0.035, 0.28 * kz, 'poly')), sa);
        mk(np(g.tube([[X(x), s, F + 0.1 + 0.28 * kz], [X(x), s, zlug - 0.03], [X(x), sCab, zlug - 0.03]], 0.008, 'cu')), sa);
      }
    });
    if (own('es')) {
      // The cable earthing switch: a shaft across the panel and its blades, shown open
      const es = own('es'), se = D - 0.09, ze = zlug + 0.06;
      mk(np(g.cylAx([X(-w / 2 + t), se, ze], [X(w / 2 - t), se, ze], 0.016, 'steelw')), es);
      for (const x of xs) mk(np(g.cylAx([X(x), se, ze], [X(x), se - 0.04, ze + 0.2 * kz], 0.009, 'cu')), es);
      for (const x of xs) mk(np(g.box(X(x), sCab + 0.03, zlug + 0.01, 0.03, 0.03, 0.03, 'cu')), es);
    }
    if (own('vt') && p.role !== 'vt') {
      // A line VT, fixed, with its fuses, in the bottom front of the panel
      const vt = own('vt');
      for (const x of xs) {
        mk(np(g.box(X(x), 0.3 * D, F, Math.min(0.14, pp * 0.75), 0.2, 0.06 + 0.28 * kz, 'poly')), vt);
        mk(np(g.cylAx([X(x), 0.3 * D, F + 0.06 + 0.28 * kz], [X(x), 0.3 * D, z0], 0.02, 'porcg')), vt);
      }
    }
  }
  // An arc gas duct section on top (the line-up's duct runs on from panel to panel)
  np(g.box(X(0), 0.65 * D, F + H, w, 0.6 * D, sp.Hd - H, 'paintd'));
  for (const s of [0.42 * D, 0.88 * D]) dt.box(X(0), s, F + sp.Hd, w - 0.06, 0.06, 0.01, 'steelw');
  return out;
}

/* A gas-insulated panel to 40.5 kV: the breaker and three-position switch in a stainless tank
   filled with gas, the busbars in their own tank on top at the back, plug-in cable connections
   (inner cone, IEC 60137) in the cable compartment under it, ring-core CTs on the bushings.  */
function gisPanel(g, p, G, own, bus) {
  const sp = p.sp, w = p.w, D = G.D, H = sp.H, F = G.F, t = 0.01, kz = H / 2.25;
  const X = x => p.uc + x, dt = new Detail(g);
  const mk = (q, o) => { if (q && o) q.o = o; return q; };
  const np = q => { if (q) q.noPlan = 1; return q; };
  const pp = Math.min(sp.pp, (w - 0.12) / 2.4), xs = [-pp, 0, pp];
  const sT0 = 0.3, sT1 = D - 0.42, zT0 = F + 0.72 * kz, zT1 = F + H - 0.62 * kz;
  const sB = D - 0.24, zB = F + H - 0.3 * kz;
  for (const sg of [-1, 1]) np(g.box(X(sg * (w / 2 - t / 2)), D / 2, F, t, D, H, 'paint'));
  np(g.box(X(0), D - t / 2, F, w - 2 * t, t, H, 'paint'));
  np(g.box(X(0), D / 2, F + H - t, w - 2 * t, D, t, 'paint'));
  np(g.box(X(0), -0.01, F + H - 0.6 * kz, w - 0.008, 0.02, 0.6 * kz, 'paint'));     // low-voltage compartment door
  np(g.box(X(0), -0.01, zT0 - 0.05, w - 0.008, 0.02, zT1 - zT0 + 0.1, 'paintd'));     // operating front, the mimic
  np(g.box(X(0), -0.01, F + 0.03, w - 0.008, 0.02, zT0 - F - 0.1, 'paint'));         // cable compartment cover
  np(g.box(X(0), (0.6 * D) / 2, F + H - 0.6 * kz, w - 2 * t, 0.6 * D, t, 'paint'));
  const fc = face(g, [X(0), -0.02, 0], [0, -1, 0]), ins = fc.panel;
  ins(0, F + H - 0.08, w * 0.6, 0.05, 0, 0.004, 'sign');
  ins(-w * 0.15, F + H - 0.42 * kz, 0.16, 0.2, 0, 0.05, 'steelw');
  ins(-w * 0.15, F + H - 0.34 * kz, 0.11, 0.07, 0.05, 0.004, 'glass');
  ins(0, zT0 + 0.15, 0.02, zT1 - zT0 - 0.3, 0, 0.004, 'steelw');
  for (const [z, m] of [[zT0 + 0.55 * (zT1 - zT0), 'indC'], [zT0 + 0.3 * (zT1 - zT0), 'indO']]) { ins(-w * 0.2, z, 0.05, 0.05, 0, 0.012, m); ins(w * 0.2, z, 0.04, 0.04, 0, 0.02, 'steelw'); }
  ins(w * 0.28, zT1 - 0.1, 0.05, 0.05, 0, 0.012, 'warn');                              // gas density indicator
  const ft = g.box(X(0), D / 2, F, w - 0.01, D, H, 'paint'); ft.planOnly = 1;
  g.tube([[X(-w / 2 + 0.02), sT1, F + H + 0.01], [X(w / 2 - 0.02), sT1, F + H + 0.01]], 0.004, 'sym').planOnly = 1;
  // The switching tank: vacuum interrupters and the three-position switch inside
  const tankO = own('cb') || own('ds') || own('vt') || null;
  if (p.role !== 'spare' || tankO) {
    mk(np(g.box(X(0), (sT0 + sT1) / 2, zT0, w - 0.06, sT1 - sT0, zT1 - zT0, 'steelw')), tankO);
    if (own('cb')) for (const x of xs) {
      mk(np(g.cyl(X(x), sT0 + 0.38 * (sT1 - sT0), zT0 + 0.12, 0.05, 0.5 * (zT1 - zT0), 'poly')), own('cb'));
      mk(np(g.box(X(x), (0.05 + sT0) / 2, zT0 + 0.3 * (zT1 - zT0), 0.04, sT0 - 0.05, 0.25, 'steelw')), own('cb'));     // its mechanism rod
    }
    const ds = own('ds') || own('es') || own('cb');
    for (const x of xs) mk(np(g.cylAx([X(x), sT1 - 0.1, zT1 - 0.12], [X(x), sT1 - 0.1, zT1 - 0.32], 0.025, 'cu')), ds);   // three-position switch
    for (const x of xs) np(g.tube([[X(x), sT0 + 0.38 * (sT1 - sT0), zT0 + 0.12 + 0.5 * (zT1 - zT0)], [X(x), sT1 - 0.1, zT1 - 0.32]], 0.012, 'cu'));
  }
  // The busbar tank on top at the back (its bars are drawn with the busbar)
  if (bus) {
    for (const x of xs) np(g.tube([[X(x), sT1 - 0.1, zT1 - 0.12], [X(x), sT1 - 0.1, zB - 0.12], [X(x), sB, zB - 0.12], [X(x), sB, zB]], 0.012, 'cu'));
  }
  // The cable compartment under the busbar tank: inner-cone bushings, plugs and cables
  const out = { cables: [] }, nc = p.nc || 1;
  const lower = p.role === 'inc' || p.role === 'txf' || p.role === 'fdr' || (p.role === 'spare' && own('cse'));
  if (p.part === 'bt' || p.part === 'riser') {
    xs.forEach((x, k) => { const zr = zT0 - 0.12 - 0.08 * k, dir = p.part === 'bt' ? 1 : -1; np(g.tube([[X(x), sT0 + 0.38 * (sT1 - sT0), zT0 + 0.12], [X(x), sT0 + 0.38 * (sT1 - sT0), zr], [X(dir * (w / 2 + 0.02)), sT0 + 0.38 * (sT1 - sT0), zr]], 0.012, 'cu')); });
  }
  if (lower) xs.forEach((x, k) => {
    const sC = sT1 - 0.12;
    for (let i = 0; i < nc; i++) {
      const s = sC + (i - (nc - 1) / 2) * 0.14 * (nc > 1 ? 1 : 0), xx = x;
      mk(np(g.cylAx([X(xx), s, zT0], [X(xx), s, zT0 - 0.12], 0.04, 'poly')), own('cse'));
      mk(np(g.box(X(xx), s, zT0 - 0.42, 0.09, 0.09, 0.3, 'rubber')), own('cse'));            // the T-plug
      out.cables.push({ k, at: [X(xx), s, zT0 - 0.42] });
      if (own('sa')) mk(np(g.cylAx([X(xx), s - 0.05, zT0 - 0.27], [X(xx), s - 0.3, zT0 - 0.27], 0.035, 'rubber')), own('sa'));
    }
    if (own('ct')) mk(np(g.ring(X(x), sC, zT0 - 0.06, 0.07, 0.025, 'tank')), own('ct'));
  });
  if (own('vt')) {
    // A plug-in voltage transformer: on the busbar in a VT panel, on the cable side in an incomer
    const vt = own('vt'), onBus = p.role === 'vt';
    for (const x of xs) mk(np(g.cyl(X(x), onBus ? D * 0.45 : sT1 - 0.12, onBus ? zT1 : F + 0.08, 0.06, onBus ? 0.35 * kz : 0.32 * kz, 'tank')), vt);
  }
  // Pressure relief duct at the back, low (gas from an internal arc goes down and out)
  np(g.box(X(0), D - 0.06, F + 0.05, w - 0.04, 0.1, 0.5 * kz, 'paintd'));
  for (const sg of [-1, 1]) dt.box(X(sg * (w / 2 - 0.004)), sT1 + 0.08, zB - 0.04, 0.008, 0.06, 0.06, 'steelw');
  return out;
}

/* A gas-insulated bay at 52 kV and over: three-phase encapsulated aluminium modules on a steel
   frame, the busbar module across the bays at the top, the breaker standing beside it, the cable
   end module at the back over the cable basement, the local control cubicle at the front. */
function hvGisBay(g, p, G, own, bus) {
  const sp = p.sp, w = p.w, D = G.D, F = G.F, k = sp.H / 2.9;
  const X = x => p.uc + x, dt = new Detail(g);
  const mk = (q, o) => { if (q && o) q.o = o; return q; };
  const np = q => { if (q) q.noPlan = 1; return q; };
  const sCB = G.at.cb, sBus = G.at.bus, sCE = G.at.ce, rM = Math.min(0.3, w * 0.36) * Math.max(1, k), front = G.front;
  // Its busbars, by their row; the riser of two sections has one from each
  const tubes = p.buses.map(id => { const u = G.busRow(id); return Object.assign({ id, i: u }, busTube(G, u, sp)); });
  const zl = front ? F + 1.27 * k : F + 0.6 * k;                                   // the way back from the breaker
  // Local control cubicle at the front (over the busbars, where they lie there)
  const zc = front ? F + (0.45 + 0.5 * (Math.max(1, G.rows.length) - 1) + 0.3) * k : F, hc = front ? Math.max(1.0, F + 2.2 * k - zc) : 2.2;
  np(g.box(X(0), 0.3, zc, w - 0.08, 0.6, hc, 'paint'));
  const fc = face(g, [X(0), -0.005, 0], [0, -1, 0]), zf = front ? zc - F - 0.75 : 0;
  fc.panel(0, F + 1.2 + zf, w * 0.6, front ? 0.3 : 0.6, 0, 0.004, 'paintd');
  fc.panel(0, F + 1.65 + zf, w * 0.3, 0.12, 0, 0.004, 'glass');
  for (const [z, m] of [[F + 1.0, 'indC'], [F + 0.9, 'indO']]) fc.panel(-w * 0.2, z + zf, 0.05, 0.05, 0, 0.012, m);
  // Support frame
  for (const s of front && bus ? [sBus, sCB, ...(p.role === 'cpl' || p.role === 'vt' ? [] : [sCE])] : [sCB, sCE]) np(g.box(X(0), s, F, w - 0.1, 0.12, s === sBus ? 0.2 * k : 0.35 * k, 'galv'));
  // (the back one on posts from the floor of the cable basement, which is open under it)
  if (!G.base) for (const x of [-1, 1]) np(g.box(X(x * (w / 2 - 0.12)), sCE, G.trench.z, 0.1, 0.1, F - G.trench.z, 'galv'));
  // Breaker: a vertical tank with its spring mechanism in front
  const cb = own('cb');
  if (cb || p.part === 'bt') {
    mk(np(g.cyl(X(0), sCB, F + 0.35 * k, rM, 1.75 * k, 'alu')), cb);
    mk(np(front ? g.box(X(0), sCB, F + 2.1 * k, Math.min(0.7, w - 0.1), 0.6, 0.3 * k, 'paintd') : g.box(X(0), sCB - rM - 0.25, F + 0.5 * k, Math.min(0.6, w - 0.1), 0.45, 1.0 * k, 'paintd')), cb);
    if (own('ct')) mk(np(g.ring(X(0), sCB, F + 0.55 * k, rM + 0.03, 0.06, 'alu')), own('ct'));
    if (own('ct')) mk(np(g.cyl(X(0), sCB, F + 0.42 * k, rM + 0.06, 0.28 * k, 'alu')), own('ct'));
  }
  // Disconnector and earthing switch module between the breaker and the busbar
  const ds = own('ds') || own('es'), dsOf = id => own('ds', id) || ds;
  if (front) {
    // (one from each busbar straight into the breaker's side, one over the other; none on a busbar's own VT)
    if (p.part !== 'riser' && p.role !== 'vt') for (const v of tubes) mk(np(g.cylAx([X(0), sBus + v.r, v.z], [X(0), sCB - rM * 0.9, v.z], v.r * 0.8, 'alu')), dsOf(v.id));
  } else if (bus) {
    const zBus = tubes[0].z;
    for (const v of tubes.slice(1)) mk(np(g.cylAx([X(0), sCB + rM * 0.8, v.z], [X(0), sBus - v.r * 0.6, v.z], v.r * 0.7, 'alu')), dsOf(v.id));
    mk(np(g.cylAx([X(0), sCB, F + 2.1 * k], [X(0), sBus - rM * 0.6, zBus], rM * 0.75, 'alu')), ds);
    mk(np(g.cyl(X(0), sCB, F + 2.1 * k, rM * 0.8, 0.25 * k, 'alu')), ds);
    mk(dt.box(X(0), sCB, F + 2.35 * k, 0.25, 0.25, 0.15, 'paintd'), ds);              // its motor drive
  }
  // Cable end: from the breaker's lower flange back to the sealing end module over the basement
  const out = { cables: [] }, nc = p.nc || 1;
  const lower = !p.duct && (p.role === 'inc' || p.role === 'txf' || p.role === 'fdr' || (p.role === 'spare' && own('cse')));
  if (lower) {
    np(g.cylAx([X(0), sCB + rM * 0.8, zl], [X(0), sCE, zl], rM * 0.7, 'alu'));
    mk(np(g.cyl(X(0), sCE, F + 0.0, rM * 0.85, (front ? 1.55 : 1.05) * k, 'alu')), own('cse'));
    if (own('es')) mk(np(g.cylAx([X(0), sCE, F + 0.85 * k], [X(0), sCE + rM + 0.25, F + 0.85 * k], 0.09, 'alu')), own('es'));
    if (own('vt')) mk(np(g.cyl(X(0), sCE, F + (front ? 1.55 : 1.05) * k, rM * 0.9, 0.75 * k, 'alu')), own('vt'));
    if (own('sa')) mk(np(g.cylAx([X(0), sCE - rM, F + 0.35 * k], [X(0), sCE - rM - 0.45, F + 0.35 * k], 0.14, 'alu')), own('sa'));
    for (let i = 0; i < 3; i++) for (let j = 0; j < nc; j++) out.cables.push({ k: i, at: [X((i - 1) * 0.16), sCE + (j - (nc - 1) / 2) * 0.12, F] });
  }
  // Bushings outside: the link back to a riser in the cable end's place, its duct up and out of the hall (gasduct.js)
  if (p.duct) {
    const rE = rM * 0.85, sVT = (sCB + rM + sCE) / 2, link = [X(0), sCE, F + 0.6 * k];
    np(g.cylAx([X(0), sCB + rM * 0.8, link[2]], link, rM * 0.7, 'alu'));
    mk(np(g.cyl(X(0), sCE, F + 0.35 * k, rE, 0.95 * k, 'alu')), own('cse'));
    if (own('es')) mk(np(g.cylAx([X(0), sCE, F + 0.85 * k], [X(0), sCE + rM + 0.25, F + 0.85 * k], 0.09, 'alu')), own('es'));
    if (own('vt')) mk(np(g.cyl(X(0), sVT, link[2], rM * 0.9, 0.95 * k, 'alu')), own('vt'));
    if (own('sa')) mk(np(g.cylAx([X(0), sCE - rE + 0.05, F + 1.1 * k], [X(0), sCE - rE - 0.4, F + 1.1 * k], 0.14, 'alu')), own('sa'));
    out.riser = { x: X(0), s: sCE, z: F + 1.3 * k, r: rE };
  }
  if (front || G.rows.length > 1 ? p.part === 'bt' : 0) {
    // The tie: from the breaker back to the cable ends' line, across to the riser's bay and forward to
    // its busbar; the ties of two busbars one over the other
    const R = p.riser, z = zl + (p.nth || 0) * rM * 1.3, r = rM * 0.6, v = busTube(G, G.busRow(R.buses[p.nth || 0] || R.bus), sp), rp = 0.7 * v.r;
    np(g.cylAx([X(0), sCB + rM * 0.8, z], [X(0), sCE + r, z], r, 'alu'));
    np(g.cylAx([X(0), sCE, z], [R.uc, sCE, z], r, 'alu'));
    np(g.cylAx([R.uc, sCE + r, z], [R.uc, sCB, z], r, 'alu'));
    mk(np(g.cylAx([R.uc, sCB, Math.min(z, v.z) - rp], [R.uc, sCB, Math.max(z, v.z) + rp], rp * 1.1, 'alu')), own('ds', R.buses[p.nth || 0]));
    mk(np(g.cylAx([R.uc, sCB, v.z], [R.uc, sBus, v.z], rp, 'alu')), own('ds', R.buses[p.nth || 0]));
  } else if (p.part && !front && G.rows.length < 2) {
    const to = p.part === 'bt' ? p.riser.uc - p.uc : p.tie.uc - p.uc;
    np(g.cylAx([X(0), sCB + rM * 0.8, F + 0.6 * k], [X(to), sCB + rM * 0.8, F + 0.6 * k], rM * 0.6, 'alu'));
  }
  if (p.role === 'vt' && own('vt')) for (const v of tubes) mk(np(front ? g.cylAx([X(0), sBus + v.r, v.z], [X(0), sBus + v.r + 0.9 * k, v.z], v.r * 0.95, 'alu') : g.cyl(X(0), sBus, v.z + rM, rM * 0.9, 0.8 * k, 'alu')), own('vt'));
  // (a coupler's breaker comes back to the other busbar beside itself)
  if (p.role === 'cpl') np(g.cyl(X(0), sCB + rM * 1.9, F + 0.35 * k, rM * 0.7, 1.75 * k, 'alu'));
  if (p.part === 'riser' && !front && G.rows.length < 2 && own('ds')) mk(np(g.cyl(X(0), sCB, F + 0.6 * k, rM * 0.7, 1.5 * k, 'alu')), own('ds'));
  // Plan: the bay's footprint, its modules as seen from above
  const ft = g.box(X(0), D / 2, F, w - 0.02, D, sp.H, 'paint'); ft.planOnly = 1;
  // (in a hall with its busbars at the front: the breaker, the cable end and the busbars themselves)
  if (front) {
    if (p.part !== 'riser') g.ring(X(0), sCB, F + sp.H, rM, 0.02, 'sym').planOnly = 1;
    if (lower || p.duct) g.ring(X(0), sCE, F + sp.H, rM * 0.85, 0.02, 'sym').planOnly = 1;
    for (const x of [-1, 1]) g.tube([[X(x * rM * 0.7), sBus, F + sp.H], [X(x * rM * 0.7), p.part === 'riser' || p.part === 'bt' ? sCE : lower ? sCE : sCB, F + sp.H]], 0.004, 'sym').planOnly = 1;
  }
  return out;
}

/* ---- The board --------------------------------------------------------------------------- */
export function buildIndoor(S, d, yard, { busMap, between } = {}) {
  const G = lineup(d, yard), c = G.c, sf = safety(yard), Y = yard.rot * D2R, yx = xf([yard.x, yard.y, 0], Y);
  G.busRow = id => Math.max(0, G.rows.indexOf((yard.buses.find(b => b.id === id) || {}).s));
  for (const p of G.panels) if (p.riser) p.riser.tie = p;
  const inv = v => { const dx = v[0] - yard.x, dy = v[1] - yard.y, co = Math.cos(Y), si = Math.sin(Y); return [dx * co + dy * si, -dx * si + dy * co, v[2] || 0]; };
  const cols = yard.bays.filter(b => !b.inline).map(b => b.col);
  const yinfo = { id: yard.id, yard, c, sf, gr: colGrid(yard, c), buses: [], minC: cols.length ? Math.min(...cols) : 0, maxC: cols.length ? Math.max(...cols) : 0, indoor: G };
  S.yards.push(yinfo);
  const put = (prims, owner, layer) => { for (const q of place(prims, [yard.x, yard.y, 0], Y, owner, layer)) S.prims.push(Object.assign(q, { yardId: yard.id })); };
  const drop = gg => S.drawingOnly ? gg.p.filter(q => !q.only3d) : gg.p;

  // The building
  const gb = new Geo();
  const doors = building(gb, G, yard);
  put(drop(gb), yard.id, 'bld');

  // Busbars: copper bars through the panels of their section
  const gear = G.gear, D = G.D;
  for (const bus of yard.buses) {
    const ps = G.panels.filter(p => p.buses.includes(bus.id));
    const u0 = ps.length ? Math.min(...ps.map(p => p.u0)) + 0.03 : 0, u1 = ps.length ? Math.max(...ps.map(p => p.u1)) - 0.03 : 0;
    const g = new Geo();
    let z = 0;
    if (ps.length) {
      const I = G.Ibus, hb = I <= 1250 ? 0.08 : I <= 2500 ? 0.1 : 0.12, tb = I <= 1250 ? 0.01 : I <= 2500 ? 0.02 : 0.03;
      if (gear === 'mc') {
        const H = Math.max(...ps.map(p => p.sp.H)), kz = H / 2.2, F = G.F;
        const zLV = F + H - 0.705 * kz, z0 = F + 0.645 * kz, zu = z0 + 0.74 * (zLV - z0), zl = z0 + 0.27 * (zLV - z0), zb0 = (zu + zl) / 2 + 0.04;
        z = zb0 + 0.55 * (F + H - zb0);
        const sc = 0.55 * D;
        [0.32, 0.5, 0.68].forEach(f => g.box((u0 + u1) / 2, sc + (D - sc) * f, z - hb / 2, u1 - u0, tb, hb, 'cu').noPlan = 1);
      } else if (!G.hv) {
        const H = Math.max(...ps.map(p => p.sp.H)), kz = H / 2.25, F = G.F, zB = F + H - 0.3 * kz, sB = D - 0.24;
        z = zB;
        g.box((u0 + u1) / 2, sB, zB - 0.22 * kz, u1 - u0, 0.4, 0.44 * kz, 'steelw').noPlan = 1;    // the busbar tank
        [-1, 0, 1].forEach(i => g.cylAx([u0, sB + i * 0.1, zB], [u1, sB + i * 0.1, zB], 0.025, 'cu').noPlan = 1);
      } else {
        const v = busTube(G, G.busRow(bus.id), ps[0].sp), rM = v.r, sB = G.at.bus;
        z = v.z;
        const run = g.cylAx([u0, sB, z], [u1, sB, z], rM, 'alu');
        if (!G.front) run.noPlan = 1;
        for (const p of ps) g.ring(p.u0, sB, z, rM, 0.04, 'alu');
      }
    }
    put(g.p, bus.id, 'bus');
    const info = { id: bus.id, bus, yardId: yard.id, s: 0, u0, u1, z: r2(z), type: 'indoor', phases: [], yx, legOff: 0, legGap: 0, indoor: true };
    S.buses[bus.id] = info;
    yinfo.buses.push(info);
  }
  // The line-up's arc gas duct exit through the right end wall, with its flap (metal-clad)
  if (gear === 'mc' && G.panels.length && !G.joinR) {
    const g = new Geo(), u0 = G.Lp, u1 = G.outer.u1 + 0.35;
    g.box((u0 + u1) / 2, 0.65 * D, G.F + G.H, u1 - u0, 0.6 * D, G.Hd - G.H, 'paintd').noPlan = 1;
    g.box(u1 + 0.01, 0.65 * D, G.F + G.H - 0.05, 0.02, 0.6 * D + 0.1, G.Hd - G.H + 0.1, 'steelw').noPlan = 1;
    put(drop(g), yard.id, 'bld');
  } else if (gear === 'mc' && G.panels.length) {
    // (its right end against another room: over the last panel and out through the back wall)
    const g = new Geo(), s1 = G.outer.s1 + 0.35;
    g.box(G.Lp - 0.4, (0.35 * D + s1) / 2, G.F + G.H, 0.6, s1 - 0.35 * D, G.Hd - G.H, 'paintd').noPlan = 1;
    g.box(G.Lp - 0.4, s1 + 0.01, G.F + G.H - 0.05, 0.7, 0.02, G.Hd - G.H + 0.1, 'steelw').noPlan = 1;
    put(drop(g), yard.id, 'bld');
  }

  // The panels, bay by bay
  const fence = d.site ? fenceOf(d.site).pg : null;
  const nCab = bay => {
    const role = roleOf(bay);
    if (role !== 'inc' && role !== 'txf') return 1;
    const R = S.items[bay.feeds && bay.feeds.item];
    if (!R || !R.P) return 1;
    const I = mvaOf(R.P, bay.feeds.w) * 1000 / (Math.sqrt(3) * (R.P[bay.feeds.w] || c.kv));
    // (a single-core XLPE cable carries about 700 A at 24 kV, 600 A at 36 kV, 1000 A at 72.5 kV and over)
    return Math.max(1, Math.min(4, Math.ceil(I / (c.Um <= 24 ? 700 : c.Um <= 40.5 ? 600 : 1000))));
  };
  G.doors = doors;   // (where a duct's supports keep clear: gasduct.js spotFor)
  const reps = new Map(), ducts = planDucts(S, yard, G, inv, doors, d.yards.filter(v => v !== yard && isIndoor(v)).map(v => {
    const H = houseOf(lineup(d, v)), at = xf([v.x, v.y, 0], v.rot * D2R);
    return [[H.u0, H.s0], [H.u1, H.s0], [H.u1, H.s1], [H.u0, H.s1]].map(q => at([q[0], q[1], 0]));
  }));
  for (const bay of yard.bays) {
    const ps = G.panels.filter(p => p.bay === bay);
    if (!ps.length) continue;
    const byType = {};
    for (const el of bay.eq) if (DEFS[el.type] && !byType[el.type]) byType[el.type] = el.id;
    // (which: the busbar a disconnector is on, where a bay has one to each of two)
    const own = (t, which) => (which && (bay.eq.find(e => e.type === t && e.bus === which) || {}).id) || byType[t] || (t === 'cb' && byType.cbdt) || null;
    const g = new Geo(), outs = [];
    for (const p of ps) {
      p.nc = nCab(bay);
      if (!p.part && ducts.has(bay.id)) p.duct = ducts.get(bay.id);
      const builder = gear === 'mc' ? mcPanel : G.hv ? hvGisBay : gisPanel;
      const pOwn = (t, which) => {
        if (p.part === 'bt') return t === 'ds' && !which ? null : own(t, which);
        if (p.part === 'riser') return t === 'ds' ? own('ds') : null;
        return own(t, which);
      };
      outs.push(builder(g, p, G, pOwn, !!p.bus));
    }
    if (ps[0].duct) {
      const R = outs[0].riser;
      drawInside(g, ps[0].duct, R.x, R.s, R.z, R.r, G, ps[0].w);
      drawOutside(g, ps[0].duct, R.x, R.s, R.r);
    }
    put(drop(g), bay.id, 'eq');
    // The bay's frame: along s (front to back) from the middle of its first panel, so its
    // section is cut through the middle phase of that panel, looking at the far half
    const p0 = ps[0], uc = p0.uc, origin = yx([uc, 0, 0]), yaw = Y + Math.PI / 2, W = xf(origin, yaw);
    // ph: the panel's phases across the bay, as its spouts and busbar branches are spaced
    const q = r2(Math.min(p0.sp.pp, (p0.w - 0.16) / 2.4));
    const F = { O: [uc, 0], phi: Math.PI / 2, ph: [-q, 0, q], W: p0.w, origin, yaw, toWorld: W, inline: !!bay.inline, indoor: true, secWin: [-0.01, p0.w / 2 - 0.03] };
    const placed = [];
    for (const el of bay.eq) {
      const defn = DEFS[el.type];
      if (!defn) continue;
      const P = resolveParams(defn, el.P, c);
      // (a rated current not set follows the panel: its breaker, disconnector and CTs are made for it)
      if ('Ir' in P && !(el.P && +el.P.Ir > 0)) P.Ir = Math.max(...ps.map(p => p.Ir));
      // (and a station service cable is sized for its auxiliary transformer: a few amperes, so the
      // short-circuit current the panel lets through for a second sets the copper, k = 143 for XLPE)
      if (el.type === 'cse' && !(el.P && el.P.cable)) {
        const it = bay.feeds && (d.items || []).find(i => i.id === bay.feeds.item);
        if (it && it.type === 'aux') {
          const need = Math.max((+(it.P && it.P.kva) || 500) / (Math.sqrt(3) * yard.kv) / 2, (c.Ik || 25) * 1000 / 143);
          P.cable = '1 × ' + ([95, 120, 150, 185, 240, 300, 400].find(a => a >= need) || 400) + ' mm² Cu XLPE';
        } else if (it && isTx(it.type) && it.P && mvaOf(valuesOf(d, it), bay.feeds.w) > 0) {
          // (to a transformer: its full current on that winding, shared by the cables a phase the
          // panel takes, single-core XLPE laid in trefoil; never under what the fault current asks)
          const Pt = valuesOf(d, it), kvW = +Pt[bay.feeds.w] || yard.kv, n = ps[0].nc || 1, per = mvaOf(Pt, bay.feeds.w) * 1000 / (Math.sqrt(3) * kvW) / n;
          const AMP = [[470, 240], [530, 300], [600, 400], [680, 500], [770, 630], [880, 800], [950, 1000], [1050, 1200], [1200, 1600]];
          const a = Math.max((AMP.find(r => per <= r[0]) || AMP[AMP.length - 1])[1], [95, 120, 150, 185, 240, 300, 400, 500, 630].find(v => v >= (c.Ik || 25) * 1000 / 143) || 630);
          P.cable = n + ' × ' + a + ' mm² Cu XLPE';
        }
      }
      const R = { el, defn, P, term: [], live: [], len: 0.3, bay, yard, c, sf, F, toWorld: W, indoor: true };
      placed.push(R); S.els[el.id] = R;
    }
    // Cables: down from the terminations into the trench; to a transformer out by a sleeve in
    // the back wall and on below ground to its cable box, a feeder by a duct under the aisle
    // and out through the front wall towards the boundary
    const cables = [], conds = [];
    const cab = outs.flatMap(o => o.cables);
    if (cab.length) {
      const T = G.trench, o = G.outer, zt = G.base ? -0.75 : T.z + 0.2;
      const tx = bay.feeds && S.items[bay.feeds.item], ends = tx && tx.item.type !== 'gab' && (tx.term[bay.feeds.w + 'Cable'] || tx.term[bay.feeds.w]);
      // (a cable run by hand from the panel's connection point, outside the back wall, takes over from there)
      const cse = byType.cse, gland = [], hand = !!cse && (d.wires || []).some(w => [w.a, w.b].some(e => e && e.o === cse && e.t === 'end'));
      const toTx = !hand && !!(ends && ends.length);
      // (what it feeds stands in front of the building: out that way)
      const ahead = toTx && !G.face && inv(ends[Math.min(ends.length - 1, 1)])[1] < o.s0;
      const gc = new Geo();
      const byK = [0, 1, 2].map(k => cab.filter(v => v.k === k));
      // (plant whose bushings stand in air: up in sealing ends of its own, and leads from those)
      const xk = byK.map(l => l.reduce((t, v) => t + v.at[0], 0) / (l.length || 1)), bare = toTx && between && (AIR.has(tx.item.type) || isTx(tx.item.type)) && !tx.term[bay.feeds.w + 'Cable'] && byK.every(l => l.length) && ends.length > 2;
      const go = bare && [yx([0, 1, 0]), yx([0, 0, 0])], Q = bare && sealingEnds(S, tx, bay.feeds.w, c, c.W);
      const ways = bare && cableWays(xk.map(x => yx([x, ahead ? o.s0 - 0.9 : o.s1 + 0.9, 0])), [go[0][0] - go[1][0], go[0][1] - go[1][1]].map(v => ahead ? -v : v), Q, between(), (a, b) => trenchRoute(d, a, b));
      if (ways) Q.put(bay.id, ways.straight);
      byK.forEach((list, k) => {
        if (!list.length) return;
        const xs = list.map(v => v.at[0]), x = xs.reduce((a, b) => a + b, 0) / xs.length;
        for (const v of list) gc.tube(roundedRun([v.at, [v.at[0], v.at[1], zt + 0.1 + 0.06 * k], [x, v.at[1] + (toTx ? 0.1 : -0.1), zt + 0.06 * k]], 0.15), 0.022, 'cable').noPlan = 1;
        const s1 = list[0].at[1];
        let pts;
        const sw = ahead ? o.s0 - 0.9 + (k - 1) * 0.25 : o.s1 + 0.9 + (k - 1) * 0.25;
        const wall = ahead ? [[x, T.s0 + 0.1, zt + 0.06 * k], [x, o.s0, -0.6]] : [[x, T.s1 - 0.2, zt + 0.06 * k], [x, o.s1, -0.6]];
        gland.push(yx([x, sw, -0.9]));
        if (hand) pts = [[x, s1, zt + 0.06 * k], [x, T.s1 - 0.2, zt + 0.06 * k], [x, o.s1, -0.6], [x, sw, -0.9]];
        else if (ways) {
          const { j, line } = ways.list[k], E = Q.E[j];
          pts = [[x, s1, zt + 0.06 * k], ...wall, [x, sw, -0.9], ...line.map(q => inv([q[0], q[1], -0.9])), inv([E[0], E[1], -0.9]), inv([E[0], E[1], Q.z[j]])];
          const top = Q.top(j), L = arch(top, Q.bush[j]) || hang([top, Q.bush[j]], { zMin: sf.H, slack: 0.004, dmax: 1 }), n = bundleN(c.Um), r = c.cond / 2, g = new Geo();
          const tubes = n > 1 ? bundleParts(L, n, r, { t0: 0.5, t1: 0.5 }) : [{ k: 'tube', pts: L, r, m: 'cond', st: outside(r) }];
          conds.push({ pts: L, kind: 'run', k, local: L.map(inv), rigid: false, n, d: Math.round(2000 * r), d0: Math.round(2000 * r) });
          if (!S.drawingOnly) dress(g, tubes.filter(q => q.k === 'tube'), null, { as: 'term', dir: null, on: landOn(tx) }, { A: c.Irf, Um: c.Um });
          for (const q of tubes.concat(g.p)) S.prims.push(Object.assign(q, { o: bay.id, L: 'cond', phase: k, ck: 'run', yardId: yard.id }));
        } else if (toTx) {
          // Out through the back wall into the power cable trench along it (the generator's
          // collector, 0.9 m off the wall), along it and out to the cable box below ground
          const E = inv(ends[Math.min(ends.length - 1, k)]);
          pts = [[x, s1, zt + 0.06 * k], ...wall, [x, sw, -0.9], [E[0], sw, -0.9], E];
          // Further than the transformers behind the building (an auxiliary transformer by the
          // control building): along the cable trenches, where the site has them
          if (Math.abs(E[1] - sw) > 8 || !isTx(tx.item.type)) {
            const way = trenchRoute(d, yx([x, sw, 0]), yx([E[0], E[1], 0]));
            if (way) pts = pts.slice(0, 4).concat(way.slice(1, -1).map(q => { const v = inv([q[0], q[1], 0]); return [v[0], v[1], -0.9]; }), [E]);
          }
        } else {
          // Out through the front wall under the aisle, straight on to the fence
          // (its own way: by the back wall where the cable ends stand by it, or another board fills the front)
          const sg = G.face || G.front ? 1 : -1, s0 = sg > 0 ? o.s1 : o.s0;
          const out0 = [x, s0 + sg * 0.6, -0.9];
          let sF = s0 + sg * 3;
          if (fence) {
            const A = yx([x, s0, 0]), Bp = yx([x, s0 + sg * 400, 0]);
            const hits = [];
            for (let i = 0; i < fence.length; i++) {
              const p = fence[i], q = fence[(i + 1) % fence.length];
              const den = (Bp[0] - A[0]) * (q[1] - p[1]) - (Bp[1] - A[1]) * (q[0] - p[0]);
              if (Math.abs(den) < 1e-9) continue;
              const t1 = ((p[0] - A[0]) * (q[1] - p[1]) - (p[1] - A[1]) * (q[0] - p[0])) / den, t2 = ((p[0] - A[0]) * (Bp[1] - A[1]) - (p[1] - A[1]) * (Bp[0] - A[0])) / den;
              if (t1 > 0 && t2 >= 0 && t2 <= 1) hits.push(t1 * 400);
            }
            if (hits.length) sF = s0 + sg * Math.max(2, Math.min(...hits) - 1.0);
          }
          pts = sg > 0 ? [[x, s1, zt + 0.06 * k], [x, T.s1 - 0.2, zt + 0.06 * k], [x, o.s1, -0.6], out0, [x, Math.max(out0[1] + 0.5, sF), -0.9]]
            : [[x, s1, zt + 0.06 * k], [x, T.s0 + 0.1, zt + 0.06 * k], [x, T.s0, -0.5], [x, o.s0, -0.5], out0, [x, Math.min(out0[1] - 0.5, sF), -0.9]];
          // The duct under the aisle and the front wall
          if (sg > 0) gc.cylAx([x, o.s1 - G.tw - 0.05, -0.6], [x, o.s1 + 0.05, -0.6], 0.075, 'duct').noPlan = 1;
          else gc.cylAx([x, T.s0, -0.5], [x, o.s0 - 0.05, -0.5], 0.075, 'duct').noPlan = 1;
        }
        const run = roundedRun(pts, 0.6);
        const wp = run.map(yx);
        // The cable's own sleeve in the back wall
        if (ahead) gc.cylAx([x, T.s0, -0.55], [x, o.s0 - 0.05, -0.55], 0.075, 'duct').noPlan = 1;
        else if (toTx || hand) gc.cylAx([x, o.s1 - G.tw - 0.05, -0.6], [x, o.s1 + 0.05, -0.6], 0.075, 'duct').noPlan = 1;
        cables.push({ pts: wp, k, nc: list.length, to: hand ? 'hand' : toTx ? 'tx' : 'out' });
        S.prims.push(Object.assign({ k: 'tube', pts: wp, r: Math.min(0.06, 0.03 * Math.sqrt(list.length)), m: 'cable', o: bay.id, L: 'cond', ck: 'cable', yardId: yard.id }, toTx || hand ? {} : { out: 1 }));
      });
      put(drop(gc), bay.id, 'eq');
      if (cse && S.els[cse]) Object.assign(S.els[cse], { gland, fed: toTx });
    }
    const uA = Math.min(...ps.map(p => p.u0)), uB = Math.max(...ps.map(p => p.u1));
    const x0 = G.outer.s0, x1 = G.outer.s1, strip = [[x0, -(uB - uc)], [x1, -(uB - uc)], [x1, -(uA - uc)], [x0, -(uA - uc)]].map(v => W([v[0], v[1], 0]));
    // One section for each kind of panel: the first of its kind and size is drawn
    const sig = [roleOf(bay), ps.map(p => p.part + ':' + p.w).join(','), bay.eq.map(e => e.type).sort().join(','), ps[0].nc, ps[0].duct ? ductSig(ps[0].duct) : ''].join('|');
    const noSec = reps.has(sig);
    if (!noSec) reps.set(sig, bay.id);
    S.bays.push({ id: bay.id, yardId: yard.id, bay, F, x0, x1, strip, conds, cables, placed, c, sf, indoor: true, panels: ps, noSec, like: reps.get(sig), ...(ps[0].duct ? { duct: ps[0].duct } : {}) });
    S.labels.push({ o: bay.id, text: bay.name, at: W([x1 + 1.5, 0, 0]), kind: 'bay', yaw, spare: false });
  }
  // Yard title beside the building, on the first side that is clear
  const o = G.outer;
  yinfo.house = [[o.u0, o.s0], [o.u1, o.s0], [o.u1, o.s1], [o.u0, o.s1]].map(v => yx([v[0], v[1], 0]).slice(0, 2));
  S.labels.push({ o: yard.id, text: yard.name, at: yx([o.u0, o.s1 + 1.6, 0]), kind: 'yard', alts: [
    { at: yx([o.u0, o.s0 - 3.2, 0]), anchor: 'start' }, { at: yx([o.u1, o.s1 + 1.6, 0]), anchor: 'end' }, { at: yx([o.u1, o.s0 - 3.2, 0]), anchor: 'end' },
    { at: yx([o.u0 - 1.5, (o.s0 + o.s1) / 2, 0]), anchor: 'end' }, { at: yx([o.u1 + 1.5, (o.s0 + o.s1) / 2, 0]), anchor: 'start' }] });
  return yinfo;
}
