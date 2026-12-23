/* Design checks: what a concept layout is held to before anyone details it. Each finding is
   { code, sev: 'error' | 'warn' | 'info', o: id to select, ids, title, text, ref }, code its rule and
   ids all it is about; findings.js adds what the designer decided about it. Distances are in metres
   here and quoted in the units a reader expects (mm for clearances, m for layout).

   What is checked
     clearances in air    phase to phase in a bay (open blades included), between bays, phase
                          to earthed steel, between conductors of different phases (IEC 61936-1
                          N, Tables 1 and 2)
     heights              live parts at least H above where people walk, the base of insulation
                          at least 2.25 m (IEC 61936-1 7.2)
     the fence            live parts at least E inside it, everything inside the land
     transformers         oil fire separation G between transformers and to buildings (IEC
                          61936-1, by liquid volume), bund volume against the oil, bushing heights
     the layout           bays tied to a busbar, equipment overlaps, bays sharing a column or a
                          busbar's end,
                          lightning shielding present (IEEE 998)
     the rules            what may connect to what and what may stand where (rules.js)                               */

import { safety, oilClearance, citing } from './classes.js';
import { ruleIssues } from './rules.js';
import { rollingSphere, livePoints } from './shield.js';
import { gridCalc, gridCurrent, cabledIn } from './earth.js';
import { arrangementChecks, edgeRoom } from './clearances.js';
import { sdist, pip, edgeNear } from './plot.js';
import { roleOf, gearText } from './indoor.js';
import { isEnd, feedsOf, insulationAt } from './model.js';
import { busesOf } from './conductors.js';
import { fencedOff, livePts, barriers, minHeight } from './fencing.js';
import { settle, deviations } from './findings.js';

const mm = v => Math.round(v * 1000);
const m2 = v => (Math.round(v * 100) / 100).toFixed(2);

// The findings about where things stand against the fence and the land
export const SITE_RULES = new Set(['boundary', 'fence-land', 'bay-out', 'bay-fence', 'bus-fence', 'item-out', 'tx-fence']);

