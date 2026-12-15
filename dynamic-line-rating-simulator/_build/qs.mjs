// Bakes the Quick Starts' weather: a year of NASA POWER hourly data at the midpoint of each
// line, so a Quick Start opens without a download. Keep the ends and dates the same as QUICK
// in script.js. Run from the repo root: node dynamic-line-rating-simulator/_build/qs.mjs
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DLR = createRequire(import.meta.url)(join(HERE, '..', 'dlr-core.js'));
const QUICK = {
  bunbury: { start: [-33.35077, 115.70126], finish: [-33.15301, 115.76628] },
  hunter:  { start: [-32.39912, 150.94525], finish: [-32.53131, 151.07635] },
  java:    { start: [-6.86437, 107.35376], finish: [-6.83953, 107.48860] }
};
// A day either side of 2025 in UTC, so the whole year is there on any clock.
const FROM = '20241231', TO = '20260101';
const r2 = v => Math.round(v * 100) / 100;

for (const [key, q] of Object.entries(QUICK)) {
  const m = DLR.midpoint({ lat: q.start[0], lon: q.start[1] }, { lat: q.finish[0], lon: q.finish[1] });
  const lat = m.lat.toFixed(4), lon = m.lon.toFixed(4);
  const url = `https://power.larc.nasa.gov/api/temporal/hourly/point?parameters=T2M,WS10M,WD10M,ALLSKY_SFC_SW_DWN&community=RE&longitude=${lon}&latitude=${lat}&start=${FROM}&end=${TO}&format=JSON&time-standard=UTC`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(key + ': NASA POWER answered ' + res.status);
  const j = await res.json(), p = j.properties.parameter;
  const keys = Object.keys(p.T2M).sort();
  const col = (name, f) => keys.map(k => { const v = p[name][k]; return v == null || v <= -999 ? null : f(v); });
  const t0 = Date.UTC(+keys[0].slice(0, 4), +keys[0].slice(4, 6) - 1, +keys[0].slice(6, 8), +keys[0].slice(8, 10));
  const out = { src: 'NASA POWER hourly, ' + FROM + ' to ' + TO + ' UTC, baked ' + new Date().toISOString().slice(0, 10),
    lat: +lat, lon: +lon, elev: j.geometry.coordinates[2], t0, step: 3600000,
    Ta: col('T2M', r2), V: col('WS10M', r2), dir: col('WD10M', v => Math.round(v * 10) / 10), S: col('ALLSKY_SFC_SW_DWN', r2) };
  writeFileSync(join(HERE, '..', 'qs', key + '.json'), JSON.stringify(out));
  console.log(key, lat, lon, 'elev', out.elev, keys.length, 'hours');
}
