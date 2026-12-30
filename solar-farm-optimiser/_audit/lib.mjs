// What every section of the audit stands on: a tally, the stored sites, and a page to drive.
import { readFileSync, createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as C from '../sf-core.js';
import * as Y from '../sf-layout.js';
import * as L from '../../farm-kit/land.js';
import * as H from '../../farm-kit/heights.js';
import { weatherOf, mapOf } from '../builder/js/stored.js';
export { C, Y, L, H };

export const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '../..');
export const json = f => JSON.parse(readFileSync(join(HERE, f), 'utf8'));

/* ---- The tally ------------------------------------------------------------------------------- */
let pass = 0; const bad = [];
/* One line for each test: its number in the plan, what was held, and the figures. */
export function check(id, what, ok, figures = '') { if (ok) pass++; else bad.push(id); console.log(`${ok ? '  pass' : '✗ FAIL'}  ${id.padEnd(6)} ${what}${figures !== '' ? '  · ' + figures : ''}`); return ok; }
export const near = (id, what, got, want, tol, unit = '', d = 2) => check(id, what, Math.abs(got - want) <= tol, `${got.toFixed(d)}${unit}, expected ${want}${unit} ± ${+tol.toFixed(3)}`);
export const note = t => console.log('        ' + t);
export const within = (a, b, share) => Math.abs(a / b - 1) <= share;
export function done() { console.log(`${bad.length ? '✗ ' + bad.length + ' failed (' + bad.join(', ') + '), ' : ''}${pass} passed`); process.exitCode = bad.length ? 1 : 0; }

/* ---- A stored site, as the worker holds it ------------------------------------------------------ */
export function site(key, over = {}) {
  const q = JSON.parse(readFileSync(join(ROOT, 'solar-farm-optimiser/qs', key + '.json'), 'utf8')), P = L.plane(q.doc.site.lon, q.doc.site.lat);
  const ctx = { Y: C.sunYear(weatherOf(q.wx), { lat: q.lat, lon: q.lon, yr: q.yr, zone: q.zone }), h: H.toPlane(mapOf(q.map), q.source, P, q.doc.rings, 300), memo: new Map(), grounds: new Map() }, job = Y.DEFAULTS();
  Object.assign(job.land, { rings: q.doc.rings, lat: q.lat, grid: q.doc.grid, keep: q.doc.keep.map(k => ({ r: [k.r] })), found: q.found });
  job.D.goal = { kind: 'set', mw: q.set.gridMW, count: 'ac', limit: 0 }; job.D.gridMW = q.set.gridMW; job.D.price.day = q.set.priceDay; job.D.price.eve = q.set.priceEve; job.M.lines = q.doc.lines; Object.assign(job.D, { mount: q.doc.pick.mount, panel: q.doc.pick.panel, inv: q.doc.pick.inv }, over); job.E.dig = !!q.set.dig;
  return { ctx, job, q, P, pick: q.doc.pick };
}
export const figure = (s, o = {}, pick = s.pick, job = s.job) => Y.figure(s.ctx, job, Y.place(s.ctx, job, pick), o);

/* Eight batteries for T-B2, what the panels beside them make in every hour, for each MW of grid, and which hours are evening. */
export const CASES = [[.25, 1, 1.2, 60, 120, true], [1, 4, 1.7, 60, 150, true], [.5, 1, 1.5, 60, 60, true], [1, 4, 1.7, 40, 150, false], [.5, 3, 1.4, 60, 100, true], [.75, 3, 2.0, 80, 60, true], [.5, 2, 1.7, 60, 66, true], [1, 3, 1.9, 70, 35, false]];
export function output(Y, ratio) { const inv = C.INVERTERS.central, x0 = C.lightYear(Y, C.geometry({ mount: 'track', pw: 1 / .24, limit: 60 * C.D2R }), { panel: C.PANELS.one, keep: C.keepBefore(C.LOSSES, inv) }).x, x = new Float32Array(Y.N); for (let i = 0; i < Y.n; i++) x[Y.k[i]] = x0[i] * inv.eff * ratio; return x; }
export const evening = Y => Uint8Array.from({ length: Y.N }, (_, i) => Y.hourOf[i] >= 17 && Y.hourOf[i] < 21 ? 1 : 0);

/* ---- The page ------------------------------------------------------------------------------------ */
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
export async function serve() {
  const s = createServer((req, res) => { let f = join(ROOT, normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '')); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); createReadStream(f).pipe(res); });
  await new Promise(r => s.listen(0, '127.0.0.1', r)); return { url: `http://127.0.0.1:${s.address().port}/solar-farm-optimiser/builder/`, close: () => { s.closeAllConnections(); s.close(); } };
}
let web = null, chrome = null;
/* The builder in a page of its own. Map tiles and ads are kept out; three.js comes from its address. */
export async function open(o = {}) {
  const pw = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default; web = web || serve(); chrome = chrome || pw.chromium.launch(); // kept as promises, so two pages opened together share them
  const ctx = o.ctx || await (await chrome).newContext({ viewport: o.size || { width: 1440, height: 900 }, acceptDownloads: true, serviceWorkers: 'block', timezoneId: 'Australia/Perth' }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load/.test(m.text())) errs.push(m.text()); });
  await p.route(/googlesyndication|googletagmanager|buymeacoffee|doubleclick|google-analytics|tile\.openstreetmap|arcgisonline/, r => r.abort());
  await p.goto((await web).url + (o.hash || ''), { waitUntil: 'load' }); await p.waitForFunction(() => window.SFApp);
  const idle = () => p.waitForFunction(() => { const S = window.SFApp.S; return S.fig && !S.busy && !S.searching; }, null, { timeout: 60000 });
  const settled = async () => { await p.waitForTimeout(350); await idle(); await p.waitForTimeout(250); await idle(); };
  const quick = async k => { await p.evaluate(k => { const c = document.querySelector('#fkStart [data-close]'); if (c) c.click(); return window.SFApp.quick(k); }, k); await settled(); };
  const set = async (id, v) => { await p.evaluate(([id, v]) => { const e = document.getElementById(id); if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]); await settled(); };
  return { p, ctx, errs, idle, settled, quick, set };
}
export async function shut() { if (chrome) await (await chrome).close(); if (web) (await web).close(); }
