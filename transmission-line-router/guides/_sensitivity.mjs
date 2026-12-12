// The figures in the guide's "Worked example" and "What moves it most": the Bunbury Quick Start
// solved on the tool's own engine with Slope set to Flat, then one input moved at a time. The
// last block solves over the baked ground, as the Quick Starts load: the figures of the guide's
// demos and of its Slope section.
//   node transmission-line-router/guides/_sensitivity.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const TLR = require(path.join(here, '..', 'tlr-core.js'));
const data = TLR.decode(JSON.parse(fs.readFileSync(path.join(here, '..', 'qs', 'bunbury.json'), 'utf8')));

// The Bunbury Quick Start as it loads (script.js: QUICK.bunbury over DEF).
const BASE = { start: [-33.35077, 115.70126], finish: [-33.15301, 115.76628], buffer: 3000, cell: 0, k: 2,
  buildCost: 1000, row: 40, bendCost: 100000, clearance: 15, approach: 300, land: {}, slope: 'off' };

const solve = (over) => {
  const p = Object.assign({}, BASE, over);
  const o = TLR.route(p, data, {}).out;
  return o.found ? { cost: o.cost, len: o.length, ang: o.angles.count, cell: o.grid.cell, cells: o.grid.N, explored: o.explored,
    grid: o.gridCost, gridLen: o.gridLength, build: o.buildPart, land: o.landPart, bends: o.bendCost, line: o.lineCost,
    straight: o.straight, byType: o.byType, byCost: o.byCost } : { found: false, reason: o.reason };
};

const base = solve({});
const km = (m) => (m / 1000).toFixed(2) + ' km', M = (x) => '$' + (x / 1e6).toFixed(2) + 'M';
console.log('Base', M(base.cost), km(base.len), base.ang, 'angle points;', base.cell + ' m cells', base.cells, 'explored', base.explored);
console.log('  grid path', M(base.grid), km(base.gridLen), '| line', M(base.line), 'bends', M(base.bends), '| build', M(base.build), 'land', M(base.land));
console.log('  straight', km(base.straight.length), 'avoided', km(base.straight.avoided + base.straight.blocked));
console.log('  by type', TLR.LAND.map((t, i) => base.byType[i] > 0 ? `${t.key} ${km(base.byType[i])} ${M(base.byCost[i])}` : '').filter(Boolean).join(' | '));
const T = TLR.landTable({}, 1000, 40);
console.log('  per metre', T.map((t) => `${t.key} ${t.avoid ? 'avoided' : Math.round(t.perM)}`).join(', '));
for (const k of [1, 2, 3]) console.log('  moves k=' + k, TLR.moves(k).length);

const CASES = [
  ['Corridor', 'buffer', 1500, 6000],
  ['Angle resolution', 'k', 1, 3],
  ['Grid cell', 'cell', 15, 25],
  ['Bend cost', 'bendCost', 0, 300000],
  ['Easement width', 'row', 20, 60],
  ['Building cost', 'buildCost', 500, 2000],
  ['Clearance', 'clearance', 0, 60],
  ['Approach zone', 'approach', 100, 1000],
];
for (const [name, key, lo, hi] of CASES) {
  const a = solve({ [key]: lo }), b = solve({ [key]: hi });
  const f = (r) => r.found === false ? 'no route (' + r.reason + ')' : `${M(r.cost)} ${km(r.len)} ${r.ang} pts ${(r.cost / base.cost - 1) * 100 >= 0 ? '+' : ''}${((r.cost / base.cost - 1) * 100).toFixed(1)}%`;
  console.log(name.padEnd(15), String(lo).padStart(7), f(a), '|', String(hi).padStart(7), f(b));
}
for (const [name, land] of [['Forest avoided', { forest: { avoid: true } }], ['Forest factor 4', { forest: { factor: 4 } }], ['Power line factor 1.2', { powerline: { factor: 1.2 } }], ['Residential allowed', { residential: { avoid: false } }]]) {
  const r = solve({ land });
  console.log(name.padEnd(22), r.found === false ? 'no route' : `${M(r.cost)} ${km(r.len)} ${r.ang} pts ${((r.cost / base.cost - 1) * 100).toFixed(1)}% powerline ${km(r.byType[TLR.LAND.findIndex((t) => t.key === 'powerline')])}`);
}

// Over the ground, as the Quick Starts load (Slope from elevation, the default terrain classes,
// 40% at most).
const SLOPE = { slope: 'on', maxSlope: 40 };
const QS = {
  bunbury: BASE,
  hunter: Object.assign({}, BASE, { start: [-32.39912, 150.94525], finish: [-32.53131, 151.07635], buffer: 4000, clearance: 30 }),
  java: Object.assign({}, BASE, { start: [-6.86437, 107.35376], finish: [-6.83953, 107.48860] }),
};
const pl = TLR.LAND.findIndex((t) => t.key === 'powerline');
for (const [k, q] of Object.entries(QS)) {
  const d = TLR.decode(JSON.parse(fs.readFileSync(path.join(here, '..', 'qs', k + '.json'), 'utf8')));
  const dem = TLR.decodeDem(new Uint8Array(fs.readFileSync(path.join(here, '..', 'qs', k + '-dem.bin'))));
  const go = (over) => TLR.route(Object.assign({}, q, over), d, { dem }).out;
  const f = go({}), o = go(SLOPE);
  console.log(k, 'flat', M(f.cost), km(f.length), f.angles.count, 'pts | slope', M(o.cost), km(o.length), o.angles.count, 'pts, slope part', M(o.slopePart),
    'steepest', o.terrain.maxSlope.toFixed(1) + '%', 'straight over 40%', km(o.terrain.steepStraight), 'beside lines', km(o.byType[pl]), 'ground', o.terrain.zmin, 'to', o.terrain.zmax, 'm', 'classes', o.terrain.byClass.map(km).join(' / '));
  if (k === 'bunbury') {
    const a = go(Object.assign({ land: { forest: { avoid: true } } }, SLOPE));
    console.log('  forest avoided over the ground', M(a.cost), km(a.length), ((a.cost / o.cost - 1) * 100).toFixed(1) + '%', 'beside lines', km(a.byType[pl]), 'left', km(o.byType[pl] - a.byType[pl]));
  }
  if (k === 'java') for (const m of [0, 30, 60]) { const r = go(Object.assign({}, SLOPE, { maxSlope: m })); console.log('  max', m, r.found ? M(r.cost) + ' ' + km(r.length) + ' slope ' + M(r.slopePart) + ' steepest ' + r.terrain.maxSlope.toFixed(1) + '%' : 'no route'); }
  if (k === 'java') for (const fct of [1.5, 2.5]) { const r = go(Object.assign({}, SLOPE, { factorMountain: fct })); console.log('  mountainous', fct, M(r.cost), km(r.length), 'slope', M(r.slopePart), 'classes', r.terrain.byClass.map(km).join(' / ')); }
}