export function runChecks(S, d, rules = ruleIssues(d, S)) {
  const out = [];
  // o: the one thing it points at, or a list, the first pointed at and all of them what it is about
  // m: the figure it was found at and the one asked for, [found, asked, unit, its letter, 'max' when
  // it is a limit from above], as a deviation prints them
  const add = (code, sev, o, title, text, ref, m) => { const ids = Array.isArray(o) ? o : [o], c = { code, sev, o: ids[0], ids, title, text, ref: ref || '' }; if (m) c.m = m; out.push(c); };

  // ---- Per yard: the basis, then each bay
  for (const yi of S.yards) {
    if (yi.indoor) { indoorChecks(yi, S, d, add); continue; }   // a switchboard: its panels are type tested, its room is checked
    const y = yi.yard, sf = yi.sf, c = yi.c, N = sf.N / 1000, Npp = sf.Npp / 1000, H = sf.H / 1000;
    add('basis', 'info', y.id, y.name + ': clearance basis', 'N = ' + sf.N + ' mm phase to earth, ' + sf.Npp + ' mm phase to phase, H = ' + sf.H + ' mm, E = ' + sf.E + ' mm (' + sf.ref + ').', 'IEC 61936-1');
    const bays = S.bays.filter(b => b.yardId === y.id);
    if (!y.buses.length && y.bays.length) add('no-busbar', 'warn', y.id, y.name + ' has no busbar', 'Add a busbar so the bays have something to connect to.');
    // Bus portal legs
    for (const bus of yi.buses) {
      if (bus.legGap < N) add('portal-steel', 'error', bus.id, bus.bus.name + ': phase to earth at the portals', 'The outer phase is ' + mm(bus.legGap) + ' mm from the portal steel, under N = ' + sf.N + ' mm.', sf.ref, [bus.legGap, N, 'mm', 'N']);
      // Height is checked on the actual sagged sub-conductors below.
    }
    // Bays in the same column and side
    const slot = {}, ends = {};
    for (const b of bays) {
      if (b.bay.inline || b.bay.free) continue;
      if (isEnd(b.bay)) {
        // (at an end of its busbar, in line with it: one bay to an end)
        const bus = yi.buses.find(B => B.id === b.bay.bus) || yi.buses[0], key = (bus ? bus.id : '') + ':' + b.bay.end;
        if (ends[key]) add('end-shared', 'error', [b.id, ends[key].id], b.bay.name + ' shares a busbar end with ' + ends[key].bay.name, 'Both stand in line at the ' + (b.bay.end > 0 ? 'end' : 'start') + ' of ' + (bus ? bus.bus.name : 'the busbar') + '. Stand one of them at a column instead.');
        else ends[key] = b;
        continue;
      }
      const key = b.bay.col + ':' + b.bay.side;
      if (slot[key]) add('column-shared', 'error', [b.id, slot[key].id], b.bay.name + ' shares a column with ' + slot[key].bay.name, 'Two bays on the same side of the busbars at column ' + (b.bay.col + 1) + ' sit on top of each other. Move one to a free column.');
      else slot[key] = b;
    }
    // Neighbouring bays: outer phase to outer phase
    for (const b of bays) {
      if (b.bay.inline || b.bay.free || isEnd(b.bay) || !b.placed.length) continue;
      const nb = slot[(b.bay.col + 1) + ':' + b.bay.side];
      if (!nb || !nb.placed.length) continue;
      const hwA = Math.max(...b.placed.flatMap(R => R.live.map(l => Math.max(l.halfW || 0, l.reach || 0)))), hwB = Math.max(...nb.placed.flatMap(R => R.live.map(l => l.halfW || 0)));
      const gap = (b.F.W + nb.F.W) / 2 - b.c.p - nb.c.p - hwA - hwB;
      if (gap < Npp) add('bay-gap', 'error', [b.id, nb.id], b.bay.name + ' to ' + nb.bay.name, 'Outer phases of neighbouring bays are ' + mm(gap) + ' mm apart, under ' + sf.Npp + ' mm phase to phase. Widen the bay width or close the phase spacing.', sf.ref, [gap, Npp, 'mm', 'N']);
    }
    for (const b of bays) bayChecks(b, yi, S, d, add);
  }

  // ---- Transformers and other plant
  const items = Object.values(S.items);
  const foot = R => footprint(R);
  for (const R of items) {
    const it = R.item, P = R.P;
    if (it.type === 'tx' || it.type === 'reactor') {
      const hvY = insulationAt(d, P.hv), sfH = safety(hvY);
      const hvTop = Math.min(...(R.term.hv || []).map(t => t[2]));
      // (a cable connection is enclosed and earthed, as an LV cable box is)
      const open = (w, sf, Um) => { const F = fencedOff(S, R.term[w].map(p => [p[0], p[1], 0.05]), sf.N / 1000, Um); return !(F && F.ok); };
      if (hvTop < sfH.H / 1000 && !(R.out && R.out.cable && R.out.cable.hv) && open('hv', sfH, hvY.Um)) add('hv-low', 'error', it.id, (it.desig || R.defn.desig) + ': HV bushings too low', 'HV terminals at ' + m2(hvTop) + ' m, under H = ' + m2(sfH.H / 1000) + ' m for ' + P.hv + ' kV.', citing(sfH, 'H'), [hvTop, sfH.H / 1000, 'm', 'H']);
      // An LV cable box is enclosed and earthed: no live part stands open, so H does not apply
      if (R.term.lv && !(R.out && R.out.cable && R.out.cable.lv)) {
        const lvY = insulationAt(d, P.lv), sfL = safety(lvY);
        const lvTop = Math.min(...R.term.lv.map(t => t[2]));
        if (lvTop < sfL.H / 1000 && open('lv', sfL, lvY.Um)) add('lv-low', 'warn', it.id, (it.desig || R.defn.desig) + ': LV bushings low', 'LV terminals at ' + m2(lvTop) + ' m, under H = ' + m2(sfL.H / 1000) + ' m for ' + P.lv + ' kV. Fit a terminal box or cable box, or a barrier fence round it.', citing(sfL, 'H'), [lvTop, sfL.H / 1000, 'm', 'H']);
      }
      // Bund
      const bund = R.out.bund;
      if (bund && P.oil > 0) {
        // Only the open space holds oil: under the grating, or the voids of a stone fill
        const vol = bund.vol != null ? bund.vol : bund.area * (P.bundD || 0.9), need = bund.need != null ? bund.need : 1.1 * P.oil / 1000;
        const water = Math.max(0, need - 1.1 * P.oil / 1000);
        if (vol < need - 0.05) add('bund', 'warn', it.id, (it.desig || R.defn.desig) + ': bund too small', 'The bund holds about ' + vol.toFixed(1) + ' m³ in its open space' + (bund.fill === 'stone' ? ' (the voids of the stone, about 40%)' : '') + ' for ' + (P.oil / 1000).toFixed(1) + ' m³ of oil. It needs 110% of the oil (' + (1.1 * P.oil / 1000).toFixed(1) + ' m³)' + (water > 0 ? ' and ' + water.toFixed(1) + ' m³ of fire water' : '') + ', ' + need.toFixed(1) + ' m³ in all; widen the bund margin or deepen it.', 'AS 2067, RUS 1724E-302, IEC 61936-1 oil containment', [vol, need, 'm³']);
      }
    }
  }
  // Fire separation between oil-filled plant, and to buildings
  const oily = items.filter(R => (R.item.type === 'tx' || R.item.type === 'reactor') && R.P.oil >= 1000);
  const walls = items.filter(R => R.item.type === 'fw');
  for (let i = 0; i < oily.length; i++) {
    for (let j = i + 1; j < oily.length; j++) {
      const A = oily[i], B = oily[j], G = oilClearance(Math.max(A.P.oil, B.P.oil)).other;
      const dd = polyDist(foot(A), foot(B));
      if (dd >= G) continue;
      if (wallBetween(A, foot(B), walls, B)) { add('fire-ok', 'info', [A.item.id, B.item.id], (A.item.desig) + ' and ' + B.item.desig + ': fire wall between', m2(dd) + ' m apart (under G = ' + G + ' m), with a fire wall between them.', 'IEC 61936-1 transformer fire separation'); continue; }
      add('oil-tx', 'error', [A.item.id, B.item.id], A.item.desig + ' and ' + B.item.desig + ' too close for their oil', m2(dd) + ' m apart; with ' + Math.max(A.P.oil, B.P.oil).toLocaleString('en') + ' L of oil IEC 61936-1 asks for G = ' + G + ' m, or a fire wall between them.', 'IEC 61936-1 transformer fire separation', [dd, G, 'm', 'G']);
    }
    for (const Bd of items.filter(R => R.item.type === 'bld')) {
      const A = oily[i], G = oilClearance(A.P.oil);
      const dd = polyDist(foot(A), foot(Bd));
      const wall = dd < G.combustible && wallBetween(A, foot(Bd), walls);
      if (wall) add('fire-ok', 'info', [Bd.item.id, A.item.id], A.item.desig + ' and ' + (Bd.item.desig || 'the building') + ': fire wall between', m2(dd) + ' m from the building (under ' + (dd < G.other ? G.other : G.combustible) + ' m), with a fire-resistant wall facing the transformer.', 'IEC 61936-1 transformer fire separation');
      else if (dd < G.other) add('oil-bld', 'error', [Bd.item.id, A.item.id], A.item.desig + ' too close to ' + (Bd.item.desig || 'the building'), m2(dd) + ' m from the building. IEC 61936-1 asks for ' + G.other + ' m to a non-combustible wall (' + G.combustible + ' m to a combustible one), or a fire-resistant wall facing the transformer.', 'IEC 61936-1 transformer fire separation', [dd, G.other, 'm', 'G']);
      else if (dd < G.combustible) add('oil-near', 'info', [Bd.item.id, A.item.id], (Bd.item.desig || 'Building') + ' near ' + A.item.desig, m2(dd) + ' m from the transformer: fine for a non-combustible wall, short of the ' + G.combustible + ' m a combustible one needs.', 'IEC 61936-1 transformer fire separation');
    }
    // The building of an indoor switchboard
    for (const yi of S.yards) if (yi.house) {
      const A = oily[i], G = oilClearance(A.P.oil), dd = polyDist(foot(A), yi.house), nmB = 'the ' + yi.yard.name + ' building';
      if (dd < G.other && wallBetween(A, yi.house, walls)) add('fire-ok', 'info', [yi.id, A.item.id], A.item.desig + ' and ' + nmB + ': fire wall between', m2(dd) + ' m from the building (under ' + G.other + ' m), with a fire-resistant wall facing the transformer.', 'IEC 61936-1 transformer fire separation');
      else if (dd < G.other) add('oil-house', 'error', [yi.id, A.item.id], A.item.desig + ' too close to ' + nmB, m2(dd) + ' m from the building. IEC 61936-1 asks for ' + G.other + ' m to a non-combustible wall (' + G.combustible + ' m to a combustible one), or a fire-resistant wall facing the transformer.', 'IEC 61936-1 transformer fire separation', [dd, G.other, 'm', 'G']);
    }
  }
  // ---- What may connect to what, and what may stand where (rules.js)
  for (const f of rules) add(f.rule, f.level === 'warn' ? 'warn' : 'error', f.ids && f.ids.length ? [f.o, ...f.ids.filter(i => i !== f.o)] : f.o, f.title, f.text, 'Substation practice', f.m);

  // ---- Ratings: what is connected has to carry what the yard can deliver (a figure a part does not carry yet is skipped)
  const num = (...v) => { for (const x of v) if (x != null && isFinite(+x) && +x > 0) return +x; return null; };
  for (const yi of S.yards) {
    const Ik = num(yi.c.Ik);
    for (const b of S.bays.filter(q => q.yardId === yi.id)) for (const R of b.placed) {
      const t = R.el.type, nmR = (R.el.desig || R.defn.desig) + ' in ' + b.bay.name;
      if (Ik && (t === 'cb' || t === 'cbdt')) { const isc = num(R.P.Isc, R.P.Ib); if (isc && isc < Ik - 1e-6) add('rate-isc', 'error', R.el.id, nmR + ': breaking current under the fault level', 'It breaks ' + isc + ' kA, and ' + yi.yard.name + ' can deliver ' + Ik + ' kA. A breaker that cannot clear the fault cannot be connected here: pick a higher rating.', 'IEC 62271-100', [isc, Ik, 'kA']); }
      if (Ik && (t === 'ds' || t === 'es')) { const ik = num(R.P.Ik); if (ik && ik < Ik - 1e-6) add('rate-ik', 'error', R.el.id, nmR + ': short-time current under the fault level', 'It carries ' + ik + ' kA, and ' + yi.yard.name + ' can deliver ' + Ik + ' kA. Pick a higher short-time rating.', 'IEC 62271-102', [ik, Ik, 'kA']); }
      const feed = t === 'cb' || t === 'cbdt' ? b.bay.feeds && S.items[b.bay.feeds.item] : null;
      if (feed && feed.P.mva) {
        const kv = +(b.bay.feeds.w === 'lv' ? feed.P.lv : feed.P.hv) || yi.yard.kv, need = feed.P.mva * 1000 / (Math.sqrt(3) * kv), ir = num(R.P.Ir, R.P.In);
        if (ir && ir < need) add('rate-ir', 'warn', R.el.id, nmR + ': rated current under what ' + (feed.item.desig || 'the transformer') + ' draws', 'It is rated ' + Math.round(ir) + ' A and ' + feed.P.mva + ' MVA at ' + kv + ' kV draws ' + Math.round(need) + ' A. Pick a higher rated current.', 'IEC 62271-1', [ir, need, 'A']);
      }
    }
  }

  arrangementChecks(S, add, polyDist);
  for (const it of S.earthIssues || []) add('neutral', 'error', it.id, it.desig + ' has no compatible neutral earthing resistor', 'Check the LV neutral, the assigned resistor and its system voltage. A delta winding has no neutral: an earthing transformer makes one.', 'Substation practice');
  // ---- Internal barrier fences: high enough, and on nothing low alone
  for (const R of barriers(S)) if (R.P.H < minHeight(R.P.kind) - 0.005) add('barrier-low', 'warn', R.item.id, (R.item.desig || 'Barrier fence') + ' is too low', 'It is ' + m2(R.P.H) + ' m high. IEC 61936-1 asks for at least ' + m2(minHeight(R.P.kind)) + ' m' + (R.P.kind === 'rail' ? ' for a chain or rail.' : ', and until then it counts for nothing.'), 'IEC 61936-1 7.2.3', [R.P.H, minHeight(R.P.kind), 'm']);

  // ---- Fence and land
  const st = S.site, f = st.fence, fx0 = f[0][0], fy0 = f[0][1], fx1 = f[2][0], fy1 = f[2][1];
  // How far a point is inside the fence (negative outside), and inside the land
  const inset = st.poly ? p => sdist(p, f) : p => Math.min(p[0] - fx0, fx1 - p[0], p[1] - fy0, fy1 - p[1]);
  const onLand = st.poly ? p => sdist(p, st.boundary) : p => Math.min(p[0], st.W - p[0], p[1], st.D - p[1]);
  if (st.poly) {
    let out = 0;
    for (const p of f) out = Math.min(out, sdist(p, st.boundary));
    for (const p of st.boundary) if (pip(p, f)) out = Math.min(out, -edgeNear(p, f).d);
    if (out < -0.01) add('fence-land', 'error', 'site', 'Fence outside the land', 'The fence runs up to ' + m2(-out) + ' m outside the boundary of the land. Move its corners inside (select the fence), or set it back from the land again (Properties, Site).', '');
  }
  for (const b of S.bays) {
    const E = b.sf.E / 1000, out1 = [], near = [];
    let worst = Infinity;
    for (const R of b.placed) {
      let w = Infinity;
      for (const t of R.term) for (const v of Object.values(t)) if (v[2] > 0) w = Math.min(w, inset(R.toWorld(v)));
      if (R.el.type === 'gantry') for (const v of R.ends) w = Math.min(w, inset(R.toWorld(v)));
      if (w < 0) out1.push(R.el.desig || R.defn.desig); else if (w < E) near.push(R.el.desig || R.defn.desig);
      worst = Math.min(worst, w);
    }
    if (out1.length) add('bay-out', 'error', b.id, b.bay.name + ' is outside the fence', (out1.length === b.placed.length ? b.bay.free ? 'All of it' : 'The whole bay' : out1.join(', ')) + ' outside the fence. Move the yard, or fit the land to the design (Properties, Site).', '');
    else if (near.length) add('bay-fence', 'error', b.id, b.bay.name + ' too close to the fence', near.join(', ') + ': live parts ' + m2(worst) + ' m inside the fence, under E = ' + m2(E) + ' m.', citing(b.sf, 'E'), [worst, E, 'm', 'E']);
  }
  for (const yi of S.yards) for (const bus of yi.buses) {
    let worst = Infinity;
    for (const ph of bus.phases) for (const p of ph) worst = Math.min(worst, inset(p));
    if (worst < yi.sf.E / 1000) add('bus-fence', 'error', bus.id, bus.bus.name + (worst < 0 ? ' runs outside the fence' : ' too close to the fence'), (worst < 0 ? 'The busbar crosses the fence.' : 'Busbar ends ' + m2(worst) + ' m inside the fence, under E = ' + m2(yi.sf.E / 1000) + ' m.'), citing(yi.sf, 'E'), worst < 0 ? null : [worst, yi.sf.E / 1000, 'm', 'E']);
  }
  // A road bend tighter than its corner radius: the pieces either side are too short for the arc
  for (const R of items) if (R.item.type === 'road' && S.net && S.net[R.item.id]) for (const A of S.net[R.item.id].arcs) {
    // Still 9 m or more inside, a low loader turns (road.js, Corner radius): a note, not a warning
    if (A.rq != null && A.ri < A.rq - 0.05) add('bend', A.ri < 9 - 0.05 ? 'warn' : 'info', R.item.id, (R.item.desig || R.defn.desig) + ': bend tighter than its corner radius', 'The inside kerb turns on ' + m2(A.ri) + ' m, under the ' + m2(A.rq) + ' m corner radius set: a piece either side, or a road branching off near the corner, leaves no room for the full arc. Lengthen the pieces, move the branch along, or lower the corner radius.');
  }
  for (const R of items) {
    // An entrance road may cross the fence, but neither kerb can cut
    // across a missing corner of the land between two inside endpoints.
    const road = R.item.type === 'road', pts = foot(R);
    const ins = Math.min(...pts.map((a,i) => st.poly
      ? edgeRoom(a, pts[(i+1)%pts.length], road ? st.boundary : f)
      : road ? onLand(a) : inset(a)));
    if (R.item.type === 'tower') continue;   // (a line's first structure stands outside)
    if (ins < (road ? -0.01 : 0)) add('item-out', 'error', R.item.id, (R.item.desig || R.defn.desig) + (R.item.type === 'road' ? ' runs off the land' : ' outside the fence'), 'Move it inside, or make the site larger.', '');
    else if ((R.item.type === 'tx' || R.item.type === 'reactor') && R.term.hv) {
      const sf = safety(insulationAt(d, R.P.hv)), E = sf.E / 1000;
      const w = Math.min(...R.term.hv.map(inset));
      if (w < E) add('tx-fence', 'error', R.item.id, R.item.desig + ' too close to the fence', 'HV bushings ' + m2(w) + ' m inside the fence, under E = ' + m2(E) + ' m.', citing(sf, 'E'), [w, E, 'm', 'E']);
    }
  }

  // ---- Fence height and the earth grid
  const fh = d && d.site ? d.site.fenceH : 2.5, au = S.yards.some(yi => yi.c && yi.c.basis === 'au');
  if (fh < 1.8) add('fence-low', 'warn', null, 'Fence too low', 'The perimeter fence is ' + m2(fh) + ' m high. IEC 61936-1 asks for at least 1.8 m' + (au ? ', and its Australian difference for 2.5 m.' : '.'), 'IEC 61936-1 clause 7.2.6', [fh, au ? 2.5 : 1.8, 'm']);
  else if (au && fh < 2.5) add('fence-au', 'warn', null, 'Fence lower than AS 2067 asks', 'The perimeter fence is ' + m2(fh) + ' m high; on an Australian basis it is at least 2.5 m.', 'IEC 61936-1 clause 7.2.6, Australian national difference', [fh, 2.5, 'm']);
  if (S.site && S.site.grid && S.bays.length) {
    const G = S.site.grid, rho = (d.site && d.site.rho) || 100, E = gridCalc(G, rho, gridCurrent(d, S));
    const fig = 'A ' + m2(G.mesh) + ' m mesh, ' + Math.round(G.len) + ' m of copper and ' + G.rods + ' rods: grid resistance ' + E.Rg.toFixed(2) + ' Ω, ground potential rise ' + Math.round(E.GPR) + ' V for ' + (E.Ig / 1000).toFixed(1) + ' kA into the grid' + (cabledIn(S) && !(d.site && d.site.If > 0) ? ' (30% of the fault: every circuit comes in by cable and its screens carry the rest)' : '') + ' in ' + rho + ' Ω·m soil. Touch ' + Math.round(E.Em) + ' V against ' + Math.round(E.Et) + ' V allowed, step ' + Math.round(E.Es) + ' V against ' + Math.round(E.Est) + ' V (50 kg, ' + E.ts + ' s, 150 mm of crushed rock).';
    if (E.ok) add('grid-ok', 'info', null, 'Earth grid checked', fig + ' A concept estimate: confirm it with measured soil resistivity and the fault current split at detailed design.', 'IEEE 80, AS 2067 Section 8');
    else add('grid-touch', 'warn', null, 'Earth grid touch or step voltage too high', fig + ' Close the mesh, add rods, or take a lower fault current into the grid if the earthwires and cable sheaths carry more of it.', 'IEEE 80, AS 2067 Section 8', E.Em > E.Et ? [E.Em, E.Et, 'V', '', 'max'] : [E.Es, E.Est, 'V', '', 'max']);
  }

  // ---- Shielding
  const masts = items.some(R => R.item.type === 'mast');
  const drawnEw = Object.values(S.wires || {}).some(R => R.P.kind === 'ew'), noWire = S.ewNone && !drawnEw && !masts;
  const peaks = S.shieldWires || drawnEw || Object.values(S.els).some(R => R.el.type === 'gantry' && R.P.peak > 0);
  // (with every switchboard indoors and nothing live in the open, the buildings' own lightning
  // protection system covers the site, IEC 62305)
  const enclosed = S.bays.length && S.bays.every(b => b.indoor) && !livePoints(S, 2).length;
  if (enclosed && !masts && !peaks) add('shield-none-needed', 'info', null, 'Nothing live in the open', 'Every switchboard is indoors and the transformers are connected by cable, so no busbar or conductor is exposed to a lightning strike. The buildings take a lightning protection system of their own (IEC 62305): air terminals on the roof and down conductors to the earth grid.', 'IEC 62305');
  else if (S.bays.length && !masts && !peaks) add('no-shield', 'warn', null, 'No lightning shielding', 'There are no lightning masts and no shield wire peaks on the gantries. Add masts or shield wires and check the zone they protect.', 'IEEE 998');
  else if (S.bays.length) {
    const Rs = (d && d.site && d.site.Rs) || 24, rsp = rollingSphere(S, Rs);
    const aloft = 'string a shield wire over them between two peaks (Shield wire, under Conductors and cables)';
    if (rsp.exposed.length && noWire) add('no-shield', 'warn', null, 'No lightning shielding', 'There are no lightning masts and no shield wires, and a ' + Rs + ' m rolling sphere reaches ' + rsp.exposed.length + ' of ' + rsp.n + ' points on the busbars and overhead conductors. Add masts, or ' + aloft + '.', 'IEEE 998 rolling sphere');
    else if (rsp.exposed.length) {
      const p = rsp.exposed.reduce((a, b) => b[2] > a[2] ? b : a);
      add('shield-out', 'warn', null, 'Conductors outside the shielded zone', rsp.exposed.length + ' of ' + rsp.n + ' points on the busbars and overhead conductors can be reached by a ' + Rs + ' m rolling sphere, the highest at x ' + m2(p[0]) + ', y ' + m2(p[1]) + ', ' + m2(p[2]) + ' m up. ' + (masts ? 'Add a mast near them, raise the masts or ' + aloft + '.' : 'The shield wires do not cover them: add lightning masts (Lightning masts in Quick Builder places them), or ' + aloft + '.') + ' Rolling sphere, over the Plan, a Section or 3D, marks them in red.', 'IEEE 998 rolling sphere');
    } else add('shield-ok', 'info', null, 'Lightning shielding checked', 'A ' + Rs + ' m rolling sphere reaches none of the ' + rsp.n + ' points tested on the busbars and overhead conductors, each settled to about a centimetre. Rolling sphere, over the Plan, a Section or 3D, draws the zone it shields. Confirm it with a shielding study at detailed design.', 'IEEE 998 rolling sphere');
  }

  // ---- Shield wires: landed on the structures and through them to the earth grid
  const ew = S.ew;
  if (ew && ew.n) {
    const fig = ew.n + ' shield wire span' + (ew.n === 1 ? '' : 's') + ', ' + Math.round(ew.len) + ' m in all, clamped to the peaks of ' + ew.structures + ' structure' + (ew.structures === 1 ? '' : 's') + (ew.nets > 1 ? ' in ' + ew.nets + ' separate runs' : ' as one network') + '. Each clamp is bonded to its peak by a copper jumper, and each column runs down to a pier with a riser to the earth grid.';
    if (ew.loose) add('ew-loose', 'warn', null, 'Shield wire not landed on a structure', ew.loose + ' shield wire span' + (ew.loose === 1 ? ' ends' : 's end') + ' away from any structure\'s peak, so a strike on it has no path to the earth grid. Move the structure or its peak so the wire lands on a clamp. ' + fig, 'IEEE 998, IEEE 80');
    else add('ew-ok', 'info', null, 'Shield wires bonded to the earth grid', fig + (ew.nets > 1 && !(d && d.site && d.site.ewLink) ? ' Shield wires strung between structures, in the site\'s properties, make them one network, so a strike\'s current shares out over more structures; leaving each on its own is also common practice.' : ''), 'IEEE 998, IEEE 80');
  }

  const order = { error: 0, warn: 1, info: 2 };
  out.sort((a, b) => order[a.sev] - order[b.sev]);
  // What the designer accepted, and what leaves with plant to be removed (findings.js)
  settle(out, d);
  S.dev = deviations(d, out);
  return out;
}

