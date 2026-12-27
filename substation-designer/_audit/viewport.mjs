// Run against the static server described in README.md. No timing thresholds:
// the camera must be sharp on the next frame, regardless of machine speed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const errors = [];
  for (const density of [1, 2]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: density, serviceWorkers: 'block' });
    page.on('pageerror', e => errors.push(e.message));
    const check3d = density === 2 && process.argv.includes('--3d');
    await page.route(/^https:/, route => {
      if (check3d && route.request().url().startsWith('https://cdn.jsdelivr.net/npm/three@')) return route.fallback();
      return route.fulfill({ body: '', contentType: 'application/javascript' });
    });
    // Verify both the shipped design and the offline generator fallback.
    if (density === 2) await page.route('**/templates.json', route => route.abort());
    await page.goto(`http://127.0.0.1:${process.env.PORT || 8765}/substation-designer/builder/`);
    await page.waitForSelector('.sdb-tpl-thumb[data-tpl="dist66"]', { state: 'attached' });
    const result = await page.evaluate(async () => {
      const { generate, TEMPLATES } = await import('./js/generator.js');
      const { normalise } = await import('./js/model.js');
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      const card = document.querySelector('.sdb-tpl-thumb[data-tpl="dist66"]');
      const name = document.querySelector('.sdb-qb input');
      name.value = 'Custom';
      name.dispatchEvent(new Event('change'));
      if (!card.isConnected) throw Error('Editing the form discarded the template cards');
      const rev = SDB.rev, start = performance.now();
      card.closest('button').click();
      const load = Math.round(performance.now() - start);
      if (SDB.rev !== rev + 1) throw Error('Expected a single layout revision');
      const template = TEMPLATES.find(t => t.id === 'dist66');
      if (JSON.stringify(SDB.d) !== JSON.stringify(normalise(generate(template.o)))) throw Error('Template mismatch');
      const host = document.getElementById('sdbStage');
      for (const view of ['plan', 'sec', 'sld']) {
        document.querySelector('#sdbViews [data-view="' + view + '"]').click();
        await frame();
        // (a view not drawn yet shows its button first, then draws: app.js openView)
        while (document.querySelector('.is-turning')) await frame();
        if (SDB.view !== view) throw Error(view + ' did not open');
        const svg = host.firstElementChild, original = svg.getAttribute('viewBox');
        const w = svg.viewBox.baseVal.width;
        const cursor = new DOMPoint(602, 372);
        const anchor = cursor.matrixTransform(svg.getScreenCTM().inverse());
        let writes = 0;
        const observer = new MutationObserver(records => { writes += records.length; });
        observer.observe(svg, { attributes: true, attributeFilter: ['viewBox'] });
        for (let i = 0; i < 12; i++) {
          host.dispatchEvent(new WheelEvent('wheel', { clientX: cursor.x, clientY: cursor.y, deltaY: -120, cancelable: true }));
        }
        await frame();
        observer.disconnect();
        const point = anchor.matrixTransform(svg.getScreenCTM());
        if (writes !== 1 || svg.style.transform || svg.viewBox.baseVal.width >= w / 8) throw Error(view + ' did not zoom in one vector frame');
        if (Math.hypot(point.x - cursor.x, point.y - cursor.y) > 0.1) throw Error(view + ' zoom drifted');
        SDB.stage.zoom(1.3);
        SDB.stage.fit();
        await frame();
        if (host.firstElementChild !== svg || svg.getAttribute('viewBox') !== original) throw Error(view + ' stale camera after fit');
      }
      // The handles of the plant selected are drawn again at each zoom, one set of them, never beside the last
      document.querySelector('#sdbViews [data-view="plan"]').click();
      await frame();
      while (document.querySelector('.is-turning')) await frame();
      const plan = host.firstElementChild, layers = ['.sd-grip-rot', '.sd-plant-ui', '.sd-gate-ui'];
      SDB.select(SDB.d.items.find(it => it.type === 'bld').id);
      for (let i = 0; i < 8; i++) {
        host.dispatchEvent(new WheelEvent('wheel', { clientX: 602, clientY: 372, deltaY: i < 5 ? -120 : 120, cancelable: true }));
        await frame(); await frame();
        for (const q of layers) { const n = plan.querySelectorAll(q).length; if (n !== 1) throw Error(n + ' of ' + q + ' after a zoom'); }
      }
      SDB.select(null);
      await frame();
      if (plan.querySelector('.sd-plant-ui')) throw Error('Handles left with nothing selected');
      return load;
    });
    console.log(`DPR ${density} passed, template click ${result} ms`);
    // Plant dragged on the diagram: it is let go under the pointer, the plan as it was, and undone, kept
    // over a visit, nudged by the keys and put back from Properties
    const spot = () => page.evaluate(() => {
      const it = SDB.d.items.find(i => i.type === 'tx'), m = SDB.sldMoveOf(it.id), M = SDB.stage.map, c = document.querySelector('#sdbStage svg').getScreenCTM(), q = M.toPaper(m.x + m.dx, m.y + m.dy + 4.5);
      return { id: it.id, x: c.a * q[0] + c.e, y: c.d * q[1] + c.f, k: c.a * M.k, dx: m.dx, dy: m.dy, at: it.sldAt || null, plan: [it.x, it.y, it.rot].join(), n: document.querySelectorAll('.sd-overlay .sd-gh, .is-ghosted').length };
    });
    const settled = async () => { await page.waitForFunction(() => !SDB.busy() && !document.querySelector('.is-landing, .is-turning')); await page.waitForTimeout(80); };
    await page.evaluate(() => { SDB.openView('sld'); SDB.stage.fit(); });
    await settled();
    const s0 = await spot(), to = [s0.x - 26 * s0.k, s0.y + 9 * s0.k];
    await page.mouse.move(s0.x, s0.y); await page.mouse.down();
    for (let i = 1; i <= 6; i++) await page.mouse.move(s0.x + (to[0] - s0.x) * i / 6, s0.y + (to[1] - s0.y) * i / 6);
    assert.ok((await spot()).n > 0, 'the diagram shows where it goes');
    await page.mouse.up(); await settled();
    const s1 = await spot();
    assert.ok(Math.abs(s1.dx + 26) <= 1 && Math.abs(s1.dy - 9) <= 1, 'moved by ' + s1.dx + ', ' + s1.dy);
    assert.equal(s1.n, 0, 'the preview is gone'); assert.equal(s1.plan, s0.plan, 'the plan is as it was');
    await page.keyboard.press('ArrowLeft'); await settled();
    assert.equal((await spot()).dx, s1.dx - 1, 'nudged on the diagram'); assert.equal((await spot()).plan, s0.plan, 'and not on the plan');
    await page.evaluate(() => { SDB.doUndo(); SDB.doUndo(); }); await settled();
    assert.equal((await spot()).at, null, 'undone');
    await page.evaluate(() => { SDB.doRedo(); }); await settled();
    assert.deepEqual((await spot()).at, s1.at, 'done again');
    await page.waitForTimeout(900);
    await page.reload(); await page.waitForFunction(() => window.SDB && SDB.S && SDB.stage.map); await settled();
    await page.evaluate(id => { SDB.openView('sld'); SDB.select(id); }, s0.id); await settled();
    assert.deepEqual((await spot()).at, s1.at, 'kept over a visit');
    await page.click('text=Reset on the SLD'); await settled();
    const s2 = await spot();
    assert.ok(!s2.at && s2.dx === 0 && s2.dy === 0, 'put back');
    // (let go a little way from its own place, it is back in it)
    await page.mouse.move(s2.x, s2.y); await page.mouse.down(); await page.mouse.move(s2.x + 30, s2.y); await page.mouse.move(s2.x + 2 * s2.k, s2.y - 3 * s2.k); await page.mouse.up(); await settled();
    assert.equal((await spot()).at, null, 'its own place takes it back');
    console.log(`DPR ${density}: plant dragged on the diagram`);
    if (check3d) {
      await page.setViewportSize({ width: 1024, height: 700 });
      await page.click('#sdbViews [data-view="3d"]');
      await page.waitForSelector('#sdbThree canvas', { timeout: 60000 });
      await page.evaluate(async () => {
        const canvas = document.querySelector('#sdbThree canvas');
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
        const width = canvas.clientWidth * devicePixelRatio;
        for (let i = 0; i < 3; i++) {
          canvas.dispatchEvent(new WheelEvent('wheel', { clientX: 480, clientY: 310, deltaY: -120, cancelable: true }));
          if (canvas.width !== width) throw Error('3D resolution dropped during zoom');
          await frame();
        }
        // Exercise the merged meshes after a partial rebuild and a restore.
        const id = SDB.d.items.find(it => it.type === 'tx').id;
        SDB.select(id);
        SDB.commit('Move transformer', d => { d.items.find(it => it.id === id).x += 1; }, { force: true });
        await frame();
        SDB.doUndo();
        await frame();
        if (!SDB.view3d.snapshot().startsWith('data:image/png')) throw Error('3D snapshot failed');
      });
      console.log('3D zoom, edit, undo and PNG passed');
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
