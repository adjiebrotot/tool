/* The equipment schedule: what the design holds, counted the way a bill of quantities counts it
   (three-phase sets of bay equipment, single items of plant, lengths and areas of site works). */

import { isCoil, coilKva } from './parts/earthing-resistor.js';
import { bayQuantity } from './library.js';
import { isTx, ratio, ratings } from './windings.js';
import { designations, eqTag } from './names.js';
import { ratingTextOf } from './sld.js';
import { area, perimeter } from './plot.js';
import { GEAR, ROLE, roleOf, partName } from './indoor.js';
import { STATUS, statusMap } from './status.js';
import { feedsItem } from './model.js';
import { CONN_KINDS, isLive } from './parts/connection.js';
import { sySpec } from './parts/synchronous-condenser.js';
import { filterOf, filterName } from './parts/harmonic-filter.js';
import { plateCtx } from './plates.js';
import { isSecurity } from './perimeter.js';
import { noiseWallArea } from './parts/noise-wall.js';
import { classOf } from './parts/common.js';
import { holds } from './hybrid.js';
import { statcomSpec, statcomWorks } from './parts/statcom.js';
import { KIND_WORD } from './cables.js';

const r1 = v => Math.round(v * 10) / 10;
// Mass of an oil-filled unit, for its foundation and its delivery route
const massTxt = R => R.out && R.out.mass && R.out.mass.total ? ', about ' + R.out.mass.total + ' t filled (' + R.out.mass.ship + ' t to transport)' : '';

/* Each row: { group, desig, item, desc, rating, spec, unit, qty, bays }. desc says what kind it is
   (break type, earthing switch, units), rating what it is rated for (Um and the insulation levels
   of IEC 60071-1 for switchgear and instrument transformers, the nameplate for plant); spec is the
   two together, for a one-line listing. Bay equipment is counted in three-phase sets, its
   designations (=A01-Q0, IEC 81346 tags with DIN 40719-2 letter codes) listed as they stand in the bays. */
