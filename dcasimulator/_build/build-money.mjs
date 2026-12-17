// Builds money-data.json: the monthly exchange rates and consumer prices the
// DCA simulators fall back on when their live sources cannot be reached (and
// nothing was kept from an earlier visit). money.js reads it only then.
//
//   node dcasimulator/_build/build-money.mjs
//
// Exchange rates: Frankfurter (api.frankfurter.dev/v2, the ECB and other
// central banks), each month's average, units per US dollar, from 1990.
// Consumer prices: the IMF's CPI dataset (api.imf.org, SDMX 3.0), and
// Eurostat's HICP for the euro area, read and joined into one monthly run per
// country exactly as money.js reads them live (its own code does it here).
// Run it now and then; the page says which month the bundled figures reach.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const HERE = dirname(fileURLToPath(import.meta.url));
const TOOL = join(HERE, '..');
const FROM = '1990-01-01';

// money.js itself, in a bare window, for its tables and its CPI reading.
const store = {};
const sandbox = {
  fetch, AbortController, setTimeout, clearTimeout, console, Date, Math, JSON, Promise,
  location: { hash: '' },
  localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } },
  document: { currentScript: { src: 'file://' + join(TOOL, 'money.js') }, querySelector: () => null },
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(readFileSync(join(TOOL, 'money.js'), 'utf8'), sandbox);
const M = sandbox.DcaMoney;

async function json(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(120000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) {
      if (i >= tries) throw new Error(url + ': ' + e.message);
      await new Promise(res => setTimeout(res, 2000 * i));
    }
  }
}

// Every currency a base can be, or a ticker quoted in.
const codes = [...new Set(M.BASES.map(b => b[0]).concat(['TWD', 'ARS', 'CLP', 'SAR', 'QAR', 'KWD', 'EGP']))]
  .filter(c => c !== 'USD');
const today = new Date().toISOString().slice(0, 10);
const months = [];
for (let y = +FROM.slice(0, 4), m = 0; ; m++) {
  const d = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  if (d > today.slice(0, 7)) break;
  months.push(d);
}
const rates = Object.fromEntries(codes.map(c => [c, new Array(months.length).fill(0)]));
for (let y = +FROM.slice(0, 4); y <= +today.slice(0, 4); y += 5) {
  const to = Math.min(y + 4, +today.slice(0, 4)) + '-12-31';
  const rows = await json(`https://api.frankfurter.dev/v2/rates?from=${y}-01-01&to=${to > today ? today : to}&base=USD&quotes=${codes.join(',')}&group=month`);
  for (const r of rows) {
    const i = months.indexOf(String(r.date).slice(0, 7));
    if (i >= 0 && rates[r.quote] && r.rate > 0) rates[r.quote][i] = +(+r.rate).toPrecision(6);
  }
  process.stdout.write(`fx ${y} `);
}
console.log();

const cpi = {};
for (const [area] of M.AREAS) {
  try {
    await M.ensureCpi(area);
    const s = M.cpiSeries(area);
    if (!s || s.src === 'bundled') throw new Error('no live series');
    // From 1990 (or the first month there is) to the last published one.
    const skip = Math.max(0, (+FROM.slice(0, 4) - +s.s.slice(0, 4)) * 12 - (+s.s.slice(5, 7) - 1));
    const first = new Date(Date.UTC(+s.s.slice(0, 4), +s.s.slice(5, 7) - 1 + skip, 1)).toISOString().slice(0, 7);
    cpi[area] = { s: first, v: s.v.slice(skip).map(v => +v.toPrecision(6)), last: s.last, src: s.src };
    process.stdout.write(area + ' ');
  } catch (e) {
    console.warn('\n' + area + ': ' + e.message);
  }
}
console.log();

const out = {
  made: today,
  fx: { from: FROM.slice(0, 7), base: 'USD', src: 'Frankfurter (ECB and other central banks), monthly averages', rates },
  cpi,
};
writeFileSync(join(TOOL, 'money-data.json'), JSON.stringify(out) + '\n');
console.log('wrote money-data.json', JSON.stringify(out).length, 'bytes');
