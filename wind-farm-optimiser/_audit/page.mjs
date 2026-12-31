/* The builder driven in Chromium, the way a reader uses it (T-D4 to T-D6, T-D8 to T-D10, T-R4).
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
    { const t = Date.now(); await p.evaluate(() => { const q = WindFarm.d.items.filter(q => q.k === 'wt').pop(); q.x -= 9000; WindFarm.changed(); }); await p.waitForTimeout(300); await settle(p); const cut = await p.evaluate(() => WindFarm.E.R.cutOff); is('T-D5', cut === 1 && Date.now() - t < 4000, `dragged off the land: no road reaches it, known in ${((Date.now() - t) / 1000).toFixed(1)} s`); await p.evaluate(() => { const q = WindFarm.d.items.filter(q => q.k === 'wt').pop(); q.x += 9000; WindFarm.changed(); }); await p.waitForTimeout(300); await settle(p); }
    await change(() => p.keyboard.press('Delete')); a = await figures(p); d = same(a, first, 1e-9); is('T-D5', !d.length, 'deleted: the first figures are back' + (d.length ? ', but not ' + d : ''));
    await p.click('[data-part="battery-yard"]'); s = await spot(p, 639100, 6509000); await change(() => p.mouse.click(s[0], s[1])); await p.keyboard.press('Escape'); a = await figures(p); b = await again(p); d = same(a, b); is('T-D5', a.usd > first.usd && !d.length, `a battery added: ${((a.usd - first.usd) / 1e6).toFixed(1)} US$M more to build${d.length ? ', but not ' + d : ''}`);
    await change(() => p.keyboard.press('Control+z')); a = await figures(p); d = same(a, first, 1e-9); is('T-D5', !d.length, 'undo brings the first figures back' + (d.length ? ', but not ' + d : ''));
    for (let i = 0; i < 5; i++) { await p.keyboard.press('Control+z'); await settle(p); } a = await figures(p); is('T-D5', a.n === 36 && !same(a, first, 1e-9).length, 'undo all the way: 36 turbines, the first figures');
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
  async sheets() { // T-D8 and Y5: the drawings, the report and the 3D view tell what the builder shows; no text over other text
    await Promise.all(['collgar', 'warradarge', 'iea36'].map(async k => {
      const p = await page(); await quick(p, k);
      const r = await p.evaluate(async () => {
        const a = WindFarm, R = a.E.R, d = a.d, M = await import('/wind-farm-optimiser/builder/js/sheets.js'), Y = await import('/wind-farm-optimiser/builder/js/yield.js'), out = { sizes: [], clash: 0, miss: [], n: 0, sheets: 0 };
        const grp = (v, k = 0) => v.toLocaleString('en-US', { minimumFractionDigits: k, maximumFractionDigits: k }), T = d.items.filter(q => q.k === 'wt' && !q.ghost), E = R.earth, had = d.sheet.size, std = d.sheet.std;
        for (const [s, z] of [['iso', 'auto'], ['iso', 'A1'], ['iso', 'A3'], ['ansi', 'auto'], ['ansi', 'A2']]) {
          d.sheet.std = s; d.sheet.size = z; const D = M.drawings(a), all = D.GA.concat(D.CV || []); out.sheets += all.length; out.sizes.push(D.size); out.clash += all.reduce((n, S) => n + S.clashes().length, 0);
          const words = L => { const o = new DOMParser(), t = []; L.forEach(S => o.parseFromString(S.svg(), 'image/svg+xml').querySelectorAll('text').forEach(e => t.push(e.textContent))); return t; }, ga = words(D.GA), cv = words(D.CV || []), want = (L, v, what) => { if (!L.some(t => t === v || t.startsWith(v + ' '))) out.miss.push(what + ' ' + v + ' on ' + D.size); };
          T.forEach(q => { want(ga, q.x.toFixed(1), 'easting'); want(ga, q.y.toFixed(1), 'northing'); }); want(ga, String(T.length), 'turbines'); if (R.roadLen > 1) want(ga, grp(R.roadLen / 1000, 1), 'road'); if (R.cableLen > 1) want(ga, grp(R.cableLen / 1000, 1), 'cable');
          if (E.cut + E.fill > 1) { want(cv, grp(Math.round(E.cut)), 'cut'); want(cv, grp(Math.round(E.fill)), 'fill'); } out.n++;
        }
        d.sheet.size = had; d.sheet.std = std; const x = Y.facts(a), near = (v, w) => Math.abs(v - w) <= 1e-9 * Math.max(1, Math.abs(w));
        out.report = [['energy', x.sold, R.sold], ['wakes', x.wake, R.wake], ['road', x.road, R.roadLen], ['cable', x.cable, R.cableLen], ['cut', x.earth.cut, E.cut], ['fill', x.earth.fill, E.fill], ['turbines', x.n, T.length]].filter(q => !near(q[1], q[2])).map(q => q[0]);
        out.sum = x.turbs.reduce((s, t) => s + t.e, 0) / (R.sold + R.over) - 1; out.dirs = x.dirs.reduce((s, q) => s + q.e, 0) / (R.sold + R.over) - 1; out.hubs = x.turbs.every((t, i) => t.hub === (T[i].H || a.E.R.hub)); return out;
      });
      is('T-D8', !r.clash && !r.miss.length, `${k}: ${r.sheets} sheets on ${[...new Set(r.sizes)].join(', ')} carry every place, length and volume, no text over other text${r.clash ? `, but ${r.clash} clashes` : ''}${r.miss.length ? ', but not ' + r.miss.slice(0, 3).join(', ') : ''}`);
      is('Y5', !r.report.length && Math.abs(r.sum) < 1e-6 && Math.abs(r.dirs) < 1e-3, `${k}: the report’s figures are the builder’s; its turbines add up to them, and its directions to ${(100 * r.dirs).toFixed(3)}%${r.report.length ? ', but not ' + r.report : ''}`);
      for (const [w, ends] of [['plan-pdf', /plan-drawing\.pdf$/], ['earth-dxf', /cut-and-fill-drawing\.dxf$/], ['yield-csv', /energy-yield\.csv$/]]) { const f = p.waitForEvent('download', { timeout: 20000 }).catch(() => null); await p.evaluate(w => { import('/wind-farm-optimiser/builder/js/deliver.js').then(m => m.take(WindFarm, w)); }, w); const g = await f; if (!g || !ends.test(g.suggestedFilename())) is('R3', false, `${k}: ${w} gave ${g ? g.suggestedFilename() : 'no file'}`); await p.waitForTimeout(150); await p.evaluate(() => { const x = document.querySelector('.dl-note-overlay.is-open .dl-note-close'); if (x) x.click(); }); }
      is('A', !p.errs.length, `${k}: no error on the page` + (p.errs.length ? ': ' + p.errs[0] : '')); await p.context().close();
    }));
  },
  async links() { // T-D10 in part: a saved file and a link bring everything back
    const p = await page(); await quick(p, 'collgar'); await p.evaluate(() => { WindFarm.d.money.price = 55; const q = WindFarm.d.items.find(q => q.k === 'wt'); q.lock = true; q.H = 150; delete q.auto; WindFarm.changed(); }); await settle(p); const a = await figures(p), snap = await p.evaluate(() => JSON.stringify(WindFarm.snapshot()));
    const q = await page(); await q.evaluate(s => WindFarm.open(JSON.parse(s)), snap); await settle(q); let b = await figures(q); is('R5', !same(a, b, 1e-6).length, `a saved design opens to the same figures, ${snap.length} characters`);
    const link = await p.evaluate(() => SharedShare.shareLink ? SharedShare.shareLink(document.querySelector('[data-share="tool"]')) : ''); if (link) { const hash = link.slice(link.indexOf('#')), r = await page({ q: '', hash }); await settle(r); b = await figures(r); is('R5', !same(a, b, 1e-6).length, `a Share link of ${link.length} characters opens to the same figures`); } else is('R5', false, 'no Share link');
    // The Share link of 30 December 2026, as it was copied then: frozen, so a change to the tool has to go on reading it
    const old = JSON.parse(readFileSync(join(ROOT, '_ref/share-links.json'), 'utf8')).find(k => k.page === '/wind-farm-optimiser/builder/'), r2 = await page({ q: '', hash: '#open=wfShare&s=' + old.s }); await settle(r2); const o = await r2.evaluate(() => { const d = WindFarm.d, q = d.items.find(q => q.lock); return [d.src, d.items.filter(q => q.k === 'wt').length, d.money.price, d.battery.mode, q && q.H]; }); is('R5', JSON.stringify(o) === '["collgar",36,55,"set",150]', `the first Share link still opens on its design: ${o.join(', ')}`);
  },
  async most() { // T-F: the most MW that pays: one turbine more would not
    const p = await page(); await quick(p, 'collgar'); await p.evaluate(() => { const d = WindFarm.d; d.goal.kind = 'most'; d.goal.limit = 0; d.items = d.items.filter(q => q.k !== 'wt'); WindFarm.changed(); }); await p.waitForTimeout(500);
    await p.click('.fk-tb .btn-primary:has-text("Optimise"), header .btn-primary:has-text("Optimise"), .btn-primary:has-text("Optimise")'); await p.waitForSelector('#resultDlg', { timeout: 170000 });
    const r = await p.evaluate(() => { const f = WindFarm.found, n = f.kept[0].n, up = f.sizes.filter(q => q.n > n).sort((a, b) => a.n - b.n)[0]; return { n, npc: f.kept[0].npc, up }; }); is('F1', r.npc <= 0 && r.up.n === r.n + 1 && r.up.npc > 0 && !p.errs.length, `${r.n} turbines at US$${(r.npc / 1e6).toFixed(1)}M are the most that pay; ${r.up.n} come to US$${(r.up.npc / 1e6).toFixed(1)}M`);
  },
  async files() { // R4: the layout written as KML and as GeoJSON opens again as the same land, homes, grid connection and turbines
    const p = await page(); await quick(p, 'collgar');
    const put = () => p.evaluate(() => { const W = WindFarm, d = W.d, ll = q => W.proj.inv(q[0], q[1]).map(v => +v.toFixed(5)); return { rings: d.rings.map(r => r.map(ll)), hub: ll([d.hub.x, d.hub.y]), items: d.items.filter(q => /^(wt|home)$/.test(q.k)).map(q => [q.k, ...ll([q.x, q.y])]).sort() }; }), was = await put();
    const near = (a, b) => { const A = JSON.stringify(a).match(/-?[\d.]+/g) || [], C = JSON.stringify(b).match(/-?[\d.]+/g) || []; return A.length === C.length && A.every((v, i) => Math.abs(v - C[i]) < 2.1e-5); };
    for (const k of ['kml', 'geojson']) {
      const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(k => WindFarm.take(k), k)]), text = readFileSync(await dl.path());
      const q = await page(), [fc] = await Promise.all([q.waitForEvent('filechooser'), q.evaluate(() => { WindFarm.act('import'); })]); await fc.setFiles({ name: 'layout.' + k, mimeType: 'text/plain', buffer: text }); await q.waitForFunction(() => WindFarm.d.rings.length);
      const now = await q.evaluate(() => { const W = WindFarm, d = W.d, ll = q => W.proj.inv(q[0], q[1]).map(v => +v.toFixed(5)); return { rings: d.rings.map(r => r.map(ll)), hub: ll([d.hub.x, d.hub.y]), items: d.items.map(q => [q.k, ...(q.x == null ? [0, 0] : ll([q.x, q.y]))]).sort() }; });
      is('R4', near(was, now) && !q.errs.length, `${k}, ${Math.round(text.length / 1000)} kB, opens as the same boundary, grid connection and ${now.items.length} homes and turbines` + (q.errs[0] ? ': ' + q.errs[0] : ''));
    }
  },
  async compare() { // the kept layouts are looked at in turn on the plan, and the one kept stays
    const p = await page(); await quick(p, 'collgar'); await p.evaluate(() => WindFarm.windows.results()); await p.click('#resultDlg [data-w="compare"]'); const n = await p.locator('#wfHint [data-lay]').count(), seen = [];
    for (let i = 0; i < n; i++) { await p.click(`#wfHint [data-lay="${i}"]`); await settle(p); seen.push(await p.evaluate(i => { const k = WindFarm.found.kept[i]; return [Math.abs(WindFarm.E.R.sold / k.sold - 1), !!document.querySelector('.needs-run')]; }, i)); }
    await p.click('#wfHint [data-h="kept"]'); is('F9', n > 1 && seen.every(q => q[0] < 0.002 && !q[1]) && !p.errs.length, `${n} layouts shown in turn, each with the energy its row says (${seen.map(q => (q[0] * 100).toFixed(2) + '%').join(', ')} off)`);
  },
  async widths() { // on a small laptop, a tablet and a desktop nothing over the drawing lies on anything else
    await Promise.all([[800, 1024], [1100, 1180], [1181, 1300, 1440]].map(async list => { const p = await page({ vp: { width: list[0], height: 760 } }); await quick(p, 'collgar');
      for (const w of list) { await p.setViewportSize({ width: w, height: 760 }); const on = [];
        for (const v of ['map', 'plan', 'earth', 'section', '3d']) { await p.evaluate(v => WindFarm.show(v), v); await p.waitForTimeout(400); on.push(...await p.evaluate(v => {
          const R = e => e.getBoundingClientRect(), up = e => R(e).width > 0 && getComputedStyle(e).visibility !== 'hidden', hit = (a, b) => !a.contains(b) && !b.contains(a) && R(a).left < R(b).right - 1 && R(b).left < R(a).right - 1 && R(a).top < R(b).bottom - 1 && R(b).top < R(a).bottom - 1, name = e => (e.id || e.closest('[id]').id) + ' ' + e.textContent.trim().slice(0, 12);
          const pairs = L => L.flatMap((a, i) => L.slice(i + 1).filter(b => hit(a, b)).map(b => `${v}: ${name(a)} on ${name(b)}`)), bar = document.getElementById('wfViewbar');
          return [...pairs([...bar.querySelectorAll('.fk-opt > *, .seg-group')].filter(up)), ...pairs([...document.querySelectorAll('.fk-tile, .fk-pal, .fk-side, .fk-viewbar, .fk-toolbar')].filter(up)), ...(bar.scrollWidth > bar.clientWidth + 1 ? [v + ': the bar runs over'] : [])]; }, v)); }
        is('W1', !on.length && !p.errs.length, `${w} px wide: the bar and the cards clear of each other in five views${on.length ? ', but ' + on.slice(0, 3).join('; ') : ''}`); } }));
  },
  async keys() { // every Quick Start opens on stored files, nothing asked from outside
    for (const k of ['collgar', 'warradarge', 'iea36']) { const p = await page(), out = []; p.on('request', r => { if (!r.url().startsWith(HOST) && !/^(data|blob):/.test(r.url()) && /power|overpass|mapterhorn|elevation/.test(r.url())) out.push(r.url()); }); const t = Date.now(); await quick(p, k); const f = await figures(p); is('R6', f.n > 30 && !out.length && !p.errs.length, `${k}: ${f.n} turbines in ${Date.now() - t} ms, nothing fetched from outside${p.errs.length ? ', but ' + p.errs[0] : ''}`); if (k !== 'warradarge') { const red = await p.evaluate(() => WindFarm.checks.filter(c => c.kind === 'bad').map(c => c.title + ': ' + c.text)); is('T-D7', !red.length, `${k}: what the search found breaks no limit${red.length ? ', but ' + red : ''}`); } await p.context().close(); }
  },
};
// The two that measure time run after the others, one by one, so that nothing else slows them
const ask = process.argv.slice(2), list = Object.keys(S).filter(k => !ask.length || ask.includes(k)), timed = ['hand', 'speed', 'most'], go = k => S[k]().catch(e => is(k, false, 'stopped: ' + e.message.split('\n')[0]));
await Promise.all(list.filter(k => !timed.includes(k)).map(go)); for (const k of list.filter(k => timed.includes(k))) await go(k);
await B.close(); srv.close(); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