export function schedule(S, d) {
  const rows = [];
  const eq = new Map();
  const names = designations(d);
  // Each status is counted on its own: what is bought, what stands already, what comes later or goes
  const sm = statusMap(d), of = id => sm.get(id) || 'new';
  for (const R of Object.values(S.els)) {
    // (a switchboard's breakers and transformers are bought as its panels, counted below)
    if (R.indoor) continue;
    const P = R.P, y = R.yard || {}, kv = R.c.kv;
    const parts = [];
    if (R.el.type === 'ds') {
      parts.push(({ cb: 'centre break', db: 'double break', vb: 'vertical break', pg: 'pantograph', kn: 'knee type' }[P.variant]));
      if (P.es === 'a' || P.es === 'both') parts.push('bus side earth ' + P.earthA);
      if (P.es === 'b' || P.es === 'both') parts.push('line side earth ' + P.earthB);
    }
    if (R.el.type === 'hyb') parts.push(...holds(P));
    if (R.el.type === 'cb') parts.push(({ quad: 'four breaks per pole', double: 'two breaks per pole', vac: 'vacuum interrupter' })[P.variant] || 'one break per pole');
    if (P.state) parts.push((R.el.type === 'hyb' ? 'breaker ' : '') + 'normally ' + P.state);
    if (R.el.type === 'sa') parts.push(P.units + ' unit' + (P.units > 1 ? 's' : ''));
    if (R.el.type === 'lt') {
      parts.push(R.live.map(l => 'L' + (l.k + 1)).join(' + '));
      parts.push(({ cvt: 'CVT mounted', post: 'post mounted', hang: 'suspended' })[P.mount]);
    }
    if (R.el.type === 'gantry') parts.push('beam at ' + P.beamZ + ' m');
    if (R.P.mat === 'poly') parts.push('composite insulators');
    const desc = parts.filter(Boolean).join(', ');
    const rate = R.el.type === 'gantry' ? [] : ratingTextOf(S, R.el);
    const rating = R.el.type === 'gantry' ? kv + ' kV bays' : [kv + ' kV, Um ' + R.c.Um + ' kV' + (y.LI ? ', LIWV ' + y.LI + ' kV' : '') + (y.SI ? ', SIWV ' + y.SI + ' kV' : ''), ...rate].join(', ');
    const key = of(R.el.id) + '|' + R.el.type + '|' + desc + '|' + rating;
    const count = bayQuantity(R);
    const unit = R.el.type === 'gantry' ? 'structure' : count === 1 ? 'no.' : 'set of ' + count;
    const e = eq.get(key) || { st: of(R.el.id), group: 'Bay equipment', desig: '', ds: new Set(), item: R.defn.name, desc, rating, spec: [desc, rating].filter(Boolean).join(', '), unit, qty: 0, bays: [] };
    e.qty++; e.bays.push(R.bay.name); e.ds.add(eqTag(names, R.bay.id, R.el.desig || R.defn.desig));
    eq.set(key, e);
  }
  for (const e of eq.values()) { e.desig = [...e.ds].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).join(', '); delete e.ds; }
  rows.push(...[...eq.values()].sort((a, b) => a.item.localeCompare(b.item) || a.rating.localeCompare(b.rating, 'en', { numeric: true }) || a.desc.localeCompare(b.desc)));
  rows.push(...boardRows(S, names, of));
  // Busbars: length of each phase conductor or tube
  for (const yi of S.yards) for (const b of yi.yard && yi.indoor ? [] : yi.buses) {
    const L = b.u1 - b.u0;
    const desc = (b.type === 'tubular' ? 'tubular, Ø' + Math.round(yi.c.tube * 1000) + ' mm' : (b.type === 'stacked' ? 'strung conductor, phases stacked on poles, Ø' : 'strung conductor, Ø') + Math.round(yi.c.cond * 1000) + ' mm') + ', at ' + b.z + ' m', rating = yi.yard.kv + ' kV, Um ' + yi.yard.Um + ' kV';
    rows.push({ st: of(b.bus.id), group: 'Busbars', desig: '', item: b.bus.name + ' (' + yi.yard.name + ')', desc, rating, spec: desc + ', ' + rating, unit: 'm (3 phases)', qty: r1(3 * L) });
  }
  // The conductors: the bays' own, by size, then those run by hand
  const cl = new Map(), add = (key, row, len) => { const e = cl.get(key) || Object.assign({ st: 'new', group: 'Conductors and cables', desig: '', ds: [], rating: '', unit: 'm', qty: 0 }, row); e.qty += len; cl.set(key, e); return e; };
  const long = pts => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); return L; };
  const what = (k, d1, n, spec) => (spec ? spec + ', ' : '') + (k === 'tube' ? 'tube, Ø' : 'Ø') + d1 + ' mm' + (n > 1 ? ', ' + n + ' a phase' : '');
  for (const b of S.bays) if (!b.indoor) for (const c of [...b.conds, ...(b.cables || [])]) {
    const own = (b.bay.runs && b.bay.runs[c.ru]) || {}, k = c.kind ? (c.rigid ? 'tube' : 'cond') : 'cable', n = c.n || 1, y = (S.yards.find(v => v.id === b.yardId) || {}).yard || {};
    const desc = what(k, c.d || Math.round((b.c || {}).cond * 1000) || 30, n, own.spec);
    add([of(b.id), k, y.kv, desc].join('|'), { st: of(b.id), item: k === 'cable' ? 'Power cable, bay to plant' : k === 'tube' ? 'Bay connections, tubular' : 'Bay connections and droppers', desc, rating: y.kv + ' kV' }, long(c.pts) * n);
  }
  for (const R of Object.values(S.wires || {})) {
    const P = R.P, kv = R.kv, desc = what(P.kind, P.d, P.n || 1, P.spec);
    const e = add([of(R.item.id), 'w', P.kind, kv, desc].join('|'), { st: of(R.item.id), item: CONN_KINDS.find(k => k[0] === P.kind)[1], desc, rating: kv ? kv + ' kV' : '' }, R.paths.reduce((a, p) => a + long(p), 0) * (P.n || 1));
    e.ds.push(R.item.desig);
  }
  for (const e of cl.values()) { e.desig = e.ds.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).join(', '); delete e.ds; e.qty = r1(e.qty); e.spec = [e.desc, e.rating].filter(Boolean).join(', '); rows.push(e); }
  // Plant and site items
  const items = new Map();
  for (const R of Object.values(S.items)) {
    const it = R.item, P = R.P;
    if (['road', 'trench', 'fw', 'nwall', 'barrier'].includes(it.type) || isSecurity(it)) continue;
    let spec = '', desc = '';
    if (isTx(it.type)) {
      const three = it.type === 'tx3';
      const cool = { ONAN: 'ONAN', ONAF: 'ONAN/ONAF', OFAF: 'OFAF' }[P.cooling] || P.cooling, z = +P.z > 0 ? +P.z : (P.hv >= 220 ? 14 : P.mva >= 30 ? 12 : 8);
      spec = ratings(it.type, P) + ' MVA, ' + ratio(it.type, P) + (P.tv > 0 && R.term && R.term.tv ? '/' + P.tv : '') + ' kV, ' + P.vector + ', ' + cool + ', Z ' + (three ? [z, P.zhl, P.zml].join('/') : z) + ' %, ' + (P.oltc === 'detc' ? 'DETC ' + (P.taps || '±5 %') : 'OLTC ' + (P.taps || '±10 %')) + ', ' + Math.round(P.oil).toLocaleString('en') + ' L oil' + massTxt(R);
    }
    else if (it.type === 'pst') {
      const cool = { ONAN: 'ONAN', ONAF: 'ONAN/ONAF', OFAF: 'OFAF' }[P.cooling] || P.cooling;
      spec = P.mva + ' MVA, ' + P.hv + ' kV, ±' + P.ang + '° in ±' + Math.round(P.steps) + ' steps, ' + ({ quad: 'quadrature booster, two cores', hex: 'symmetrical, single core' }[P.kind] || 'symmetrical, two cores') + (R.out && R.out.twoTanks ? ' in two tanks' : ' in one tank') + ', ' + cool + ', Z ' + P.z + ' %, ' + Math.round(P.oil).toLocaleString('en') + ' L oil' + massTxt(R);
    }
    else if (it.type === 'reactor') spec = P.mvar + ' Mvar, ' + P.hv + ' kV, ' + Math.round(P.oil).toLocaleString('en') + ' L oil' + massTxt(R);
    else if (it.type === 'statcom') spec = statcomSpec(P, R.out) + massTxt(R);
    else if (it.type === 'capbank') {
      const pl = R.out && R.out.plan;
      spec = P.mvar + ' Mvar, ' + P.kv + ' kV, ' + ({ hbridge: 'H-bridge', estar: 'earthed star' }[P.conn] || 'double star') + (pl ? ', ' + pl.cans + ' units of about ' + pl.kvar + ' kvar, ' + pl.series + ' in series' : '') + ({ ext: ', external fuses', int: ', internal fuses' }[P.fuse] || ', fuseless');
    }
    else if (it.type === 'syncon') spec = sySpec(P);
    else if (it.type === 'hfilter') {
      const F = filterOf(P, plateCtx({ d, S }).hz), pl = R.out && R.out.plan, u = v => +v.toPrecision(3);
      spec = P.mvar + ' Mvar, ' + P.hv + ' kV, ' + filterName(P) + ', ' + (P.conn === 'estar' ? 'earthed' : 'unearthed') + ' star, C ' + [F.C1, F.C2].filter(Boolean).map(u).join('/') + ' µF, L ' + [F.L1, F.L2].filter(Boolean).map(u).join('/') + ' mH' + (F.R ? ', R ' + u(F.R) + ' Ω' : '') + (pl ? ', ' + pl.cans + ' units of about ' + pl.kvar + ' kvar' : '') + ({ ext: ', external fuses', int: ', internal fuses' }[P.fuse] || ', fuseless');
    }
    else if (it.type === 'bld') spec = P.L + ' × ' + P.W + ' m, ' + P.H + ' m high' + (P.label ? ', ' + P.label : '');
    else if (it.type === 'mast') spec = P.h + ' m, ' + (P.style === 'tubular' ? 'tubular' : 'lattice') + (P.lights === 'flood' ? (P.style === 'tubular' && P.lower !== 'ring' ? ', tilt-down, floodlit' : ', floodlit') : '');
    else if (it.type === 'ner') spec = isCoil(P) ? 'arc suppression coil, ' + P.amps + ' A at ' + P.un + ' kV, ' + coilKva(P) + ' kvar' : P.ohm + ' Ω, ' + Math.round(P.un * 1000 / Math.sqrt(3) / P.ohm) + ' A for ' + (P.sec || 10) + ' s';
    else if (it.type === 'zig') spec = P.hv + ' kV, ' + P.amps + ' A for ' + P.sec + ' s' + (P.aux ? ', ' + P.aux + ' kVA station winding' : '');
    else if (it.type === 'aux') spec = P.kva + ' kVA, ' + P.hv + ' kV';
    else if (it.type === 'gab') spec = gabSpec(P);
    else if (it.type === 'kiosk') spec = P.L + ' × ' + P.W + ' × ' + P.H + ' m';
    // Plant carries its nameplate as its rating; a building or a mast its size as its description
    const plate = ['tx', 'tx3', 'pst', 'reactor', 'capbank', 'hfilter', 'statcom', 'syncon', 'gab', 'ner', 'zig', 'aux'].includes(it.type);
    if (!plate) { desc = spec; }
    const key = of(it.id) + '|' + it.type + '|' + spec;
    const e = items.get(key) || { st: of(it.id), group: 'Plant and buildings', desig: '', ds: [], item: R.defn.name, desc, rating: plate ? spec : '', spec, unit: 'no.', qty: 0 };
    e.qty++;
    const fb = S.bays.find(b => feedsItem(b.bay, it.id));
    e.ds.push(fb ? eqTag(names, fb.bay.id, it.desig || R.defn.desig) : (it.desig || R.defn.desig));
    items.set(key, e);
  }
  for (const e of items.values()) { e.desig = e.ds.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).join(', '); delete e.ds; }
  rows.push(...items.values());
  // Site works
  const st = S.site, f = st.fence;
  if (st.poly) rows.push({ group: 'Site works', desig: '', item: 'Land', spec: st.boundary.length + ' corners, ' + r1(perimeter(st.boundary)) + ' m round, ' + d.site.W + ' × ' + d.site.D + ' m across', unit: 'm²', qty: r1(Math.abs(area(st.boundary))) });
  else rows.push({ group: 'Site works', desig: '', item: 'Land', spec: d.site.W + ' × ' + d.site.D + ' m', unit: 'm²', qty: r1(d.site.W * d.site.D) });
  rows.push(...securityRows(S, of));
  if (S.ew && S.ew.n) rows.push({ group: 'Site works', desig: '', item: 'Shield wire', spec: 'galvanised steel strand, 7/3.25 mm, clamped and bonded to the structure peaks, ' + S.ew.n + ' spans', unit: 'm', qty: r1(S.ew.len) });
  if (st.grid) {
    rows.push({ group: 'Site works', desig: '', item: 'Earth grid', spec: 'bare copper 0.6 m deep, ' + st.grid.mesh + ' m mesh, grading ring 1 m outside the fence', unit: 'm', qty: r1(st.grid.len) });
    if (st.grid.rods) rows.push({ group: 'Site works', desig: '', item: 'Earth rod', spec: st.grid.rodL + ' m, copper bonded steel, on the grading ring', unit: 'no.', qty: st.grid.rods });
  }
  if (st.drain && st.drain.separator) rows.push({ group: 'Site works', desig: '', item: 'Oil separator', spec: 'on the yard drain before the soakaway, 10 mg/L oil at the outlet', unit: 'no.', qty: 1 });
  const pitN = k => (st.pits || []).filter(p => p[2] === k).length;
  if (pitN('catch')) rows.push({ group: 'Site works', desig: '', item: 'Catch pit', spec: 'on the perimeter drain', unit: 'no.', qty: pitN('catch') });
  if (pitN('draw') + pitN('joint') + pitN('end')) rows.push({ group: 'Site works', desig: '', item: 'Cable pit', spec: 'trench ends, junctions and duct draw pits', unit: 'no.', qty: pitN('draw') + pitN('joint') + pitN('end') });
  const roads = { asph: 0, conc: 0, grav: 0 };
  let road = 0, trench = 0, ducts = 0, wall = 0, bund = 0, paved = 0, barrier = 0;
  const noise = { steel: 0, conc: 0, block: 0 };
  for (const R of Object.values(S.items)) {
    // A piece's own area and run, as its build measured them: short of a bend it turns at, the arc added
    if (R.item.type === 'road') { const a = R.out.area != null ? R.out.area : R.P.L * R.P.W; road += a; roads[roads[R.P.surf] == null ? 'asph' : R.P.surf] += a; }
    for (const [a, b] of S.net?.[R.item.id]?.ducts || []) ducts += b - a;
    if (R.item.type === 'trench') trench += R.out.run != null ? R.out.run : R.P.L;
    if (R.item.type === 'fw') wall += R.P.L * R.P.H;
    if (R.item.type === 'barrier') barrier += 2 * (R.P.L + R.P.W);
    if (R.item.type === 'nwall') for (const [k, v] of Object.entries(noiseWallArea(R.P))) noise[k] += v;
    if (['tx', 'tx3', 'pst', 'reactor'].includes(R.item.type) && R.P.fw && R.P.fw !== 'none') wall += (R.P.fw === 'both' ? 2 : 1) * (2 * R.out.bund.bx + 1.2) * R.P.fwH;
    if (R.out.bund) { bund += R.out.bund.area * (R.P.bundD || R.out.bund.depth || 0.9); paved += 4 * (R.out.bund.bx + 0.25) * (R.out.bund.by + 0.25); }
    if (R.item.type === 'statcom') { const w = statcomWorks(R.P, R.out); wall += w.wall; paved += w.paved; }
    // (a synchronous condenser is slabs, lane and halls all over, its bund counted above)
    if (R.item.type === 'syncon') { paved += R.out.paved; wall += R.out.wall; noise.steel += R.out.noise; }
    if (['bld', 'dg', 'kiosk'].includes(R.item.type) && R.out.foot) paved += 4 * R.out.foot.x * R.out.foot.y;
  }
  for (const yi of S.yards) if (yi.house) paved += Math.abs(area(yi.house));
  // Crushed rock: the fenced yard and the strip outside the fence, less roads, buildings and bunds
  const fw = f[1][0] - f[0][0], fd = f[2][1] - f[1][1], rw = st.rockW || 0;
  const rock = st.poly ? Math.abs(area(st.rock || f)) : fw * fd + 2 * (fw + fd) * rw + 4 * rw * rw;
  rows.push({ group: 'Site works', desig: '', item: 'Yard surfacing', spec: '150 mm crushed rock, inside the fence and ' + rw + ' m outside it, roads and buildings excluded', unit: 'm²', qty: r1(Math.max(0, rock - road - paved)) });
  for (const [k, on] of [['asph', ''], ['conc', ', concrete slab'], ['grav', ', unsealed crushed rock']]) if (roads[k]) rows.push({ group: 'Site works', desig: '', item: 'Roads', spec: 'access and transformer delivery' + on, unit: 'm²', qty: r1(roads[k]) });
  if (ducts) rows.push({ group: 'Site works', desig: '', item: 'Duct crossings', spec: 'concrete-encased banks under roads', unit: 'm', qty: r1(ducts) });
  if (trench) rows.push({ group: 'Site works', desig: '', item: 'Cable trenches', spec: 'precast, covered', unit: 'm', qty: r1(trench) });
  if (wall) rows.push({ group: 'Site works', desig: '', item: 'Fire walls', spec: 'reinforced concrete', unit: 'm² face', qty: r1(wall) });
  for (const k of Object.keys(noise)) if (noise[k]) rows.push({ group: 'Site works', desig: '', item: 'Noise walls', spec: NOISE[k], unit: 'm² face', qty: r1(noise[k]) });
  if (barrier) rows.push({ group: 'Site works', desig: '', item: 'Barrier fences', spec: 'round equipment with low live parts, with gates', unit: 'm', qty: r1(barrier) });
  if (bund) rows.push({ group: 'Site works', desig: '', item: 'Oil containment', spec: 'bund pits, gross volume', unit: 'm³', qty: r1(bund) });
  for (const r of rows) { if (r.desc == null) r.desc = r.spec || ''; if (r.rating == null) r.rating = ''; r.status = sm.any ? STATUS[r.st || 'new'].name : ''; delete r.st; }
  return rows;
}

