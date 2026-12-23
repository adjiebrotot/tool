/* The page through a run of edits and views, in a browser. Needs Playwright, and the site served
   (python3 -m http.server 8765 from the repository's root, or PORT).

     node substation-designer/_audit/live.mjs [template ...]

     drawing    what is on the page after each step (put right piece by piece, ui/patch.js) is the
                drawing sheet.js writes for the design as it stands, element by element
     findings   what the worker finds (asideworker.js) is what the checks find here, with the
                same deviations and the same count on the tab
     previews   the verdict on a part held over the plan (app.js lookFor) is in within a moment, and a
                drop there makes what it said
     let go     a part dropped, or a piece dragged and let go, is on the drawing in the next frame, and
                what is made behind it a step at a time (app.js app.soon) is the design and the
                drawing the same change makes at one go; so it is where something else is asked for
                before it is done (a key, an undo, another view, another drop)
     catch up   the other views opened before follow an edit by themselves, each as it is drawn whole */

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
    // The same change let go with the pointer and made at one go: one design, one drawing
    const { dragging, PART_MIME } = await at('ui/stage.js'), raf = () => new Promise(r => requestAnimationFrame(r)), text = () => json(SDB.d).replace(/,"seq":\d+/, ''), doneBy = async () => { for (let i = 0; i < 1500 && (SDB.busy() || SDB.S === null); i++) await nap(4); await raf(); await nap(20); };
    const at0 = { x: 620, y: 430 }, ev = (type, part, p) => { const dt = new DataTransfer(); dt.setData(PART_MIME, json(part)); dragging.part = part; host.dispatchEvent(new DragEvent(type, { clientX: p.x, clientY: p.y, dataTransfer: dt, bubbles: true, cancelable: true })); };
    // (where a drop lands is read off the sheet under the pointer, so it is asked for the way the drop asks for it)
    const direct = part => { const go = SDB.soon; SDB.soon = (act, tidy) => { SDB.soon = go; if (tidy) tidy(); act(); }; ev('dragover', part, at0); ev('drop', part, at0); SDB.soon = go; return text(); };
    const parts = [{ kind: 'item', type: 'mast' }, { kind: 'item', type: 'tx' }, { kind: 'bay', type: 'line' }, { kind: 'bay', type: 'tx' }, { kind: 'eq', type: 'ct' }, { kind: 'bus' }];
    const cuts = { 'let be': null, 'a key': () => dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' })), 'another view': () => { SDB.setView('sld'); SDB.setView('plan'); }, 'a change': () => SDB.commit('Name', d => { d.meta.title = 'X' + d.meta.title; }), 'undo and redo': () => { SDB.doUndo(); SDB.doRedo(); } };
    let k = 0;
    for (const v of ['plan', 'sld']) {
      // (an undo reads the design in again and may count its next number afresh: from one that has been)
      SDB.setView(v); move(1, 0)(); SDB.doUndo(); await doneBy(); await found('before the drops');
      for (const part of parts) {
        const before = text(), rev = SDB.rev, want = direct(part), made = SDB.rev !== rev && want !== before, lit = !!(SDB.sel && $('#sdbStage .is-sel'));
        if (made) SDB.doUndo();
        await doneBy(); await found('undone');
        const [cut, f] = Object.entries(cuts)[k++ % 5];
        ev('dragover', part, at0); await nap(k % 2 ? 0 : 300);
        ev('drop', part, at0);
        if (made && !SDB.busy()) out.push(v + ', ' + json(part) + ': not made in steps');
        if (made && !$('.is-landing .sd-overlay').innerHTML) out.push(v + ', ' + json(part) + ': nothing on the drawing as it is let go');
        if (made && text() !== before) out.push(v + ', ' + json(part) + ': the design changed before the change was made');
        if (f && made) { await raf(); await nap(k * 7 % 60); f(); }
        await doneBy(); n++;
        const got = cut === 'a change' && made ? text().replace('"title":"X', '"title":"') : text();
        if (got !== want) { let i = 0; while (got[i] === want[i]) i++; out.push(v + ', ' + json(part) + ', ' + cut + ': another design, ' + got.slice(i - 40, i + 50) + ' for ' + want.slice(i - 40, i + 50)); }
        if ($('.is-landing') || $('.sd-overlay .sd-gh')) out.push(v + ', ' + json(part) + ', ' + cut + ': the preview was left on the drawing');
        if (lit && !/undo/.test(cut) && !(SDB.sel && $('#sdbStage .is-sel'))) out.push(v + ', ' + json(part) + ', ' + cut + ': what was dropped is not selected');
        await found('let go'); drawn('let go, ' + json(part) + ', ' + cut);
        while (made && text() !== before) { const was = text(); SDB.doUndo(); if (text() === was) break; }
        await doneBy();
      }
    }
    // The views put by, once nothing else is asked for
    SDB.setView('sld'); SDB.setView('sec'); SDB.setView('plan');
    move(4, 0)();
    for (let i = 0; i < 400 && !(SDB.stage.current('sld') && SDB.stage.current(SDB.sec)); i++) await nap(20);
    for (const v of ['sld', 'sec', 'plan']) { const id = v === 'sec' ? SDB.sec : v; if (!SDB.stage.current(id)) out.push(v + ' did not catch up'); SDB.setView(v); drawn('caught up'); }
    return { n, out };
  }, id);
  // Pieces dragged with the mouse and let go, against the same drag made at one go
  await page.evaluate(() => { SDB.setView('plan'); window.asIs = SDB.soon; });
  let drags = 0;
  for (const what of ['plant', 'equipment', 'a switchyard']) for (const way of [1, -1]) {
    const got = [];
    for (const steps of [false, true]) {
      const p = await page.evaluate(async ({ what, steps }) => {
        SDB.soon = steps ? asIs : (act, tidy) => { if (tidy) tidy(); act(); };
        const y = SDB.d.yards.find(v => v.bays.some(b => b.eq.length > 2)), id = what === 'plant' ? SDB.d.items.find(i => i.type === 'tx').id : what === 'equipment' ? y.bays.find(b => b.eq.length > 2).eq[1].id : y.buses[0].id;
        SDB.select(null); window.rev0 = SDB.rev;
        await new Promise(r => setTimeout(r, 60));
        for (const n of document.querySelectorAll('#sdbStage [data-o="' + id + '"]:not(text)')) { const q = n.getBoundingClientRect(); for (const [fx, fy] of [[.5, .5], [0, .5], [.5, 0], [.5, 1], [1, .5]]) { const x = q.x + q.width * fx, y = q.y + q.height * fy, h = document.elementFromPoint(x, y); if (h && h.getAttribute('data-o') === id) return { x, y }; } }
        return null;
      }, { what, steps });
      if (!p) break;
      await page.mouse.move(p.x, p.y); await page.mouse.down();
      for (let i = 1; i <= 4; i++) await page.mouse.move(p.x + way * i * 4, p.y + way * i * 3);
      await page.mouse.up();
      got.push(await page.evaluate(async () => { for (let i = 0; i < 1500 && SDB.busy(); i++) await new Promise(r => setTimeout(r, 4)); await new Promise(r => setTimeout(r, 60)); const s = JSON.stringify(SDB.d).replace(/,"seq":\d+/, ''), left = document.querySelectorAll('.is-landing, #sdbStage .is-drag').length; const made = SDB.rev !== rev0; if (made) SDB.doUndo(); return { s, left, made }; }));
    }
    if (got.length < 2 || !got[0].made) continue;
    drags++;
    if (got[0].s !== got[1].s) out.push(what + ' dragged: another design than at one go');
    if (got[1].left) out.push(what + ' dragged: the drag was left on the drawing');
  }
  if (!drags) out.push('nothing could be dragged');
  await page.evaluate(() => { SDB.soon = asIs; });
  for (const e of [...out, ...errors]) { bad++; console.log('  ' + id + ': ' + e.slice(0, 400)); }
  console.log(id + ': ' + n + ' steps, ' + drags + ' drags');
  await page.close();
}
await browser.close();
console.log(bad ? bad + ' faults' : 'The page shows the design as it stands, throughout.');
process.exit(bad ? 1 : 0);
