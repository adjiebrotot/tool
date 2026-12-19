/* The Quick Starts' solar and wind farms, Based on location.
   ---------------------------------------------------------------------------
   Every Quick Start of the Capacity Expansion Planner and the ED/UC Simulator
   that has a solar or wind farm stands it at a real place and runs it on
   NASA POWER's hourly weather there (../re-weather.js). This works out each
   farm's hours from that weather exactly as the tools do in the browser, and
   writes them into the tools' cores between the qs-weather markers, so a
   Quick Start opens at once, with no download, and its pre-solved result
   (presolve.mjs) still matches.

     Planner:   each season's mean day, as dated by the Quick Start's climate
                (CX.locTs, daily variability off), and the capacity factor of
                the weather year.
     Simulator: the horizon's own hours in the weather year, from its default
                start (ED.START) for as many hours as the Quick Start runs.

   The places, their time zones and the weather year are below. Change one,
   run this, then node _ref/presolve.mjs (the Quick Starts are what it solves).

   Run:  node _ref/qs-weather.mjs           fetch, work out and write
         node _ref/qs-weather.mjs --check   fail if the cores do not hold what
                                            the weather gives (fetches again)
*/
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
globalThis.localStorage = globalThis.localStorage || { getItem() { return null; }, setItem() {}, removeItem() {} };
require(join(ROOT, 're-weather.js'));
require(join(ROOT, 'capacity-expansion-planner', 'cx-core.js'));
require(join(ROOT, 'ed-uc-simulator', 'ed-core.js'));
const { REW, CX, ED } = globalThis;
const CHECK = process.argv.includes('--check');
const YEAR = 2025;

// Each place: where it stands, what it is called, its clock, and its farm's figures beyond the defaults.
const PLACES = {
  merredin:    { kind: 'pv',   lat: -31.48, lon: 118.28,  name: 'Merredin, Western Australia',    zone: 'Australia/Perth' },
  badgingarra: { kind: 'wind', lat: -30.38, lon: 115.48,  name: 'Badgingarra, Western Australia', zone: 'Australia/Perth' },
  numurkah:    { kind: 'pv',   lat: -36.09, lon: 145.44,  name: 'Numurkah, Victoria',             zone: 'Australia/Melbourne' },
  macarthur:   { kind: 'wind', lat: -38.03, lon: 142.0,   name: 'Macarthur, Victoria',            zone: 'Australia/Melbourne' },
  maumere:     { kind: 'pv',   lat: -8.62,  lon: 122.21,  name: 'Maumere, Flores',                zone: 'Asia/Makassar' },
  brokenhill:  { kind: 'pv',   lat: -31.95, lon: 141.45,  name: 'Broken Hill, New South Wales',   zone: 'Australia/Broken_Hill' },
  whitelee:    { kind: 'wind', lat: 55.68,  lon: -4.27,   name: 'Whitelee, Scotland',             zone: 'Europe/London' }
};
// Planner: the farms of each Quick Start and the climate that dates its seasons.
const CXQ = [
  ['sum',  ['merredin', 'badgingarra']],
  ['win',  ['numurkah', 'macarthur']],
  ['trop', ['maumere']]
];
// Simulator: the farm of each Quick Start and its hours.
const EDQ = [
  ['solar', 'brokenhill', ED.PRESETS.solar.opts.hours],
  ['areas', 'whitelee', ED.PRESETS.areas.opts.hours]
];

const r4 = v => Math.round(Math.min(1, Math.max(0, v)) * 1e4) / 1e4;
const locOf = k => { const p = PLACES[k]; return REW.read({ lat: p.lat, lon: p.lon, name: p.name, yr: YEAR, zone: p.zone }, p.kind); };
const wx = {};
for (const k of Object.keys(PLACES)) {
  wx[k] = await REW.weather(locOf(k));
  console.log(k.padEnd(12), 'weather', wx[k].n, 'hours');
}

// The planner's farms: { cf, prof } for each place and climate.
const cx = {};
for (const [climate, keys] of CXQ) {
  for (const k of keys) {
    const p = PLACES[k], loc = locOf(k), y = REW.year(wx[k], loc, p.kind), gaps = REW.gaps(wx[k], loc, p.kind);
    if (gaps > y.v.length / 4) throw new Error(k + ': NASA POWER has gaps in ' + gaps + ' hours');
    const mean = REW.mean(y.v);
    cx[k] = { cf: Math.round(Math.min(0.95, Math.max(0.01, mean)) * 1e4) / 1e4,
              prof: { base: 'loc', loc: REW.compact(loc, p.kind), ts: CX.locTs(y.v, YEAR, climate, 0), lb: climate } };
    console.log(k.padEnd(12), climate.padEnd(5), 'capacity factor', (100 * mean).toFixed(1) + '%', gaps ? '(' + gaps + ' hours missing)' : '');
  }
}
// The simulator's farms: { loc, ts } for each Quick Start.
const ed = {};
for (const [qs, k, hours] of EDQ) {
  const p = PLACES[k], loc = locOf(k), start = ED.parseStart(ED.START), d = new Date(ED.startMs(start));
  const L0 = Date.UTC(YEAR, d.getUTCMonth(), d.getUTCDate(), d.getUTCHours());
  const got = REW.local(wx[k], REW.output(wx[k], loc, p.kind), REW.clock(loc), L0, hours);
  if (got.miss > hours / 4) throw new Error(k + ': NASA POWER has no values for ' + got.miss + ' of its hours');
  ed[k] = { loc: REW.compact(loc, p.kind), ts: { at: start, v: got.v.map(r4) } };
  console.log(qs.padEnd(12), k, hours + ' h from ' + start, 'mean', (100 * REW.mean(got.v)).toFixed(1) + '%');
}

const BEGIN = '// qs-weather:begin', END = '// qs-weather:end';
function block(file, name, data) {
  const path = join(ROOT, file), src = readFileSync(path, 'utf8'), a = src.indexOf(BEGIN), b = src.indexOf(END);
  if (a < 0 || b < a) throw new Error(file + ': no ' + BEGIN + ' … ' + END + ' block');
  const lineStart = src.lastIndexOf('\n', a) + 1, pad = src.slice(lineStart, a);
  const body = Object.keys(data).map(k => pad + '  ' + k + ': ' + JSON.stringify(data[k])).join(',\n');
  const text = BEGIN + ' (written by _ref/qs-weather.mjs, NASA POWER ' + YEAR + ')\n' + pad + 'var ' + name + ' = {\n' + body + '\n' + pad + '};\n' + pad;
  const next = src.slice(0, a) + text + src.slice(b);
  if (CHECK) {
    const ok = next === src;
    console.log((ok ? 'PASS ' : 'FAIL ') + file + (ok ? '' : ': its Quick Starts’ weather differs from what NASA POWER gives now (run node _ref/qs-weather.mjs)'));
    return ok;
  }
  writeFileSync(path, next);
  console.log('wrote', file);
  return true;
}
const ok = [block('capacity-expansion-planner/cx-core.js', 'QW', cx), block('ed-uc-simulator/ed-core.js', 'QW', ed)].every(Boolean);
process.exit(ok ? 0 : 1);