/* The fence by the metre, less its gates; each gate, lighting pole and camera pole by what it is.
   Pieces built alike share a row, their tags with them (LP1 to LP12 as a range) */
const NOISE = { steel: 'absorbing steel panels between posts', conc: 'precast concrete, absorbing inner layer', block: 'slotted masonry blocks' };
const FILL = { chain: 'chain link', weld: 'welded mesh panels', fine: 'anti-climb mesh', pal: 'steel palisade', wall: 'precast concrete panels', sheet: 'steel sheet' };
const TOPS = { out: ', five strands of barbed wire', y: ', barbed wire on arms both ways', coil: ', razor wire coil' };
function securityOf(R) {
  const P = R.P, t = R.item.type, n = P.n > 1 ? P.n + ' floodlights' : 'one floodlight', low = { winch: ', lowering winch', hinge: ', hinged' }[P.low] || '';
  if (t === 'fence') return ['Perimeter fence', P.H + ' m high, ' + FILL[P.fill] + (P.fill !== 'wall' && P.plinth === 'yes' ? ' on a concrete plinth' : '') + (TOPS[P.top] || '')];
  if (t === 'gate') return [P.kind === 'ped' ? 'Pedestrian gate' : 'Gate', P.W + ' m wide, ' + P.H + ' m high, ' + ({ swing2: 'two leaves', swing: 'one leaf', slide: 'sliding', ped: 'one leaf' })[P.kind] + ', ' + FILL[P.fill] + (P.kind !== 'ped' && P.drive === 'mot' ? ', motor drive' : '') + ({ card: ', card reader', com: ', card reader and intercom' }[P.acc] || '')];
  if (t === 'light') return [P.H >= 20 ? 'High mast light' : 'Lighting pole', P.H + ' m, ' + n + ' of ' + P.watt + ' W' + low];
  return ['CCTV pole', P.H + ' m' + low + ', ' + ({ fix: 'fixed camera', ptz: 'dome camera', both: 'fixed and dome cameras' })[P.cam] + (P.cam !== 'ptz' && P.ir === 'yes' ? ' with infrared lamp' : '')];
}
function securityRows(S, of) {
  const rows = new Map(), num = s => { const m = /^(.*?)(\d+)$/.exec(s); return m ? [m[1], +m[2]] : null; };
  const order = ['fence', 'gate', 'light', 'cctv'], all = Object.values(S.items).filter(R => isSecurity(R.item)).sort((a, b) => order.indexOf(a.item.type) - order.indexOf(b.item.type));
  for (const R of all) {
    const [item, spec] = securityOf(R), k = [of(R.item.id), item, spec].join('|');
    const e = rows.get(k) || { st: of(R.item.id), group: 'Site works', desig: '', ds: new Set(), item, spec, unit: R.item.type === 'fence' ? 'm' : 'no.', qty: 0 };
    e.qty += R.item.type === 'fence' ? (R.out.len != null ? R.out.len : R.P.L) : 1;
    e.ds.add(R.item.desig || R.defn.desig);
    rows.set(k, e);
  }
  for (const e of rows.values()) {
    const t = [...e.ds].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })), out = [];
    for (let i = 0, j; i < t.length; i = j + 1) {
      for (j = i; j + 1 < t.length; j++) { const a = num(t[j]), b = num(t[j + 1]); if (!a || !b || a[0] !== b[0] || b[1] !== a[1] + 1) break; }
      out.push(...(j - i >= 2 ? [t[i] + ' to ' + t[j]] : t.slice(i, j + 1)));
    }
    e.desig = out.join(', '); e.qty = r1(e.qty); delete e.ds;
  }
  return [...rows.values()];
}

