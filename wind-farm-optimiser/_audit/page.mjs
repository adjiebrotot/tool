/* The builder driven in Chromium, the way a reader uses it (T-D4 to T-D6, T-D9, T-D10, T-R4).
     node wind-farm-optimiser/_audit/page.mjs                  every section, side by side
     node wind-farm-optimiser/_audit/page.mjs hand lock        only these
   Nothing outside this machine is asked for: the Quick Starts run on their stored files. */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const srv = createServer((q, r) => { let f = join(ROOT, decodeURIComponent(q.url.split(/[?#]/)[0])); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!f.startsWith(ROOT) || !existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); }).listen(0);
const HOST = `http://localhost:${srv.address().port}`, URL_ = HOST + '/wind-farm-optimiser/builder/';
let bad = 0; const is = (id, ok, text) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${id.padEnd(6)} ${text}`); };
const B = await chromium.launch();
async function page(o = {}) {
  const c = await B.newContext({ viewport: o.vp || { width: 1440, height: 900 }, hasTouch: !!o.touch, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage(); p.errs = []; p.setDefaultTimeout(15000); p.on('pageerror', e => p.errs.push(e.message)); await p.route(u => !/^(http:\/\/localhost|data:|blob:)/.test(u.href), r => r.abort());
  await p.goto(URL_ + (o.q == null ? '?demo' : o.q) + (o.hash || '')); await p.waitForFunction(() => window.WindFarm && WindFarm.started); return p;
}
const quick = async (p, k) => { await p.evaluate(k => WindFarm.openQuick(k, true), k); await settle(p); }, settle = async p => { await p.waitForTimeout(60); await p.waitForFunction(() => WindFarm.E.R && !WindFarm.E.busy && !WindFarm.E.due); };
const figures = p => p.evaluate(() => { const R = WindFarm.E.R; return { n: R.n, sold: R.sold, wake: R.wake, npc: R.npc, usd: R.usd, road: R.roadLen, cable: R.cableLen, cut: R.earth.cut, fill: R.earth.fill }; });
// The same design worked out from nothing, on the page's own thread and with no store of earlier results
const again = p => p.evaluate(() => { const R = WFPlan.design(WFPlan.ready({ ...WindFarm.E.J }), WindFarm.E.D, {}); return { n: R.n, sold: R.sold, wake: R.wake, npc: R.npc, usd: R.usd, road: R.roadLen, cable: R.cableLen, cut: R.earth.cut, fill: R.earth.fill }; });
const same = (a, b, q = 0.001) => Object.keys(a).filter(k => Math.abs(a[k] - b[k]) > q * Math.max(1e-6, Math.abs(b[k])));
const spot = (p, x, y) => p.evaluate(([x, y]) => { const M = WindFarm.map, r = document.getElementById('wfStage').getBoundingClientRect(); return [M.sx(x) + r.left, M.sy(y) + r.top]; }, [x, y]);

const S = {
  async hand() { // T-D5 and B5: one turbine and one battery added, moved and deleted
    const p = await page(); await quick(p, 'collgar'); const first = await figures(p), took = [];
    const change = async f => { const t = Date.now(); await f(); await p.waitForFunction(() => WindFarm.E.busy || WindFarm.E.due, null, { timeout: 2000 }).catch(() => {}); await settle(p); took.push(Date.now() - t - 60); };
    await p.click('[data-part="wind-turbine"]'); let s = await spot(p, 640700, 6507100); await change(() => p.mouse.click(s[0], s[1])); await p.keyboard.press('Escape');
    let a = await figures(p), b = await again(p), d = same(a, b); is('T-D5', a.n === 37 && !d.length, `a turbine added: 37, ${(a.sold / 1000).toFixed(1)} GWh, all as a full recalculation${d.length ? ', but not ' + d : ''}`);
    s = await spot(p, 640700, 6507100); await change(async () => { await p.mouse.move(s[0], s[1]); await p.mouse.down(); await p.mouse.move(s[0] + 20, s[1] + 25, { steps: 6 }); await p.mouse.up(); });
    a = await figures(p); b = await again(p); d = same(a, b); const at = await p.evaluate(() => { const q = WindFarm.d.items.filter(q => q.k === 'wt').pop(); return [q.x, q.y]; }); is('T-D5', Math.abs(at[0] - 640700) > 100 && !d.length, `moved ${Math.round(Math.hypot(at[0] - 640700, at[1] - 6507100))} m: the same again${d.length ? ', but not ' + d : ''}`);
    await change(() => p.keyboard.press('Delete')); a = await figures(p); d = same(a, first, 1e-9); is('T-D5', !d.length, 'deleted: the first figures are back' + (d.length ? ', but not ' + d : ''));
    await p.click('[data-part="battery-yard"]'); s = await spot(p, 639100, 6509000); await change(() => p.mouse.click(s[0], s[1])); await p.keyboard.press('Escape'); a = await figures(p); b = await again(p); d = same(a, b); is('T-D5', a.usd > first.usd && !d.length, `a battery added: ${((a.usd - first.usd) / 1e6).toFixed(1)} US$M more to build${d.length ? ', but not ' + d : ''}`);
    await change(() => p.keyboard.press('Control+z')); a = await figures(p); d = same(a, first, 1e-9); is('T-D5', !d.length, 'undo brings the first figures back' + (d.length ? ', but not ' + d : ''));
    await p.keyboard.press('Control+z'); await settle(p); await p.keyboard.press('Control+z'); await settle(p); await p.keyboard.press('Control+z'); await settle(p); a = await figures(p); is('T-D5', a.n === 36 && !same(a, first, 1e-9).length, 'undo all the way: 36 turbines, the first figures');
    is('B5', Math.max(...took) < 1000, `figures followed each change in ${took.join(', ')} ms`); is('A', !p.errs.length, 'no error on the page' + (p.errs.length ? ': ' + p.errs[0] : ''));
  },
  async lock() { // T-D6 and B6: locked turbines stay
    const p = await page(); await quick(p, 'collgar'); const was = await p.evaluate(() => { const T = WindFarm.d.items.filter(q => q.k === 'wt'), L = [T[3], T[17], T[30]]; L.forEach((q, i) => { q.lock = true; delete q.auto; q.x += [60, -80, 40][i]; }); WindFarm.changed(); return L.map(q => [q.id, q.x, q.y]); });
    await settle(p); await p.evaluate(() => WindFarm.windows.optimise().then(() => {})); await settle(p); const now = await p.evaluate(L => L.map(q => { const o = WindFarm.item(q[0]); return o ? [o.id, o.x, o.y] : null; }), was), f = await figures(p);
    is('T-D6', JSON.stringify(now) === JSON.stringify(was) && f.n === 36, `three locked turbines are where they were, among ${f.n}`); is('A', !p.errs.length, 'no error on the page' + (p.errs.length ? ': ' + p.errs[0] : ''));
  },
  async speed() { // T-D9 and P1
    const p = await page(); await quick(p, 'collgar');
    const run = (opt, all) => p.evaluate(async ([opt, all]) => { const a = WindFarm; a.d.hubs.opt = opt; a.d.tech.all = all; const t = performance.now(), r = await a.E.optimise(() => {}, all ? { choose: a.E.types().map((t, i) => i) } : {}).done; return { ms: performance.now() - t, n: r.best.n, npc: r.best.npc, id: r.types[0].id }; }, [opt, all]);
    const one = await run(false, false); is('T-D9', one.ms < 7000, `one type, one height: ${(one.ms / 1000).toFixed(1)} s on ${await p.evaluate(() => navigator.hardwareConcurrency)} threads of this machine (P1 asks 5 s of a laptop)`);
    const all = await run(true, true); is('T-D9', all.ms < 40000, `every type and height: ${(all.ms / 1000).toFixed(1)} s, under 40; best is ${all.n} × ${all.id}, ${(all.npc / 1e6).toFixed(1)} US$M`);
    // Stop keeps the best found so far
    const st = await p.evaluate(async () => { const l = WindFarm.E.optimise(() => {}, { choose: WindFarm.E.types().map((t, i) => i) }), t = performance.now(); setTimeout(() => l.stop(), 6000); const r = await l.done; return { ms: performance.now() - t, n: r.best && r.best.n, stopped: r.stopped }; }); is('P1', st.stopped && st.n > 0 && st.ms < 10000, `Stop after 6 s came back after ${(st.ms / 1000).toFixed(1)} s with ${st.n} turbines`);
    is('A', !p.errs.length, 'no error on the page' + (p.errs.length ? ': ' + p.errs[0] : ''));
  },
  async hills() { // T-R4: Sidrap, on hills by the sea, with the open record alone
    const p = await page(); await p.evaluate(() => WindFarm.openQuick('collgar', true)); await settle(p);
    const r = await p.evaluate(() => { const a = WindFarm, W = a.data.S.wide; a.d.wind.v = null; for (let i = 0; i < W.z.length; i++) { const x = i % W.nx, y = Math.floor(i / W.nx); W.z[i] = x < 21 ? 0 : 200 + 400 * Math.abs(Math.sin(x / 3) * Math.cos(y / 4)); } a.data.S.wide = { ...W }; a.changed(); return new Promise(ok => setTimeout(() => ok({ mode: a.energyMode(), why: a.data.rough().why, left: document.getElementById('wfLeft').innerText, checks: [...document.querySelectorAll('.fk-chk')].map(e => e.innerText).join('|') }), 900)); });
    await p.click('#wfSide [data-tab="checks"]'); const c = await p.locator('#wfSideBody').innerText();
    is('T-R4', r.mode === 'none' && !/GWh/.test(r.left) && /open wind record fails here/.test(c), `hills and coast found (${r.why}); no energy is shown, and the check says why`);
  },
  async rough() { // T-D4: no typed speed, no P90 anywhere
    const p = await page(); await quick(p, 'warradarge'); const t = await p.evaluate(() => { WindFarm.show('plan'); return document.body.innerText; }); is('T-D4', !/P90|P75/.test(t) && /Rough/.test(t), 'Warradarge without a typed speed: a rough range and no P90 on the page');
  },
  async links() { // T-D10 in part: a saved file and a link bring everything back
    const p = await page(); await quick(p, 'collgar'); await p.evaluate(() => { WindFarm.d.money.price = 55; const q = WindFarm.d.items.find(q => q.k === 'wt'); q.lock = true; q.H = 150; delete q.auto; WindFarm.changed(); }); await settle(p); const a = await figures(p), snap = await p.evaluate(() => JSON.stringify(WindFarm.snapshot()));
    const q = await page(); await q.evaluate(s => WindFarm.open(JSON.parse(s)), snap); await settle(q); let b = await figures(q); is('R5', !same(a, b, 1e-6).length, `a saved design opens to the same figures, ${snap.length} characters`);
    const link = await p.evaluate(() => SharedShare.shareLink ? SharedShare.shareLink(document.querySelector('[data-share="tool"]')) : ''); if (link) { const hash = link.slice(link.indexOf('#')), r = await page({ q: '', hash }); await settle(r); b = await figures(r); is('R5', !same(a, b, 1e-6).length, `a Share link of ${link.length} characters opens to the same figures`); } else is('R5', false, 'no Share link');
  },
  async keys() { // every Quick Start opens on stored files, nothing asked from outside
    for (const k of ['collgar', 'warradarge', 'iea36']) { const p = await page(), out = []; p.on('request', r => { if (!r.url().startsWith(HOST) && !/^(data|blob):/.test(r.url()) && /power|overpass|mapterhorn|elevation/.test(r.url())) out.push(r.url()); }); const t = Date.now(); await quick(p, k); const f = await figures(p); is('R6', f.n > 30 && !out.length && !p.errs.length, `${k}: ${f.n} turbines in ${Date.now() - t} ms, nothing fetched from outside${p.errs.length ? ', but ' + p.errs[0] : ''}`); await p.context().close(); }
  },
};
const ask = process.argv.slice(2), list = Object.keys(S).filter(k => !ask.length || ask.includes(k)), alone = list.includes('speed');
await Promise.all(list.filter(k => k !== 'speed').map(k => S[k]().catch(e => is(k, false, 'stopped: ' + e.message.split('\n')[0])))); if (alone) await S.speed().catch(e => is('speed', false, 'stopped: ' + e.message.split('\n')[0]));
await B.close(); srv.close(); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
