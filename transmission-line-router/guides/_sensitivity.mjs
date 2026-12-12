// The figures in the guide's "Worked example" and "What moves it most": the Bunbury Quick Start
// solved on the tool's own engine, then one input moved at a time.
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
  buildCost: 1000, row: 40, bendCost: 100000, clearance: 15, approach: 300, land: {} };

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
console.log('  straight', km(base.straight.length), 'blocked', km(base.straight.blocked));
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