/* A switchboard is bought as panels: one row for each kind of panel at each rating, what it holds
   in its description, as the gear's makers list them; then its power cables, by size, as far as
   the site goes (a feeder's beyond the fence is the line's) */
function boardRows(S, names, of) {
  const rows = [], panels = new Map(), cables = new Map();
  for (const yi of S.yards) {
    const G = yi.indoor;
    if (!G) continue;
    const y = yi.yard, c = yi.c || {}, gear = G.gear;
    const o = G.outer, inr = G.inner, r2 = v => Math.round(v * 100) / 100;
    rows.push({ group: 'Indoor switchgear', desig: '', item: 'Switchgear building', desc: r2(o.u1 - o.u0) + ' × ' + r2(o.s1 - o.s0) + ' m, ' + G.Hr + ' m high, room ' + r2(inr.u1 - inr.u0) + ' × ' + r2(inr.s1 - inr.s0) + ' × ' + G.room + ' m, cable trench under the panels', rating: y.name, unit: 'no.', qty: 1 });
    const head = [y.kv + ' kV, Um ' + y.Um + ' kV' + (y.LI ? ', LIWV ' + y.LI + ' kV' : ''), c.Ik ? c.Ik + ' kA ' + (c.tk || 1) + ' s' : ''].filter(Boolean).join(', ');
    for (const B of S.bays) {
      if (B.yardId !== y.id || !B.indoor) continue;
      const role = roleOf(B.bay), types = B.bay.eq.map(e => e.type);
      for (const p of B.panels || []) {
        const kind = p.part || role, own = p.part === 'riser' ? types.filter(t => t === 'ds') : p.part === 'bt' ? types.filter(t => t !== 'ds') : types;
        const holds = [...new Set(own)].map(t => partName(t, gear, G.hv, B.duct)).filter(Boolean).map(t => t.charAt(0).toLowerCase() + t.slice(1)).join(', ');
        const desc = GEAR[gear].label + ', ' + Math.round(p.w * 1000) + ' mm wide' + (holds ? ', ' + holds : '');
        const rating = head + (kind === 'vt' ? '' : ', ' + p.Ir + ' A') + ', busbars ' + G.Ibus + ' A';
        const key = of(B.bay.id) + '|' + y.id + '|' + kind + '|' + desc + '|' + rating;
        const e = panels.get(key) || { st: of(B.bay.id), group: 'Indoor switchgear', desig: '', ds: new Set(), item: (ROLE[kind] || 'Switchgear') + (G.hv ? ' bay' : ' panel'), desc, rating, spec: desc + ', ' + rating, unit: 'no.', qty: 0, bays: [] };
        e.qty++; e.bays.push(B.bay.name); e.ds.add(names.bays[B.bay.id] + (p.part === 'bt' ? '.1' : p.part === 'riser' ? '.2' : ''));
        panels.set(key, e);
      }
      if (B.duct) rows.push(ductRow(B, y, names, of));
      const cse = (B.placed || []).find(R => R.el.type === 'cse'), size = cse && cse.P.cable ? String(cse.P.cable) : 'Cu XLPE';
      for (const cb of B.cables || []) {
        let L = 0;
        for (let i = 0; i < cb.pts.length - 1; i++) L += Math.hypot(cb.pts[i + 1][0] - cb.pts[i][0], cb.pts[i + 1][1] - cb.pts[i][1], cb.pts[i + 1][2] - cb.pts[i][2]);
        const key = y.kv + '|' + size;
        const e = cables.get(key) || { group: 'Indoor switchgear', desig: '', item: 'Power cable', desc: 'single core, ' + size + ' per phase, from the panels to the transformers and to the fence', rating: y.kv + ' kV, Um ' + y.Um + ' kV', unit: 'm (each core)', qty: 0 };
        e.qty += L * (cb.nc || 1);
        cables.set(key, e);
      }
    }
  }
  for (const r of rows) r.spec = r.desc + ', ' + r.rating;
  for (const e of panels.values()) { e.desig = [...e.ds].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).join(', '); delete e.ds; rows.push(e); }
  for (const e of cables.values()) { e.qty = r1(e.qty); e.spec = e.desc + ', ' + e.rating; rows.push(e); }
  return rows;
}

