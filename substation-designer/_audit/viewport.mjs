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
