// Hourly and 5-minute records of one farm, from the open files of the US 2023 Solar Data Prize:
// node own-farms.mjs <folder with the CSV files> <folder for the result> <2107 | 9068 | 9069>
// https://oedi-data-lake.s3.amazonaws.com/?list-type=2&prefix=pvdaq/2023-solar-data-prize/9068_OEDI/ lists them.
import { createReadStream, writeFileSync } from 'node:fs'; import { createInterface } from 'node:readline'; import { join } from 'node:path';
const [from, to, id] = process.argv.slice(2);
const S = { 2107: { m: ['2107_meter_15m_data.csv', h => [h.findIndex(c => /ac_output/.test(c))], 4], p: ['2107_irradiance_data.csv', h => [1], 12] }, 9068: { m: ['9068_ac_power_data.csv', h => [h.findIndex(c => /^meter_ac_power_\(kw\)/.test(c))], 12], p: ['9068_irradiance_data.csv', h => [1, 3], 12] }, 9069: { m: ['9069_meter_data.csv', h => h.map((c, i) => /meter_[12]_ac_power_\(kw\)/.test(c) ? i : -1).filter(i => i > 0), 12], p: ['9069_irradiance_data.csv', h => h.map((c, i) => /poa/.test(c) ? i : -1).filter(i => i > 0), 12] } };
const s = S[id]; if (!s) throw new Error('which farm: 2107, 9068 or 9069');
async function read([f, cols, per], what) {
  const H = new Map(), five = what === 'p' ? new Map() : null; let c = null; for await (const l of createInterface({ input: createReadStream(join(from, f)) })) { if (!c) { c = cols(l.split(',')); continue; } const q = l.split(','), t = Date.parse(q[0].replace(' ', 'T') + 'Z'); let v = c.map(i => q[i] === '' || q[i] === undefined ? NaN : +q[i]).filter(x => Number.isFinite(x)); if (what === 'p') v = v.filter(x => x > -20 && x < 1500); if (!v.length) continue; v.sort((a, b) => a - b); const x = what === 'p' ? Math.max(0, v[v.length >> 1]) : v.reduce((a, b) => Math.abs(b) > Math.abs(a) ? b : a, 0), k = Math.floor(t / 3600000); const r = H.get(k) || [0, 0]; r[0] += x; r[1]++; H.set(k, r); if (five) five.set(Math.floor(t / 300000), x); }
  const o = {}; for (const [k, [a, n]] of H) if (n >= per * .75) o[k] = +(a / n).toFixed(1); return [o, five];
}
const [[m], [p, five]] = await Promise.all([read(s.m, 'm'), read(s.p, 'p')]); writeFileSync(join(to, `farm${id}.json`), JSON.stringify({ m, p })); writeFileSync(join(to, `five${id}.json`), JSON.stringify(Object.fromEntries(five))); console.log(id, Object.keys(m).length, Object.keys(p).length, 'peak', Math.max(...Object.values(m)));