// A set of gas-to-air bushings by its nameplate, and the duct a panel's circuit goes to it in: its length from the bay to the set
const GAS = { sf6: 'SF6', c4: 'fluoronitrile mixture', air: 'dry air' };
function gabSpec(P) {
  const c = classOf(P.hv);
  return P.hv + ' kV, Um ' + c.Um + ' kV' + (c.LI ? ', LIWV ' + c.LI + ' kV' : '') + ', ' + P.Ir + ' A, ' + GAS[P.gas] + ', ' + (P.mat === 'porc' ? 'porcelain' : 'composite') + ' insulators, ' + P.creep + ' mm/kV creepage';
}
function ductRow(B, y, names, of) {
  const v = B.duct, P = v.R.P, n = v.D.n, L = v.paths.reduce((a, p) => a + p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1], q[2] - p[i][2]), 0), 0);
  const desc = (n > 1 ? 'one enclosure per phase' : 'three phases in one enclosure') + ', Ø' + Math.round(v.D.r * 2000) + ' mm, ' + GAS[P.gas] + (v.posts.length ? ', on ' + v.posts.length + (v.posts.length === 1 ? ' support' : ' supports') : '') + ', to ' + (v.R.item.desig || 'GAB1');
  return { st: of(B.bay.id), group: 'Indoor switchgear', desig: names.bays[B.bay.id], item: 'Gas-insulated busduct outside the building', desc, rating: y.kv + ' kV, Um ' + y.Um + ' kV, ' + P.Ir + ' A', unit: n > 1 ? 'm (3 phases)' : 'm', qty: r1(L) };
}

