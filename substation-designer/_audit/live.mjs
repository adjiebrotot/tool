/* The page through a run of edits and views, in a browser. Needs Playwright, and the site served
   (python3 -m http.server 8765 from the repository's root, or PORT).

     node substation-designer/_audit/live.mjs [template ...]

     drawing    what is on the page after each step (put right piece by piece, ui/patch.js) is the
                drawing sheet.js writes for the design as it stands, element by element
     findings   what the worker finds (asideworker.js) is what the checks find here, with the
                same deviations and the same count on the tab
     previews   the verdict on a part held over the plan (app.js lookFor) is in within a moment, and a
                drop there makes what it said */

import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = (() => { try { return require('playwright'); } catch (_) { return require('/opt/node22/lib/node_modules/playwright'); } })();

const only = process.argv.slice(2), browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
let bad = 0;
for (const id of only.length ? only : ['zone132', 'bh400', 'gis150']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(/^https:/, r => r.abort());
  await page.goto(`http://127.0.0.1:${process.env.PORT || 8765}/substation-designer/builder/`);
  await page.waitForFunction(() => window.SDB && SDB.S);
  const { n, out } = await page.evaluate(async id => {
    const at = f => import('./js/' + f), G = await at('generator.js'), D = await at('sheet.js'), L = await at('layout.js'), R = await at('rules.js'), C = await at('checks.js'), F = await at('findings.js');
    const out = [], $ = s => document.querySelector(s), host = $('#sdbStage'), nap = t => new Promise(r => setTimeout(r, t)), json = JSON.stringify;
    let n = 0;
    // The drawing without what the page adds to it: handles, ports, previews, what is lit
    const bare = el => {
      const c = el.cloneNode(true);
      for (const q of c.querySelectorAll('.sd-ports,.sd-grips,.sd-handles')) q.remove();
      for (const q of c.querySelectorAll('.sd-overlay')) q.innerHTML = '';
      for (const q of c.querySelectorAll('[class]')) { q.classList.remove('is-sel', 'is-err', 'is-hov', 'is-offer'); if (!q.getAttribute('class')) q.removeAttribute('class'); }
      c.removeAttribute('viewBox'); c.removeAttribute('preserveAspectRatio');
      return c.outerHTML;
    };
    const drawn = what => {
      n++;
      const v = SDB.view === 'sec' ? SDB.sec : SDB.view, box = document.createElement('div');
      box.innerHTML = D.draw(SDB.S, SDB.d, v, { secBay: SDB.sec, rs: !!SDB.rs && v !== 'sld' }).svg;
      const a = bare(host.firstElementChild), b = bare(box.firstElementChild);
      if (a !== b) { let k = 0; while (a[k] === b[k]) k++; out.push(what + ', ' + v + ': on the page ' + a.slice(Math.max(0, k - 50), k + 70) + ' for ' + b.slice(Math.max(0, k - 50), k + 70)); }
      if (host.children.length !== 1) out.push(what + ': ' + host.children.length + ' drawings on the page');
    };
    const found = async what => {
      while ($('#sdbChecks').classList.contains('is-wait')) await nap(5);
      const d = JSON.parse(json(SDB.d)), S = L.layout(d), l = C.runChecks(S, d, R.ruleIssues(d, S)), e = l.filter(c => c.sev === 'error' && F.isOpen(c)).length, b = $('#sdbErrCount');
      if (json(l) !== json(SDB.found())) out.push(what + ': other findings');
      if (json(S.dev) !== json(SDB.S.dev)) out.push(what + ': other deviations');
      if ((b.hidden ? 0 : +b.textContent) !== e) out.push(what + ': the tab says ' + b.textContent + ' for ' + e);
    };
    SDB.load(G.generate(G.TEMPLATES.find(t => t.id === id).o), 'A template');
    $('#sdbStart').hidden = true;
    const tx = SDB.d.items.find(i => i.type === 'tx').id, y = SDB.d.yards.find(v => v.bays.some(b => b.eq.length > 2)), bay = y.bays.find(b => b.eq.length > 2).id;
    const move = (dx, dy, o) => () => SDB.commit('Move', d => { const it = d.items.find(q => q.id === tx); it.x += dx; it.y += dy; }, o);
    const steps = [
      ['move plant', move(1, 0)], ['select', () => SDB.select(tx)], ['section', () => SDB.setView('sec')], ['move plant under a section', move(1, 0)], ['plan', () => SDB.setView('plan')],
      ['diagram', () => SDB.setView('sld')], ['undo on the diagram', () => SDB.doUndo()], ['plan', () => SDB.setView('plan')], ['redo', () => SDB.doRedo()],
      ['equipment', () => SDB.commit('Move', d => { d.yards.find(q => q.id === y.id).bays.find(b => b.id === bay).eq[1].x += 0.5; })],
      ['add', () => SDB.addItem('kiosk', [12, 12])], ['remove', () => SDB.remove(SDB.sel)],
      ['into the way', move(0, -6, { force: true })],
      ['accept', () => { const c = SDB.found().find(F.isOpen); if (c) SDB.commit('Accept', d => { F.accept(d, [c], 'Kept', 'A', '2026-01-01'); }, { record: true }); }],
      ['section', () => SDB.setView('sec')], ['undo', () => SDB.doUndo()], ['plan', () => SDB.setView('plan')], ['another style', () => SDB.commit('Style', d => { d.draw.std = 'ansi'; }, { style: true })],
      ['several in a row', () => { for (let i = 0; i < 5; i++) move(0.5, 0)(); }], ['a new design', () => SDB.load(JSON.parse(json(SDB.d)), 'Again')], ['undo', () => SDB.doUndo()],
    ];
    for (const [what, f] of steps) { f(); if (what === 'into the way') await found(what); drawn(what); await found(what); }
    drawn('the findings in');
    // Parts held over the plan, then dropped
    SDB.setView('plan');
    const W = SDB.d.site.W, H = SDB.d.site.D, el = SDB.d.yards.find(q => q.id === y.id).bays.find(b => b.id === bay).eq[1].id;
    for (const [part, spot] of [[{ kind: 'item', type: 'mast' }, { m: [W * 0.2, H * 0.2], o: null }], [{ kind: 'eq', type: 'sa' }, { m: [W / 2, H / 2], o: el }], [{ kind: 'bay', type: 'line' }, { m: [W / 2, H / 2], o: null }]]) {
      const p = Object.assign({ kind: 'plan', secBay: null }, spot), t0 = performance.now();
      let r = SDB.previewDrop(part, p);
      while (r.wait && performance.now() - t0 < 5000) { await nap(5); r = SDB.previewDrop(part, p); }
      n++;
      if (r.wait) { out.push(json(part) + ': no verdict'); continue; }
      const rev = SDB.rev;
      SDB.dropPart(part, p);
      const went = SDB.rev !== rev;
      if (went === !!r.warn) out.push(json(part) + ': ' + (r.warn ? 'refused in the preview and made' : 'made in the preview and refused'));
      if (went && !SDB.S.prims.some(q => r.ids.includes(q.o))) out.push(json(part) + ': the preview was of something else');
      drawn('a drop'); await found('a drop');
    }
    return { n, out };
  }, id);
  for (const e of [...out, ...errors]) { bad++; console.log('  ' + id + ': ' + e.slice(0, 400)); }
  console.log(id + ': ' + n + ' steps');
  await page.close();
}
await browser.close();
console.log(bad ? bad + ' faults' : 'The page shows the design as it stands, throughout.');
process.exit(bad ? 1 : 0);
