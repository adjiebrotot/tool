/* A design in an address, in a browser: the Share link and the AI link of the Export menu, and the
   links a chatbot writes (builder/js/agent.js). Needs Playwright, and the site served
   (python3 -m http.server 8765 from the repository's root, or PORT).

     node substation-designer/_audit/links.mjs [menu] [chat] [keys]

     menu    both links open the same design on the same view, a reload keeps it, and Undo gives back
             the design they were opened over; a traced picture stays out
     chat    Quick Builder options, a Quick Start changed, plots, whole and partial json; a figure out of
             range or a word that is no choice is told, and a refusal keeps the page as it was
     keys    every template, the ready designs, edited ones and random ones written as a link's keys and
             laid out again from them are the same design (40 seconds) */

import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = (() => { try { return require('playwright'); } catch (_) { return require('/opt/node22/lib/node_modules/playwright'); } })();

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const URL0 = `http://127.0.0.1:${process.env.PORT || 8765}/substation-designer/builder/`;
let n = 0, bad = 0;
const ok = (what, yes, got) => { n++; if (!yes) { bad++; console.log('FAIL ' + what + (got === undefined ? '' : ': ' + JSON.stringify(got).slice(0, 600))); } };

async function open(hash = '') {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage();
  p.on('pageerror', e => ok('no error on the page', false, e.message));
  await p.route(/^https:/, r => r.abort());
  await p.goto(URL0 + hash);
  await p.waitForFunction(() => window.SDB && window.__SDB_AGENT);
  if (/^#load/.test(hash)) await p.waitForFunction(() => document.documentElement.dataset.agentLoad === 'done', null, { timeout: 60000 });
  return p;
}
const closed = p => p.evaluate(() => !document.querySelector('.sdb-overlay:not([hidden])'));
const doc = p => p.evaluate(() => JSON.stringify(SDB.d));

const T = {
  async menu() {
    const p = await open(); ok('a plain visit asks how to start', !await closed(p));
    await p.click('.sdb-tpl:nth-child(2)'); await p.waitForFunction(() => SDB.d.yards.length);
    await p.evaluate(() => { SDB.commit('An edit', d => { d.site.rho = 60; d.yards[0].bays[0].name = 'Line to Cawang'; }); SDB.openView('sld'); });
    let toasts = '';
    const copy = async k => { await p.evaluate(() => navigator.clipboard.writeText('')); await p.click('#sdbExport'); await p.click(`#sdbExportMenu [data-link="${k}"]`); let l = ''; for (let i = 0; i < 60 && !l; i++) { await p.waitForTimeout(250); l = await p.evaluate(() => navigator.clipboard.readText()); } await p.waitForTimeout(100); toasts += ' ' + await p.evaluate(() => [...document.querySelectorAll('.sdb-toast-msg')].map(e => e.textContent).join(' ')); return l.slice(l.indexOf('#')); };
    const share = await copy('share'), ai = await copy('ai'), d0 = await doc(p);
    ok('a Share link is short', share.length < 6000, share.length); ok('an AI link is read by its keys', /^#load&v=1&/.test(ai) && /view=sld/.test(ai), ai.slice(0, 200)); ok('both are said to be copied', /Link copied/.test(toasts) && /AI link copied/.test(toasts), toasts);
    await p.evaluate(() => { SDB.d.under = { key: 'p1', px: [10, 10], data: 'x' }; }); await copy('share'); ok('a traced picture stays out, and that is said', /without the traced picture/.test(toasts), toasts); await p.evaluate(() => { delete SDB.d.under; });
    for (const [what, l, v] of [['the Share link', share, 'sld'], ['the AI link', ai, 'sld'], ['the AI link on the section', ai.replace('view=sld', 'view=section'), 'sec']]) {
      const q = await open(l); await q.waitForFunction(() => SDB.d.yards.length, null, { timeout: 30000 }); await q.waitForTimeout(900);
      const r = await q.evaluate(() => [SDB.view, location.hash]); ok(what + ' opens the same design', await doc(q) === d0 && r[0] === v && r[1] === '' && await closed(q), r);
      await q.reload(); await q.waitForFunction(() => window.SDB && SDB.d.yards.length); ok(what + ': a reload keeps it', await doc(q) === d0); await q.context().close();
    }
    await p.waitForTimeout(900); const all = () => p.evaluate(() => JSON.stringify([SDB.d, SDB.view, SDB.qb, SDB.from])), was = await all();
    await p.goto('about:blank'); await p.goto(URL0 + '#load&v=1&kv=150&lv=20&lvMode=indoor&site.rho=999&why.kv=As%20you%20said'); await p.waitForFunction(() => document.documentElement.dataset.agentLoad === 'done');
    ok('a link opens over the kept design', await p.evaluate(() => SDB.d.yards[0].kv === 150 && SDB.d.site.rho === 999)); await p.click('.agent-undo'); await p.waitForTimeout(500); ok('and its Undo gives that design back', await all() === was);
    await p.context().close();
  },
  async chat() {
    const state = p => p.evaluate(() => { const r = SharedAgent.report, K = l => l.map(q => q.key || q); return { y: SDB.d.yards.map(y => [y.kv, y.scheme, y.clr.basis].join(' ')), tx: SDB.d.items.filter(i => i.type === 'tx').length, d: SDB.d, view: SDB.view, qb: SDB.qb, on: K(r.applied), no: K(r.unknown), held: K(r.clamped), err: r.errors.map(e => String(e.message || e)), qs: r.qs }; });
    const go = async (what, l, f) => { const p = await open('#load&v=1&' + l); await p.waitForTimeout(300); const s = await state(p); let r = false; try { r = f(s); } catch (_) { /* told as it is below */ } ok(what, r === true && await closed(p), r === true ? 'the start dialog is open' : [s.y, s.tx, s.view, s.on, s.no, s.held, s.err, s.qs]); await p.context().close(); };
    await Promise.all([
      ['options, sides, a style and the title block', 'title=Riverside&kv=132&lv=22&scheme=dbb&circuits=hv:ohl:n:2,hv:cable:e,lv:cable:s:6&txs=2&mva=40&site.rho=250&draw=pln&meta.client=Grid&basis=au', s => s.y[0] === '132 dbb au' && s.tx === 2 && s.d.meta.title === 'Riverside' && s.d.meta.client === 'Grid' && s.d.site.rho === 250 && s.d.draw.lang === 'id' && !s.err.length && !s.no.length],
      ['a Quick Start laid out again with three transformers', 'qs=ren132&txs=3&mva=70&view=sld', s => s.tx === 3 && s.view === 'sld' && s.qs.ok && !s.err.length],
      ['a figure out of range is held, a word that is no choice told', 'scheme=mesh&mva=1&zzNo=1&site.zz=1&meta.date=soon', s => s.y[0].startsWith('132 sbb') && s.qb.mva === 5 && s.held.includes('mva') && s.no.includes('zzNo') && s.err.length >= 3],
      ['what cannot be laid out says why, and keeps the form as asked', 'scheme=ring&lines=9&txs=2&site.rho=30', s => !s.y.length && s.err.some(e => /No feasible layout/.test(e)) && s.qb.scheme === 'ring' && s.qb.lines === 9],
      ['a plot of a given size, turned, in 3D', 'W=160&D=130&turn=90&kv=66&lv=11&view=3d', s => s.d.site.W === 160 && s.d.site.D === 130 && s.view === '3d' && !s.err.length],
      ['a plot by its corners', 'plot=-6.2000,106.8000;-6.2000,106.8018;-6.2015,106.8020;-6.2016,106.8001&plot.access=1&plot.name=Cawang&kv=150&lv=20&circuits=hv:ohl:n:2,lv:cable:e:4&hvMode=indoor', s => s.d.site.land.length === 4 && Math.abs(s.d.site.geo.lat + 6.2) < 0.01 && s.d.meta.site === 'Cawang' && !s.err.length],
      ['part of a design in json over a Quick Start', 'qs=dist66&json=' + encodeURIComponent(JSON.stringify({ site: { Rs: 20 }, meta: { client: 'ACME' } })), s => s.y[0].startsWith('66') && s.d.site.Rs === 20 && s.d.meta.client === 'ACME' && !s.err.length],
    ].map(a => go(...a)));
  },
  async keys() {
    await Promise.all([0, 1, 2, 3].map(async lane => {
      const p = await open(), r = await p.evaluate(async lane => {
        const G = await import('./js/generator.js'), A = window.__SDB_AGENT, CC = await import('./js/ui/circuits.js'), out = { n: 0, bad: [], json: [] };
        const check = (tag, from) => {
          out.n++; const k = A.keysOf(SDB.d, from), w = A.same(SDB.d); if (k.json) { out.json.push(tag); if (A.same(A.lay(SDB.d, [], null, JSON.parse(k.json)).d) !== w) out.bad.push(tag); return; }
          const { qs, ...K } = k, R = A.lay(SDB.d, Object.entries(K), qs ? G.TEMPLATES.find(z => z.id === qs).o : null); if (A.same(R.d) !== w || Object.keys(R.fails).length || R.held.length) out.bad.push([tag, k, R.fails, R.held]);
        };
        if (lane === 0) for (const t of G.TEMPLATES) { SDB.load(G.generate(t.o), 't', { from: t.o }); check(t.id, SDB.from); }
        if (lane === 1) {
          const ready = await (await fetch('templates.json')).json();
          for (const t of G.TEMPLATES.slice(0, 3)) { const d = ready[t.id].design; SDB.load({ ...d, meta: { ...d.meta, title: t.o.title } }, 't', { from: t.o }); check('ready ' + t.id, SDB.from); SDB.commit('x', d => { d.site.rho = 77; d.meta.client = 'A & B=\u00fc'; d.draw.dims = false; d.draw.sheet = 'A0'; d.draw.dec = ','; d.draw.pal = 'mono'; d.site.ewLink = true; delete d.site.ew; d.nb = 'ask'; for (const y of d.yards) y.clr.basis = 'au'; d.site.If = 12; d.site.mesh = 4; }); check('edited ' + t.id, SDB.from); }
          SDB.commit('x', d => { d.yards[0].bays[0].name = 'Moved'; }); check('a renamed bay', SDB.from); if (out.json.join() !== 'a renamed bay') out.bad.push(['only a renamed bay needs the whole design', out.json]);
        }
        if (lane > 1) {
          let seed = lane * 97; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = l => l[Math.floor(rnd() * l.length)], t0 = performance.now();
          while (performance.now() - t0 < 30000) {
            const o = { ...G.QB_DEFAULTS, title: 'T' + out.n, kv: pick([66, 110, 132, 150, 220]), lv: pick([11, 20, 33]), scheme: pick(['sbb', 'sbbs', 'dbb', 'mtb', 'bh', 'dbrk']), txs: pick([1, 2, 3]), mva: pick([30, 60, 100]), spares: pick([0, 1]), lvMode: pick(['indoor', 'none']), busType: pick(['strung', 'tubular']), masts: rnd() < 0.5, hvConn: pick(['bush', 'cable']) };
            if (rnd() < 0.7) { const L = []; for (let i = 0; i < 1 + rnd() * 5; i++) L.push({ v: 'hv', type: pick(['ohl', 'cable']), side: pick(['n', 'e', 's', 'w']) }); for (let i = 0; i < rnd() * 5; i++) L.push({ v: 'lv', type: 'cable', side: pick(['n', 'e', 's', 'w']) }); o.circuits = G.spreadCircuits(L); }
            else { o.lines = pick([1, 2, 4]); o.lineFrom = pick(['auto', 'n', 'e']); o.lineOut = pick(['same', 'both', 'opposite']); }
            if (lane === 3 && rnd() < 0.6) { o.siteMode = 'fixed'; if (rnd() < 0.5) { o.W = 320; o.D = 290; if (rnd() < 0.4) o.turn = pick([0, 90, 180]); } else { const s = 0.0016; o.plot = { ll: [[-6.2, 106.8], [-6.2 + s * 0.1, 106.8 + 2 * s], [-6.2 + 2 * s, 106.8 + 2.1 * s], [-6.2 + 1.9 * s, 106.8]].map(q => q.map(v => +v.toFixed(7))), access: pick([-1, 0, 2]), name: pick(['', 'Cawang']) }; if (o.circuits) o.circuits = CC.circuitsOnto(o, G.sidesOf(o)); } }
            const d = G.generate(JSON.parse(JSON.stringify(o))); if (!d) continue; SDB.load(d, 't', { qb: o, from: o }); check('random', SDB.from);
          }
          if (out.json.length) out.bad.push(['a design just built needs no json', out.json.length]);
        }
        return out;
      }, lane);
      ok(`${r.n} designs come back from their keys`, r.n > 1 && !r.bad.length, r.bad.slice(0, 2)); await p.context().close();
    }));
  },
};
const want = process.argv.slice(2).filter(a => T[a]);
await Promise.all((want.length ? want : Object.keys(T)).map(k => T[k]().catch(e => ok(k + ' ran to the end', false, e.message))));
await browser.close();
console.log(bad ? `${bad} of ${n} failed` : `${n} checks passed`); process.exit(bad ? 1 : 0);