/* An indoor switchboard (indoor.js). Its panels are type tested as a whole (IEC 62271-200), so
   clearances in air inside them are the maker's; what is checked is how the bays are tied, and
   the room the board stands in: the operating aisle and the clear height. */
function indoorChecks(yi, S, d, add) {
  const y = yi.yard, G = yi.indoor, bays = S.bays.filter(b => b.yardId === y.id);
  add('indoor', 'info', y.id, y.name + ': indoor switchgear', gearText(y) + ': ' + G.panels.length + (G.hv ? ' bays' : ' panels') + ' in a line ' + m2(G.Lp) + ' m long, ' + m2(G.D) + ' m deep, busbars ' + G.Ibus + ' A. The room is ' + m2(G.inner.u1 - G.inner.u0) + ' × ' + m2(G.inner.s1 - G.inner.s0) + ' m inside, ' + m2(G.room) + ' m clear, with a ' + m2(G.aisle) + ' m operating aisle.', 'IEC 62271-200');
  if (!y.buses.length && bays.length) add('no-busbar', 'warn', y.id, y.name + ' has no busbar', 'Add a busbar section so the panels have something to connect to.');
  for (const b of bays) {
    const bay = b.bay, role = roleOf(bay);
    if (!b.placed.length) { if (role !== 'spare') add('empty', 'info', b.id, bay.name + ' is empty', 'Add equipment from the palette, or mark it as a spare panel.'); continue; }
    if (['inc', 'txf', 'fdr', 'vt'].includes(role) && y.buses.length && !busesOf(d, bay).size) add('no-tie', 'warn', b.id, bay.name + ' is not connected to a busbar', 'Tie its breaker (or its voltage transformer) to a busbar section (Properties, Connected to).');
    if ((role === 'inc' || role === 'txf' || role === 'fdr') && !bay.eq.some(e => e.type === 'cb' || e.type === 'cbdt')) add('no-breaker', 'warn', b.id, bay.name + ' has no breaker', 'An incomer or feeder panel switches its circuit with a breaker. Add one and tie it to the busbar.');
    if (feedsOf(bay).some(f => !S.items[f.item])) add('feed-gone', 'warn', b.id, bay.name + ' feeds a transformer that is gone', 'Pick the transformer it feeds in its properties, or clear it.');
  }
  const minAisle = G.gear === 'mc' ? Math.round((0.55 * G.D + 1.2) * 10) / 10 : G.hv ? 2.0 : 1.4;
  if (G.aisle < minAisle - 0.005) add('aisle', 'warn', y.id, y.name + ': operating aisle too narrow', 'The aisle in front of the panels is ' + m2(G.aisle) + ' m. ' + (G.gear === 'mc' ? 'Drawing a breaker out on its service trolley, with room to pass it, needs about ' : 'Operating the panels and moving one in or out needs about ') + m2(minAisle) + ' m.', 'IEC 61936-1 7.5, maker\'s installation instructions', [G.aisle, minAisle, 'm']);
  const minRoom = G.gear === 'mc' ? Math.max(3.0, G.Hd + 0.3) : G.H + 0.5;
  if (G.room < minRoom - 0.005) add('room-low', 'warn', y.id, y.name + ': room too low', 'The clear height of the room is ' + m2(G.room) + ' m; ' + (G.gear === 'mc' ? 'the arc gas duct over the panels and its way out of the room need at least ' : 'lifting a panel into place and its pressure relief need at least ') + m2(minRoom) + ' m.', 'IEC 62271-200 internal arc classification, maker\'s installation instructions', [G.room, minRoom, 'm']);
}

