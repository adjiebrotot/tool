// What make.py works from: the Merredin example's sun and sky, hour by hour, and eight batteries beside its panels.
//   node solar-farm-optimiser/_audit/ref/inputs.mjs <folder>
import { writeFileSync } from 'node:fs';
import { site, CASES, output, evening } from '../lib.mjs';
const dir = process.argv[2], Y = site('merredin').ctx.Y, n = Y.n, col = k => Array.from(Y[k].slice(0, n), v => +v.toFixed(6));
writeFileSync(dir + '/sun.json', JSON.stringify(Object.fromEntries(['e', 'no', 'u', 'i0', 'B', 'D'].map(k => [k, col(k)]))));
writeFileSync(dir + '/battery.json', JSON.stringify({ cls: [...evening(Y)], cases: CASES.map(([P, E, ratio, day, eve, beside]) => ({ P, E, ratio, day, eve, beside, eff: beside ? .87 : .85, x: [...output(Y, ratio)] })) }));
