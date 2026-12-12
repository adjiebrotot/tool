/* The equipment schedule: what the design holds, counted the way a bill of quantities counts it
   (three-phase sets of bay equipment, single items of plant, lengths and areas of site works). */

import { DEFS } from './library.js';
import { footprint } from './checks.js';

const r1 = v => Math.round(v * 10) / 10;

export function schedule(S, d) {
  const rows = [];   // { group, desig, item, spec, unit, qty }
  const eq = new Map();
  for (const R of Object.values(S.els)) {
    const P = R.P, kv = R.c.kv;
    let spec = kv + ' kV, Um ' + R.c.Um + ' kV';
    if (R.el.type === 'ds') spec += ', ' + ({ cb: 'centre break', db: 'double break', vb: 'vertical break', pg: 'pantograph' }[P.variant]) + (P.es && P.es !== 'none' ? ', with earthing switch' : '');
    if (R.el.type === 'cb') spec += ', ' + (P.variant === 'double' ? 'two breaks per pole' : 'one break per pole');
    if (R.el.type === 'sa') spec += ', ' + P.units + ' unit' + (P.units > 1 ? 's' : '');
    if (R.el.type === 'gantry') spec += ', beam ' + P.beamZ + ' m';
    if (R.P.mat === 'poly') spec += ', composite';
    const key = R.el.type + '|' + spec;
    const e = eq.get(key) || { group: 'Bay equipment', desig: R.el.desig || R.defn.desig, item: R.defn.name, spec, unit: R.el.type === 'gantry' ? 'structure' : 'set of 3', qty: 0, bays: [] };
    e.qty++; e.bays.push(R.bay.name);
    eq.set(key, e);
  }
  rows.push(...[...eq.values()].sort((a, b) => a.item.localeCompare(b.item) || a.spec.localeCompare(b.spec)));
  // Busbars: length of each phase conductor or tube
  for (const yi of S.yards) for (const b of yi.buses) {
    const L = b.u1 - b.u0;
    rows.push({ group: 'Busbars', desig: '', item: b.bus.name + ' (' + yi.yard.name + ')', spec: (b.type === 'tubular' ? 'tubular, Ø' + Math.round(yi.c.tube * 1000) + ' mm' : 'strung conductor, Ø' + Math.round(yi.c.cond * 1000) + ' mm') + ', at ' + b.z + ' m', unit: 'm (3 phases)', qty: r1(3 * L) });
  }
  // Bay conductors
  let cl = 0;
  for (const b of S.bays) for (const c of b.conds) for (let i = 0; i < c.pts.length - 1; i++) cl += Math.hypot(c.pts[i + 1][0] - c.pts[i][0], c.pts[i + 1][1] - c.pts[i][1], c.pts[i + 1][2] - c.pts[i][2]);
  if (cl) rows.push({ group: 'Busbars', desig: '', item: 'Bay connections and droppers', spec: 'flexible conductor, all bays', unit: 'm', qty: r1(cl) });
  // Plant and site items
  const items = new Map();
  for (const R of Object.values(S.items)) {
    const it = R.item, P = R.P;
    if (['road', 'trench', 'fw'].includes(it.type)) continue;
    let spec = '';
    if (it.type === 'tx') spec = P.mva + ' MVA, ' + P.hv + '/' + P.lv + ' kV, ' + P.vector + ', ' + P.cooling + ', ' + Math.round(P.oil).toLocaleString('en') + ' L oil';
    else if (it.type === 'reactor') spec = P.mvar + ' Mvar, ' + P.hv + ' kV, ' + Math.round(P.oil).toLocaleString('en') + ' L oil';
    else if (it.type === 'capbank') spec = P.mvar + ' Mvar';
    else if (it.type === 'bld') spec = P.L + ' × ' + P.W + ' m, ' + P.H + ' m high' + (P.label ? ', ' + P.label : '');
    else if (it.type === 'mast') spec = P.h + ' m, ' + (P.style === 'tubular' ? 'tubular' : 'lattice');
    else if (it.type === 'ner') spec = P.ohm + ' Ω';
    else if (it.type === 'aux') spec = P.kva + ' kVA, ' + P.hv + ' kV';
    else if (it.type === 'kiosk') spec = P.L + ' × ' + P.W + ' × ' + P.H + ' m';
    const key = it.type + '|' + spec;
    const e = items.get(key) || { group: 'Plant and buildings', desig: it.desig || R.defn.desig, item: R.defn.name, spec, unit: 'no.', qty: 0 };
    e.qty++;
    if (e.qty > 1) e.desig = R.defn.desig.replace(/\d+$/, '') + '…';
    items.set(key, e);
  }
  rows.push(...items.values());
  // Site works
  const st = S.site, f = st.fence, fl = 2 * ((f[1][0] - f[0][0]) + (f[2][1] - f[1][1])) - (d.site.gateW || 0);
  rows.push({ group: 'Site works', desig: '', item: 'Land', spec: d.site.W + ' × ' + d.site.D + ' m', unit: 'm²', qty: r1(d.site.W * d.site.D) });
  rows.push({ group: 'Site works', desig: '', item: 'Perimeter fence', spec: d.site.fenceH + ' m high, wire mesh', unit: 'm', qty: r1(Math.max(0, fl)) });
  rows.push({ group: 'Site works', desig: '', item: 'Gate', spec: d.site.gateW + ' m wide', unit: 'no.', qty: d.site.gateW > 0 ? 1 : 0 });
  rows.push({ group: 'Site works', desig: '', item: 'Yard surfacing', spec: 'crushed rock inside the fence', unit: 'm²', qty: r1((f[1][0] - f[0][0]) * (f[2][1] - f[1][1])) });
  let road = 0, trench = 0, wall = 0, bund = 0;
  for (const R of Object.values(S.items)) {
    if (R.item.type === 'road') road += R.P.L * R.P.W;
    if (R.item.type === 'trench') trench += R.P.L;
    if (R.item.type === 'fw') wall += R.P.L * R.P.H;
    if (R.item.type === 'tx' && R.P.fw && R.P.fw !== 'none') wall += (R.P.fw === 'both' ? 2 : 1) * (2 * R.out.bund.bx + 1.2) * R.P.fwH;
    if (R.out.bund) bund += R.out.bund.area * (R.P.bundD || 0.9);
  }
  if (road) rows.push({ group: 'Site works', desig: '', item: 'Roads', spec: 'access and transformer delivery', unit: 'm²', qty: r1(road) });
  if (trench) rows.push({ group: 'Site works', desig: '', item: 'Cable trenches', spec: 'precast, covered', unit: 'm', qty: r1(trench) });
  if (wall) rows.push({ group: 'Site works', desig: '', item: 'Fire walls', spec: 'reinforced concrete', unit: 'm² face', qty: r1(wall) });
  if (bund) rows.push({ group: 'Site works', desig: '', item: 'Oil containment', spec: 'bunds with stone fill', unit: 'm³', qty: r1(bund) });
  return rows;
}

export function scheduleCSV(rows, d) {
  const q = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const out = [['Group', 'Designation', 'Item', 'Specification', 'Unit', 'Quantity'].join(',')];
  for (const r of rows) out.push([r.group, r.desig, r.item, r.spec, r.unit, r.qty].map(q).join(','));
  return '﻿' + '# ' + (d.meta.title || 'Substation') + ', equipment schedule, concept stage\n' + out.join('\n') + '\n';
}