function bayChecks(b, yi, S, d, add) {
  const sf = yi.sf, c = b.c, N = sf.N / 1000, Npp = sf.Npp / 1000, H = sf.H / 1000;
  const bay = b.bay;
  if (!b.placed.length) { if (bay.kind !== 'spare') add('empty', 'info', b.id, bay.name + ' is empty', 'Add equipment from the palette, or mark it as a future bay.'); return; }
  const col = !bay.inline && !bay.free;
  if (bay.free && !(d.wires || []).some(w => [w.a, w.b].some(e => e.o && bay.eq.some(q => q.id === e.o)))) add('free-open', 'warn', b.id, bay.name + ' is connected to nothing', 'It stands on its own: run a conductor to it (Draw, then its kind), from one connection point to the other.');
  if (col && yi.buses.length && !bay.eq.some(e => e.link) && !busesOf(d, bay).size) add('no-tie', 'warn', b.id, bay.name + ' is not connected to a busbar', 'Tie its first disconnector to a busbar (Properties, Connected to), or run a conductor from it to one.');
  if (feedsOf(bay).some(f => !S.items[f.item])) add('feed-gone', 'warn', b.id, bay.name + ' feeds a transformer that is gone', 'Pick the transformer it feeds in its properties, or clear it.');
  if (isEnd(bay)) {
    if (yi.buses.length && !yi.buses.some(B => B.id === bay.bus)) add('end-gone', 'warn', b.id, bay.name + ' stands at the end of a busbar that is gone', 'It stands at the ' + (bay.end > 0 ? 'end' : 'start') + ' of ' + yi.buses[0].bus.name + ' instead. Pick its busbar in its properties.');
  } else if (col) {
    const cols = yi.buses.filter(bus => (bus.bus.from == null || bus.bus.from <= bay.col) && (bus.bus.to == null || bus.bus.to >= bay.col));
    if (yi.buses.length && !cols.length) add('past-bus', 'warn', b.id, bay.name + ' is beyond the busbars', 'No busbar runs past column ' + (bay.col + 1) + '.');
  }
  // Equipment overlapping along the bay
  const P = b.placed.slice().sort((p, q) => p.el.x - q.el.x);
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], e = P[i + 1];
    if (a.el.link || e.el.link || a.mountId === e.el.id || e.mountId === a.el.id) continue;
    const gap = e.el.x - a.el.x - (a.len + e.len) / 2;
    if (gap < 0.2) add('overlap', 'warn', [e.el.id, a.el.id], (a.el.desig || a.defn.desig) + ' and ' + (e.el.desig || e.defn.desig) + ' overlap', 'In ' + bay.name + ' they are ' + m2(e.el.x - a.el.x) + ' m apart, centre to centre; give them at least ' + m2((a.len + e.len) / 2 + 0.2) + ' m.', 'Substation practice', [e.el.x - a.el.x, (a.len + e.len) / 2 + 0.2, 'm']);
  }
  for (const R of b.placed) {
    const nm = (R.el.desig || R.defn.desig) + ' (' + R.defn.short.toLowerCase() + ')';
    if (R.el.type === 'lt' && R.P.mount === 'cvt' && !R.mountId)
      add('trap-support', 'warn', R.el.id, nm + ' has no support', 'Set Along the bay to the same distance as the CVT in this bay, or choose a separate pedestal.');
    if (R.el.type === 'ds' && R.live.some(l => l.contactGap > 0.001))
      add('contact', 'error', R.el.id, nm + ' cannot reach its closed position', 'The busbar is too low for the folded linkage and its contact head. Check the busbar, post and support heights.');
    // Heights
    const lows = R.live.map(l => l.lowZ).filter(v => v != null);
    const low = lows.length && Math.min(...lows) < H - 0.005, bases = R.live.map(l => l.insBase).filter(v => v != null), B0 = (sf.base || 2250) / 1000, sunk = bases.length && Math.min(...bases) < B0 - 0.005;
    // (behind a barrier fence the height gives way to the stand-off from the barrier)
    const F = low || sunk ? fencedOff(S, livePts(R), N, c.Um) : null;
    if (F && F.ok) add('fenced', 'info', [R.el.id, F.R.item.id], nm + ' fenced off by ' + F.R.item.desig, 'In ' + bay.name + ' its ' + (low ? 'lowest live part is at ' + m2(Math.min(...lows)) + ' m, under H = ' + m2(H) + ' m' : 'insulation starts at ' + m2(Math.min(...bases)) + ' m') + ', and it stands ' + m2(F.room) + ' m or more inside the barrier (' + m2(F.need) + ' m asked).', 'IEC 61936-1 7.2.3');
    else if (F && !F.low) add('barrier-near', 'error', [R.el.id, F.R.item.id], nm + ' too close to ' + F.R.item.desig, 'Its live parts come within ' + m2(Math.max(0, F.room)) + ' m of the barrier, which stands off ' + m2(F.need) + ' m. Make the enclosure larger.', 'IEC 61936-1 7.2.3', [Math.max(0, F.room), F.need, 'm']);
    const bare = !F || F.low;
    if (low && bare) add('live-low', 'error', R.el.id, nm + ': live parts too low', 'In ' + bay.name + ' the lowest live part is at ' + m2(Math.min(...lows)) + ' m, under H = ' + m2(H) + ' m. Raise the support, or put a barrier fence round it.', citing(sf, 'H'), [Math.min(...lows), H, 'm', 'H']);
    if (R.el.type === 'ds' && R.P.variant === 'pg' && c.Um < 72.5) add('pg-kv', 'warn', R.el.id, nm + ': no pantograph at this voltage', 'Pantograph disconnectors are made from 72.5 kV (Hitachi Energy, Hapam, SERW). At ' + c.kv + ' kV use a centre break or a vertical break.', 'Makers\' ranges');
    if (sunk && bare) add('base-low', 'error', R.el.id, nm + ': insulation base too low', 'The base of its insulation is ' + m2(Math.min(...bases)) + ' m up; it should be at least ' + m2(B0) + ' m where people walk.', sf.typed.includes('base') ? citing(sf, 'base') : B0 > 2.25 ? 'AS 2067 ground clearance' : 'IEC 61936-1 7.2', [Math.min(...bases), B0, 'm']);
    // Phase to phase across the bay
    const ph = R.term.map(t => (t.a || t.t || t.b)[1]);
    for (let k = 0; k < R.live.length - 1; k++) {
      const A = R.live[k], B = R.live[k + 1];
      if (!A || !B || ph[k] == null || ph[k + 1] == null) continue;
      const s = Math.abs(ph[k + 1] - ph[k]);
      const closed = s - A.halfW - B.halfW;
      const open = s - Math.max(A.reach || 0, A.halfW) - B.halfW;
      if (closed < Npp - 0.005) { add('phases', 'error', R.el.id, nm + ': phases too close', 'Phase to phase ' + mm(closed) + ' mm in ' + bay.name + ', under ' + sf.Npp + ' mm.', sf.ref, [closed, Npp, 'mm', 'N']); break; }
      if (open < Npp - 0.005) { add('blade', 'error', R.el.id, nm + ': open blade too close to the next phase', 'With the blade open, ' + mm(open) + ' mm to the next phase in ' + bay.name + ', under ' + sf.Npp + ' mm. Use a double break or vertical break disconnector, or widen the phase spacing.', sf.ref, [open, Npp, 'mm', 'N']); break; }
    }
  }
  // Outer phase to the gantry legs: the live parts beside the legs, the gantry's own and any
  // equipment whose body comes within N of them along the bay (a line trap twenty metres down
  // the bay is not beside them)
  const g = b.placed.find(R => R.el.type === 'gantry');
  if (g) {
    const cw = Math.min(1.4, Math.max(0.6, 0.5 + 0.0016 * c.Um));
    const near = b.placed.filter(R => R === g || Math.abs(R.el.x - g.el.x) - (R.len || 0) / 2 - cw / 2 < N);
    const hw = Math.max(0, ...near.flatMap(R => R.live.map(l => (l && l.halfW) || 0)));
    const gap = b.F.W / 2 - cw / 2 - c.p - hw;
    if (gap < N) add('gantry-steel', 'error', g.el.id, bay.name + ': phase to earth at the gantry', 'The outer phase is ' + mm(gap) + ' mm from the gantry steel, under N = ' + sf.N + ' mm. Widen the bay or close the phase spacing.', sf.ref, [gap, N, 'mm', 'N']);
  }
}

