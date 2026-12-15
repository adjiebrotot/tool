// Audit of the Dynamic Line Rating Simulator.
//   node dynamic-line-rating-simulator/_audit/run.mjs [section ...]
// Sections:
//   engine   dlr-core.js against pypacity's own answers and hand maths (engine.mjs)
//   replay   the page's Quick Starts against a replay in Node from the baked weather: every
//            hour's rating, the static rating, the hours below it, the firm rating
//   load     a constant load: the hottest hour, the hours over the maximum, steady and transient
//   csv      the CSV reader: NASA POWER's own file, semicolons with decimal commas, offsets,
//            wall times put on the line's clock with its daylight saving
//   zone     Auto's time zone: the zone map's answer at the Quick Starts and a few other lines
//   gate     the Run gate: a change marks the button and dims the results until it is pressed
//   charts   the View: full range as each day's highest value, a typical day by season
// The page is served from the repository on a free port; nothing is fetched from NASA.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const TOOL = join(HERE, '..');
const ROOT = join(TOOL, '..');
const require = createRequire(import.meta.url);
const DLR = require(join(TOOL, 'dlr-core.js'));
let pass = 0, fail = 0;
const check = (name, ok, info) => { ok ? pass++ : fail++; console.log(`${ok ? '  PASS' : '✗ FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
const only = process.argv.slice(2);
const run = (s) => !only.length || only.includes(s);

if (run('engine')) {
  console.log('\n── engine ──');
  const r = spawnSync(process.execPath, [join(HERE, 'engine.mjs')], { encoding: 'utf8' });
  const m = /(\d+) passed, (\d+) failed/.exec(r.stdout || '');
  check('engine.mjs: dlr-core.js agrees with pypacity', r.status === 0 && m && m[2] === '0', m ? m[0] : (r.stderr || '').slice(0, 200));
}

const pageSections = ['replay', 'load', 'csv', 'zone', 'gate', 'charts'];
if (pageSections.some(run)) {
  let chromium;
  try { chromium = require('playwright').chromium; } catch (e) { chromium = require('/opt/node22/lib/node_modules/playwright').chromium; }
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
  const server = createServer((req, res) => {
    const rel = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
    let file = join(ROOT, rel);
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise(r => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/dynamic-line-rating-simulator/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('dlr-tour-v1-seen', '1'); localStorage.setItem('abt:ctrl:/dynamic-line-rating-simulator/', '1'); } catch (e) {} });
  // Nothing leaves the machine: NASA, the map tiles and the ads are cut off.
  await ctx.route('**', r => { const u = r.request().url(); return u.startsWith('http://localhost') || /cdn\.jsdelivr|unpkg|cdnjs/.test(u) ? r.continue() : r.abort(); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForFunction(() => window.DLRApp && DLRApp.result && !DLRApp.running, null, { timeout: 30000 });
  const settle = () => page.waitForFunction(() => !DLRApp.running && !DLRApp.stale, null, { timeout: 30000 });
  const preset = async (k) => { await page.click(`.quick-start-btn[data-preset="${k}"]`); await settle(); };
  const set = (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]);
  // What the page computed, in plain numbers.
  const state = () => page.evaluate(() => {
    const r = DLRApp.result, m = {};
    Object.keys(r.m).forEach(k => { const o = r.m[k]; m[k] = { dyn: Array.from(o.dyn), stat: o.stat, below: o.below, p5: o.p5, temp: o.temp ? Array.from(o.temp) : null, over: o.over, hot: o.hot }; });
    const p = r.p;
    return { m, n: r.n, t: r.hours.map(h => h.t), elev: r.elev, p: { lat: p.mid.lat, lon: p.mid.lon, lineDeg: p.lineDeg, bundle: p.bundle, Tmax: p.Tmax, alpha: p.alpha, eps: p.eps, cond: p.cond.id, t0: p.t0, t1: p.t1, load: p.load, loadMode: p.loadMode, thermal: p.thermal, stat: p.stat, methods: p.methods } };
  });
  // The replay: the baked file, the dates, the engine's study, the bundle.
  const replay = (key, st) => {
    const d = JSON.parse(readFileSync(join(TOOL, 'qs', key + '.json'), 'utf8'));
    const hours = [];
    for (let i = 0; i < d.Ta.length; i++) { const t = d.t0 + i * d.step; if (t >= st.p.t0 && t <= st.p.t1 && d.Ta[i] != null && d.V[i] != null) hours.push({ t, Ta: d.Ta[i], V: d.V[i], dir: d.dir[i], S: d.S[i] }); }
    const p = st.p;
    const s = { cond: DLR.conductor(p.cond), Tmax: p.Tmax, alpha: p.alpha, eps: p.eps, lat: p.lat, lon: p.lon, lineDeg: p.lineDeg, elev: d.elev, windFactor: 1,
                solar: 'measured', atmosphere: 'clear', Ns: 1, albedo: 0.1, methods: p.methods, load: p.loadMode === 'constant' ? p.load / p.bundle : null, thermal: p.thermal, dt: 60, stat: p.stat };
    return { hours, s, st: DLR.study(hours, s), elev: d.elev };
  };

  if (run('replay')) {
    for (const k of ['bunbury', 'hunter', 'java']) {
      console.log(`\n── replay: ${k} ──`);
      await preset(k);
      const st = await state(), rp = replay(k, st);
      check(`${k}: the page rates every hour of 2025 on the line's clock`, st.n === 8760 && rp.hours.length === 8760 && st.t[0] === rp.hours[0].t, st.n + ' hours');
      check(`${k}: the air is thinned for NASA POWER's ground height`, Math.abs(st.elev - rp.elev) < 1e-9, st.elev + ' m');
      for (const m of st.p.methods) {
        const x = rp.st.methods[m], b = st.p.bundle;
        let worst = 0;
        for (let i = 0; i < st.n; i++) worst = Math.max(worst, Math.abs(st.m[m].dyn[i] - x.rating[i] * b));
        check(`${k} ${m}: every hour's rating, bundle ${b}`, worst < 1e-6, 'worst gap ' + worst.toExponential(1) + ' A');
        // The static rating, rebuilt from the heat balance directly.
        const c = DLR.conductor(st.p.cond), sw = { Ta: st.p.stat.Ta, V: st.p.stat.V, angle: st.p.stat.angle, elev: rp.elev, eps: st.p.eps, qs: st.p.alpha * st.p.stat.S * c.D / 1000 };
        const sr = DLR.rating(m, c, sw, st.p.Tmax);
        const hand = Math.sqrt((sr.qc + sr.qr - sr.qs) / DLR.resistance(c, st.p.Tmax)) * b;
        check(`${k} ${m}: static rating ${st.m[m].stat.toFixed(0)} A = √((qc + qr − qs) ÷ R) × ${b}`, Math.abs(st.m[m].stat - hand) < 1e-6);
        const below = x.rating.reduce((a, v) => a + (v * b < st.m[m].stat ? 1 : 0), 0);
        check(`${k} ${m}: hours below static`, below === st.m[m].below, below + ' hours');
        const sorted = Array.from(x.rating).map(v => v * b).sort((a, c2) => a - c2), pos = 0.05 * (sorted.length - 1), lo = Math.floor(pos);
        const p5 = sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (pos - lo);
        check(`${k} ${m}: firm rating is the 5th percentile`, Math.abs(p5 - st.m[m].p5) < 1e-6, p5.toFixed(1) + ' A');
      }
      const kpi = await page.evaluate(() => [document.getElementById('mStatic').textContent, document.getElementById('mFirm').textContent]);
      const main = st.m[st.p.methods[0]];
      check(`${k}: the cards show the static and firm ratings`, kpi[0] === Math.round(main.stat).toLocaleString('en') + ' A' && kpi[1] === Math.round(main.p5).toLocaleString('en') + ' A', kpi.join(', '));
    }
  }

  if (run('load')) {
    console.log('\n── load ──');
    await preset('hunter');
    let st = await state();
    const rp = replay('hunter', st);
    for (const m of st.p.methods) {
      const T = rp.st.methods[m].temp;
      let worst = 0; for (let i = 0; i < st.n; i++) worst = Math.max(worst, Math.abs(T[i] - st.m[m].temp[i]));
      check(`hunter ${m}: transient temperature every hour`, worst < 1e-9, 'worst ' + worst.toExponential(1) + ' °C');
      const over = T.reduce((a, v) => a + (v > st.p.Tmax + 0.05 ? 1 : 0), 0);
      check(`hunter ${m}: hours over ${st.p.Tmax} °C`, over === st.m[m].over, over + ' h');
    }
    // A conductor carrying its own rating sits at its maximum, hour by hour, in steady state.
    await set('thermal', 'steady'); await page.click('#runBtn'); await settle();
    st = await state();
    const rp2 = replay('hunter', st);
    let worst = 0;
    for (let i = 0; i < st.n; i += 97) {
      const h = rp2.hours[i], w = DLR.heatInputs('ieee', h, rp2.s);
      const I = st.m.ieee.dyn[i] / st.p.bundle;
      if (I > 0) worst = Math.max(worst, Math.abs(DLR.temperature('ieee', DLR.conductor('DRAKE'), w, I) - st.p.Tmax));
    }
    check('carrying its own rating, the conductor sits at its maximum (steady)', worst < 0.01, 'worst ' + worst.toFixed(4) + ' °C');
    // Transient never overshoots the steady state of a constant hour: its hottest hour is no hotter.
    const hotS = st.m.ieee.hot;
    await set('thermal', 'transient'); await page.click('#runBtn'); await settle();
    const hotT = (await state()).m.ieee.hot;
    check('transient smooths the peak: hottest hour no hotter than steady state', hotT <= hotS + 1e-6, hotT.toFixed(2) + ' vs ' + hotS.toFixed(2) + ' °C');
  }

  if (run('csv')) {
    console.log('\n── csv ──');
    // A file read, then put on a clock (an IANA zone or a fixed offset in hours) at the line's longitude.
    const parse = (text, clk, lon) => page.evaluate(([t, z, lon]) => {
      const c = DLRApp.parseCsv(t, 'x.csv');
      if (c.error) return { error: c.error };
      const k = typeof z === 'string' ? DLRApp.clock(z) : DLRApp.clock(null, z);
      return { rows: DLRApp.csvHours(c, k, lon || 0), has: c.has, bad: c.bad, w: c.rows.map(r => r.w) };
    }, [text, clk, lon]);
    const nasa = '-BEGIN HEADER-\nNASA/POWER Source Native Resolution Hourly Data\nDates (month/day/year): 01/01/2025 through 01/01/2025 in UTC\n-END HEADER-\nYEAR,MO,DY,HR,T2M,WS10M,WD10M,ALLSKY_SFC_SW_DWN\n2025,1,1,0,21.5,3.2,200.0,-999\n2025,1,1,1,21.0,3.0,210.0,150.5\n';
    let c = await parse(nasa, 8, 115);
    check("NASA POWER's own CSV: UTC hours, -999 read as no value", !c.error && c.rows.length === 2 && c.rows[0].t === Date.UTC(2025, 0, 1, 0) && c.rows[0].S === null && c.rows[1].S === 150.5 && c.rows[1].dir === 210, JSON.stringify(c.rows && c.rows[0]));
    c = await parse('Date Time;Air temp (C);Wind speed (m/s);Current (A)\n15/01/2025 13:00;21,5;3,25;612\n15/01/2025 14:00;22,0;3,5;640\n', 1);
    check('semicolons, decimal commas and DD/MM/YYYY on the chosen clock', !c.error && c.rows.length === 2 && c.rows[0].t === Date.UTC(2025, 0, 15, 12) && c.rows[0].Ta === 21.5 && c.rows[0].V === 3.25 && c.rows[0].I === 612 && c.has.I, c.error || JSON.stringify(c.rows[0]));
    c = await parse('timestamp,air_temp_c,wind_speed_ms\n2025-01-15T13:00+08:00,30,2\n2025-01-15T05:00Z,30,2\n2025-01-15 14:00,31,1\n', 10);
    check('an offset in the time wins over the chosen clock', !c.error && c.rows.length === 2 && c.bad === 1 && c.rows[0].t === Date.UTC(2025, 0, 15, 4) && c.rows[1].t === Date.UTC(2025, 0, 15, 5), c.error || c.rows.map(r => new Date(r.t).toISOString()).join(' '));
    // Wall times on Sydney's clock: 11 hours ahead in January (daylight saving), 10 in July.
    c = await parse('time,air_temp_c,wind_speed_ms\n2025-01-15 13:00,30,2\n2025-07-15 13:00,12,2\n', 'Australia/Sydney');
    check("wall times take the zone's daylight saving: 13:00 is 02:00 UTC in January, 03:00 in July", !c.error && c.rows[0].t === Date.UTC(2025, 0, 15, 2) && c.rows[1].t === Date.UTC(2025, 6, 15, 3), c.error || c.rows.map(r => new Date(r.t).toISOString()).join(' '));
    // NASA POWER's file in local solar time: the longitude's hour, whatever the clock.
    c = await parse(nasa.replace('in UTC', 'in LST'), 'Australia/Sydney', 151);
    check("NASA POWER's file in local solar time: the longitude's hour (151° is UTC+10)", !c.error && c.rows[0].t === Date.UTC(2024, 11, 31, 14) && c.w[0] === 2, c.error || new Date(c.rows[0].t).toISOString());
    c = await parse('time,wind_speed_ms\n2025-01-15 13:00,2\n', 0);
    check('a file without a temperature is refused, with the reason', !!c.error && /temperature/.test(c.error), c.error);
    // A file with a current column rates and offers its current as the load.
    await page.evaluate(() => { const s = document.getElementById('source'); s.value = 'csv'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.evaluate(() => DLRApp.takeCsv('time,air_temp_c,wind_speed_ms,wind_dir_deg,solar_wm2,current_a\n2025-02-01 00:00,25,2,0,0,800\n2025-02-01 01:00,25,2,0,0,900\n2025-02-01 02:00,25,0.5,0,0,1000\n', 'three.csv'));
    await set('loadMode', 'file');
    await page.click('#runBtn'); await settle();
    const st = await state();
    check("the file's current becomes the load, shared by the bundle", st.n === 3 && st.p.loadMode === 'file' && !!st.m.ieee.temp, st.p.loadMode);
    await set('source', 'nasa');
  }

  if (run('zone')) {
    console.log('\n── zone ──');
    // The map's answer at each Quick Start's midpoint matches the zone the Quick Start carries.
    for (const [k, z] of [['bunbury', 'Australia/Perth'], ['hunter', 'Australia/Sydney'], ['java', 'Asia/Jakarta']]) {
      await preset(k);
      const got = await page.evaluate(() => { const p = DLRApp.params(); return DLRApp.zoneOf(p.mid.lat, p.mid.lon).then(z => [z, p.clock.label]); });
      check(`${k}: the zone map puts the midpoint in ${z}, the Quick Start's own`, got[0] === z && got[1] === z, got.join(', '));
    }
    for (const [lat, lon, z] of [[40.42, -3.70, 'Europe/Madrid'], [28.61, 77.21, 'Asia/Kolkata'], [41.88, -87.63, 'America/Chicago'], [-36.85, 174.76, 'Pacific/Auckland'], [43.8, 87.6, 'Asia/Urumqi']]) {
      const got = await page.evaluate(([a, b]) => DLRApp.zoneOf(a, b), [lat, lon]);
      check(`${lat}, ${lon} is in ${z}`, got === z, got);
    }
    const sea = await page.evaluate(() => DLRApp.zoneOf(-40, -120));
    check('out at sea there is no zone, and the clock is the longitude\'s hour', sea === '', JSON.stringify(sea));
    // Hunter's year starts at midnight on 1 January in Sydney, 13:00 UTC the day before, and its
    // chart and hourly file say so.
    await preset('hunter');
    const h = await page.evaluate(() => ({ t0: DLRApp.result.hours[0].t, n: DLRApp.result.n, opt: document.querySelector('#tz option').textContent, x: Chart.getChart('ratingCanvas').options.scales.x.title.text }));
    check("Hunter Valley: the year runs from 1 January 00:00 in Sydney (UTC+11), 8,760 hours", h.t0 === Date.UTC(2024, 11, 31, 13) && h.n === 8760, new Date(h.t0).toISOString() + ', ' + h.n);
    check('Auto names the zone, and the chart its clock', h.opt === 'Auto (Australia/Sydney)' && /Australia\/Sydney/.test(h.x), h.opt + ' | ' + h.x);
  }

  if (run('gate')) {
    console.log('\n── gate ──');
    await preset('bunbury');
    const before = await page.evaluate(() => ({ needs: document.getElementById('runBtn').classList.contains('needs-run'), stale: document.body.classList.contains('is-stale') }));
    check('fresh results: the button is plain and the results bright', !before.needs && !before.stale);
    await set('tmax', '90');
    const after = await page.evaluate(() => ({ needs: document.getElementById('runBtn').classList.contains('needs-run'), stale: document.body.classList.contains('is-stale'), Tmax: DLRApp.result.p.Tmax }));
    check('a change marks the button and dims the results, which keep their old figures', after.needs && after.stale && after.Tmax === 75, JSON.stringify(after));
    await page.click('#runBtn'); await settle();
    check('pressed, the line is rated at the new maximum', (await state()).p.Tmax === 90);
  }

  if (run('charts')) {
    console.log('\n── charts ──');
    await preset('hunter');
    const st = await state();
    // The replay of both views from the page's own hourly figures, on the line's clock: Sydney's,
    // read from Node's own zone data (UTC+11 in summer, UTC+10 in winter).
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
    const parts = t => Object.fromEntries(fmt.formatToParts(new Date(t)).map(p => [p.type, +p.value]));
    const day = t => { const p = parts(t); return Date.UTC(p.year, p.month - 1, p.day) / 86400000; }, mon = t => parts(t).month, hr = t => parts(t).hour % 24;
    const dyn = st.m.ieee.dyn, daily = new Map();
    st.t.forEach((t, i) => { const d = day(t); daily.set(d, Math.max(daily.has(d) ? daily.get(d) : -Infinity, dyn[i])); });
    const full = await page.evaluate(() => Chart.getChart('ratingCanvas').data.datasets[0].data.map(p => [p.x, p.y]));
    let worst = 0; full.forEach(([x, y]) => { worst = Math.max(worst, Math.abs(y - Math.round(daily.get(x) * 10) / 10)); });
    check('full range: one point a day, its highest rating', full.length === daily.size && full.length === 365 && worst < 1e-9, full.length + ' days, worst ' + worst);
    const opts = await page.evaluate(() => [...document.querySelectorAll('#viewSelect option')].map(o => o.value));
    check('outside the tropics, south: full range and the four seasons', JSON.stringify(opts) === JSON.stringify(['full', 'spring', 'summer', 'autumn', 'winter']), opts.join(' '));
    await page.selectOption('#viewSelect', 'summer');
    const typ = await page.evaluate(() => ({ r: Chart.getChart('ratingCanvas').data.datasets[0].data.map(p => [p.x, p.y]), t: Chart.getChart('tempCanvas').data.datasets[0].data.map(p => [p.x, p.y]), title: Chart.getChart('ratingCanvas').options.scales.x.title.text }));
    const sum = new Array(24).fill(0), cnt = new Array(24).fill(0), sumT = new Array(24).fill(0);
    st.t.forEach((t, i) => { if ([12, 1, 2].includes(mon(t))) { sum[hr(t)] += dyn[i]; sumT[hr(t)] += st.m.ieee.temp[i]; cnt[hr(t)]++; } });
    worst = 0; typ.r.forEach(([x, y]) => { worst = Math.max(worst, Math.abs(y - Math.round(sum[x] / cnt[x] * 10) / 10)); });
    let worstT = 0; typ.t.forEach(([x, y]) => { worstT = Math.max(worstT, Math.abs(y - Math.round(sumT[x] / cnt[x] * 10) / 10)); });
    check('typical summer day (Dec to Feb, south): each hour\'s mean rating and temperature', typ.r.length === 24 && cnt[0] === 90 && worst < 1e-9 && worstT < 1e-9, cnt[0] + ' days, worst ' + worst + ' A, ' + worstT + ' °C');
    check('the axis says what it shows', /^Hour of the day/.test(typ.title), typ.title);
    await preset('java');
    const jopts = await page.evaluate(() => [...document.querySelectorAll('#viewSelect option')].map(o => o.value + ':' + o.textContent));
    check('in the tropics, south: a dry season May to Oct and a wet one Nov to Apr', jopts.length === 3 && /dry.*May to Oct/.test(jopts[1]) && /wet.*Nov to Apr/.test(jopts[2]), jopts.join(' | '));
    check('a view the new line has no season for falls back to the full range', await page.evaluate(() => document.getElementById('viewSelect').value) === 'full');
  }

  check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await browser.close();
  server.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
