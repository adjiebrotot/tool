/* turbines.json: the turbine records the tool chooses from, made from NREL's open reference
   turbines. Run with the folder of a copy of https://github.com/NREL/turbine-models :
     node wind-farm-optimiser/_build/turbines.mjs <copy>/turbine_models/data/Onshore
   Of the four, only the 6 MW one prints its thrust. The others take the shape of that curve,
   laid against their own wind speed at full power, and say so in their record. */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = process.argv[2], out = join(dirname(fileURLToPath(import.meta.url)), '..', 'turbines.json');
if (!src) { console.error('Give the folder of NREL\'s Onshore curves.'); process.exit(1); }
const read = f => {
  const [head, ...rows] = readFileSync(join(src, f + '.csv'), 'utf8').trim().split(/\r?\n/).map(l => l.split(','));
  const at = n => head.findIndex(h => h.startsWith(n));
  const c = { v: at('Wind Speed'), p: at('Power'), t: at('Ct') };
  return rows.map(r => ({ v: +r[c.v], p: +r[c.p], ct: c.t >= 0 && r[c.t] !== '' ? +r[c.t] : null })).filter(r => r.v >= 3 && r.v <= 25);
};
const LIST = [
  ['nrel-3.3-148', '3.3 MW, 148 m rotor', '2023NREL_Bespoke_3.3MW_148', 3.3, 148, 2023],
  ['nrel-4-150', '4 MW, 150 m rotor', '2020ATB_NREL_Reference_4MW_150', 4, 150, 2020],
  ['nrel-5.5-175', '5.5 MW, 175 m rotor', '2020ATB_NREL_Reference_5.5MW_175', 5.5, 175, 2020],
  ['nrel-6-170', '6 MW, 170 m rotor', '2023NREL_Bespoke_6MW_170', 6, 170, 2023]
];
const rated = rows => rows.find(r => r.p >= 0.98 * Math.max(...rows.map(q => q.p))).v;
const six = read('2023NREL_Bespoke_6MW_170'), vr6 = rated(six);
const ctOf = x => { let i = 0; while (i < six.length - 2 && six[i + 1].v < x) i++; const a = six[i], b = six[i + 1]; return a.ct + (b.ct - a.ct) * Math.min(1, Math.max(0, (x - a.v) / (b.v - a.v))); };
const turbines = LIST.map(([id, name, file, mw, rotor, year]) => {
  const rows = read(file), vr = rated(rows), own = rows.some(r => r.ct != null);
  // A curve that prints 0 kW at the speed it stops at gives power up to there
  if (rows.at(-1).p === 0) rows.at(-1).p = rows.at(-2).p;
  return { id, name, mw, rotor, year, v: rows.map(r => r.v), kw: rows.map(r => r.p), ct: rows.map(r => +(own ? r.ct : ctOf(r.v * vr6 / vr)).toFixed(3)),
    thrust: own ? 'printed' : 'nrel-6-170', maker: 'NREL reference turbine', url: 'https://github.com/NREL/turbine-models/blob/main/turbine_models/data/Onshore/' + file + '.csv' };
});
writeFileSync(out, JSON.stringify({ read: '2026-12-30', source: 'NREL, turbine-models (open reference turbines, BSD 3-Clause)', url: 'https://github.com/NREL/turbine-models', turbines }).replace(/\{"id"/g, '\n{"id"') + '\n');
console.log(turbines.map(t => t.id + ' ' + t.v.length + ' speeds, thrust ' + t.thrust).join('\n'));