/* ---- Geometry ----------------------------------------------------------------------------- */
// Plan footprint of an item, as a world polygon.
export function footprint(R) {
  const P = R.P, out = R.out;
  let hx, hy, cx = 0, cy = 0;
  if (out.foot) { hx = out.foot.x; hy = out.foot.y; }
  else if (R.item.type === 'road' || R.item.type === 'trench' || R.item.type === 'bld' || R.item.type === 'kiosk') { hx = P.L / 2; hy = P.W / 2; }
  else if (R.item.type === 'fw') { hx = P.L / 2; hy = P.T / 2; }
  else {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of out.prims) {
      const pts = p.k === 'box' ? [[p.c[0] - p.s[0] / 2, p.c[1] - p.s[1] / 2], [p.c[0] + p.s[0] / 2, p.c[1] + p.s[1] / 2]] : p.p ? [[p.p[0] - (p.r || 0), p.p[1] - (p.r || 0)], [p.p[0] + (p.r || 0), p.p[1] + (p.r || 0)]] : p.c ? [[p.c[0] - (p.r || 0), p.c[1] - (p.r || 0)], [p.c[0] + (p.r || 0), p.c[1] + (p.r || 0)]] : [];
      for (const q of pts) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
    }
    if (!isFinite(x0)) { x0 = y0 = -0.5; x1 = y1 = 0.5; }
    hx = (x1 - x0) / 2; hy = (y1 - y0) / 2; cx = (x0 + x1) / 2; cy = (y0 + y1) / 2;
  }
  return [[cx - hx, cy - hy], [cx + hx, cy - hy], [cx + hx, cy + hy], [cx - hx, cy + hy]].map(p => R.toWorld([p[0], p[1], 0]));
}