/* The cables routed along the trenches (cables.js): what each run is for, from where to where, how
   many alike, the length of each (m, null where it has no route) and the trenches it lies in. */
export function cableRuns(S, d) {
  const C = S && S.cables, name = id => (d.items.find(i => i.id === id) || {}).desig || '';
  return ((C && C.list) || []).map(c => {
    const via = [...new Set(c.via.map(name).filter(Boolean))];
    return { kind: KIND_WORD[c.kind] || c.kind, why: c.why, from: c.from ? c.from.name : '', to: c.drawn || !c.to ? '' : c.to.name, drawn: !!c.drawn, ok: !!c.ok,
             route: !c.ok ? 'No trench to run in' : via.length ? 'In ' + via.join(', ') : 'Direct buried', n: c.n, len: c.len != null ? c.len : null };
  });
}

export function scheduleCSV(rows, d, S = null) {
  const st = rows.some(r => r.status);
  const q = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const out = [['Group', 'Tags', 'Item', 'Description', 'Rating', 'Quantity', 'Unit', 'Bays'].concat(st ? ['Status'] : []).join(',')];
  for (const r of rows) out.push([r.group, r.desig, r.item, r.desc, r.rating, r.qty, r.unit, r.bays ? [...new Set(r.bays)].join('; ') : ''].concat(st ? [r.status] : []).map(q).join(','));
  return '﻿' + '# ' + (d.meta.title || 'Substation') + ', equipment schedule, concept stage\n' + out.join('\n') + '\n' + cableCSV(d, S, q) + deviationCSV(d, S, q);
}

// The cable routes, under the schedule in the same file
function cableCSV(d, S, q) {
  const L = cableRuns(S, d);
  if (!L.length) return '';
  const rows = [['Cable', 'For', 'From', 'To', 'Route', 'Quantity', 'Length of each (m)']];
  for (const c of L) rows.push([c.kind, c.why, c.from, c.to || 'as drawn', c.route, c.n, c.len]);
  return '\n# Cables, routed along the trenches\n' + rows.map(r => r.map(q).join(',')).join('\n') + '\n';
}

// The deviations accepted, under the schedule in the same file
function deviationCSV(d, S, q) {
  const L = (S && S.dev && S.dev.list) || [];
  if (!L.length) return '';
  const rows = [['Deviation', 'Finding', 'As found', 'Requirement', 'Reason accepted', 'Accepted by', 'Date']];
  for (const g of L) for (const c of g.found) rows.push([g.no, c.title, c.text, c.ref, g.why, g.by, g.date]);
  return '\n# Deviations accepted\n' + rows.map(r => r.map(q).join(',')).join('\n') + '\n';
}