/* A fire wall between oil-filled plant A and what stands beside it (its plan outline pg; B, when it
   is oil-filled plant too): a wall item across the way from the middle of A to the nearest of it,
   or a wall of A's or B's own on that side. */
function wallBetween(A, pg, walls, B = null) {
  const a = [A.item.x, A.item.y], b = nearOn(a, pg);
  if (ownWall(A, B ? [B.item.x, B.item.y] : b) || (B && ownWall(B, a))) return true;
  return walls.some(W => footprint(W).some((p, i, w) => segX(a, b, p, w[(i + 1) % w.length])));
}
// A transformer's own fire walls stand at its ±y ends: is one on the side of `other`?
function ownWall(R, other) {
  const fw = R.P.fw;
  if (!fw || fw === 'none') return false;
  const dx = other[0] - R.item.x, dy = other[1] - R.item.y, ly = -dx * Math.sin(R.yaw) + dy * Math.cos(R.yaw), lx = dx * Math.cos(R.yaw) + dy * Math.sin(R.yaw);
  return Math.abs(ly) >= Math.abs(lx) && (fw === 'both' || (fw === 'r' && ly > 0) || (fw === 'l' && ly < 0));
}
// The nearest point of an outline to p
function nearOn(p, pg) {
  let best = null, dm = Infinity;
  pg.forEach((q, i) => {
    const r = pg[(i + 1) % pg.length], dx = r[0] - q[0], dy = r[1] - q[1], t = Math.max(0, Math.min(1, ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / (dx * dx + dy * dy || 1)));
    const n = [q[0] + dx * t, q[1] + dy * t], d = Math.hypot(n[0] - p[0], n[1] - p[1]);
    if (d < dm) { dm = d; best = n; }
  });
  return best;
}
function segX(p, q, r, s) {
  const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  return o(p, q, r) !== o(p, q, s) && o(r, s, p) !== o(r, s, q);
}
function inPoly(pt, pg) {
  let ins = false;
  for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) {
    const a = pg[i], b = pg[j];
    if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) ins = !ins;
  }
  return ins;
}
function ptSeg2(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]);
}
/* Distance between two convex polygons in plan; negative (by the depth of the deepest corner)
   when they overlap. */
export function polyDist(A, B) {
  let inside = 0;
  for (const p of A) if (inPoly(p, B)) inside = Math.max(inside, Math.min(...B.map((q, i) => ptSeg2(p, q, B[(i + 1) % B.length]))));
  for (const p of B) if (inPoly(p, A)) inside = Math.max(inside, Math.min(...A.map((q, i) => ptSeg2(p, q, A[(i + 1) % A.length]))));
  for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) if (segX(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])) inside = Math.max(inside, 1e-6);
  if (inside > 0) return -inside;
  let dmin = Infinity;
  for (const p of A) for (let j = 0; j < B.length; j++) dmin = Math.min(dmin, ptSeg2(p, B[j], B[(j + 1) % B.length]));
  for (const p of B) for (let j = 0; j < A.length; j++) dmin = Math.min(dmin, ptSeg2(p, A[j], A[(j + 1) % A.length]));
  return dmin;
}
